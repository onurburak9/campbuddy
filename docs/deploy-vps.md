# VPS Deployment (CI/CD via GitHub Actions)

CampBuddy redeploys automatically whenever a commit lands on `main` **and** the
backend tests, migration checks, frontend unit tests and e2e all pass. Images are built once on the GitHub runner,
pushed to the GitHub Container Registry (GHCR), and pulled on the VPS — the VPS
never builds anything.

## How It Works

```
push to main
      │
      ▼
.github/workflows/ci.yml
  ┌────────┐ ┌────────────┐ ┌──────────┐ ┌─────┐
  │  test  │ │ migrations │ │ frontend │ │ e2e │   (also run on every PR)
  └───┬────┘ └─────┬──────┘ └────┬─────┘ └──┬──┘
      └─────────┴──────┬──────┴─────────┘
              ▼   needs: [test, migrations, frontend, e2e]  +  only on push to main
        ┌──────────┐
        │  build   │  build 3 images, push to GHCR, tagged :<commit-sha> and :latest
        └────┬─────┘
             ▼   needs: build
        ┌──────────┐
        │  deploy  │  SSH to VPS → git pull → docker compose pull → up -d
        │          │  → health check → prune
        └──────────┘
```

The VPS never contacts GitHub — GitHub contacts the VPS over SSH. A commit that
fails tests or the migration check never reaches the `build`/`deploy` stage.

### Why build in CI instead of on the VPS

- The VPS doesn't burn CPU/RAM building images (the Playwright image is heavy and
  can OOM a small box).
- Every deploy is an **immutable, versioned artifact** (tagged by commit SHA),
  so rollback is a one-liner (see [Rollback](#rollback)).
- Buildx layer caching in CI keeps repeat deploys fast.

### The three images

| Image | Services | Build context / Dockerfile |
|-------|----------|----------------------------|
| `ghcr.io/onurburak9/campbuddy` | `app`, `api` (same image) | `.` / `Dockerfile` |
| `ghcr.io/onurburak9/campbuddy-frontend` | `frontend` | `./frontend` / `frontend/Dockerfile` |
| `ghcr.io/onurburak9/campbuddy-playwright` | `playwright` | `.` / `playwright_service/Dockerfile` |

`docker-compose.yml` references each with `image: …:${CAMPBUDDY_TAG:-latest}`.
The deploy exports `CAMPBUDDY_TAG=<commit-sha>` so all four services pull the
exact build for that commit. The `build:` blocks remain so `docker compose build`
still works for local development.

---

## One-Time Setup

### Prerequisites

- A VPS with Docker + Docker Compose installed and a **git checkout of this repo**
  already present (the deploy does `git pull` there to update the compose file).
- SSH access to the VPS (you can already `ssh user@your-vps`).
- Admin access to the GitHub repository (to add secrets/variables).

### Step 1 — GHCR (no action needed)

The images live in the GitHub Container Registry under `ghcr.io/onurburak9/…`
and stay **private**. There's nothing to configure and nothing to make public:
the `build` job pushes with the workflow's built-in `GITHUB_TOKEN`, and the
`deploy` job passes that same short-lived token to the VPS so `docker compose
pull` can authenticate. The token is valid only for the duration of the job, and
the deploy script runs `docker logout` when it's done.

### Step 2 — Generate a dedicated deploy SSH keypair

On your **local machine** (not the VPS). A dedicated key can be revoked without
touching your personal key.

```bash
ssh-keygen -t ed25519 -C "campbuddy-deploy" -f ~/.ssh/campbuddy_deploy
```

Set up the restricted `deploy` user on the VPS (once, as root). It is **not**
in the `docker` group; its key is locked to a single forced command, and sudo
lets it run only the root-owned deploy script:

```bash
# on the VPS, from the repo checkout
sudo adduser --system --group --shell /bin/bash --home /home/deploy deploy
sudo install -o root -g root -m 0755 deploy/campbuddy-deploy.sh /usr/local/sbin/campbuddy-deploy
echo 'deploy ALL=(root) NOPASSWD: /usr/local/sbin/campbuddy-deploy ""' | sudo tee /etc/sudoers.d/campbuddy-deploy
sudo chmod 0440 /etc/sudoers.d/campbuddy-deploy && sudo visudo -c
sudo install -d -o root -g root -m 0755 /home/deploy/.ssh
echo 'restrict,command="sudo -n /usr/local/sbin/campbuddy-deploy" <contents of campbuddy_deploy.pub>' \
  | sudo tee /home/deploy/.ssh/authorized_keys
sudo chmod 0644 /home/deploy/.ssh/authorized_keys
```

Check it: `ssh -i ~/.ssh/campbuddy_deploy deploy@your-vps id` must **not** print
`id` output. It runs the deploy script, which rejects the empty input with
`campbuddy-deploy: expected '<sha> <user>' on line 1`.

The paths `APP_DIR=/home/oby/campbuddy` and `APP_USER=oby` are set at the top of
`deploy/campbuddy-deploy.sh`; edit them before installing if your checkout lives
elsewhere.

### Step 3 — Add GitHub secrets and variables

**Settings → Secrets and variables → Actions.**

Secrets (**Secrets** tab):

| Secret | Value |
|--------|-------|
| `VPS_HOST` | VPS IP or hostname, e.g. `203.0.113.42` |
| `VPS_USER` | `deploy` (the restricted user from Step 2) |
| `VPS_SSH_KEY` | Full contents of `~/.ssh/campbuddy_deploy` (the private key, including the BEGIN/END lines) |

Variables (**Variables** tab — not sensitive, so they live here):

| Variable | Value |
|----------|-------|
| `VPS_KNOWN_HOSTS` | The VPS host keys, from `ssh-keyscan <vps-ip>`. Check them against `ssh-keygen -F <vps-ip> -l` on a machine that already trusts the VPS. The deploy uses `StrictHostKeyChecking=yes`, so a changed host key fails the deploy instead of being trusted. |

### Step 4 — First deploy

Push any commit to `main` (or re-run the latest `CI` run). Watch **Actions → CI**:
`test`, `migrations`, `frontend` and `e2e` run first, then `build`, then `deploy`. The deploy logs
show the SSH connection, `docker compose pull`, `up -d`, and the health check.

Confirm on the VPS:

```bash
cd /home/oby/campbuddy
docker compose ps          # all services running/healthy
docker compose logs --tail=20 app
```

---

## What Happens During a Deploy

The `deploy` job first checks that its commit is still the head of `main`. If a
newer commit has landed, it skips the deploy with a notice. The newer commit's
own run deploys that change too. Otherwise it opens SSH as `deploy` and writes
two lines to stdin: the commit
SHA plus GitHub user, then the job's short-lived `GITHUB_TOKEN`. The forced
command runs `sudo /usr/local/sbin/campbuddy-deploy`
([source](../deploy/campbuddy-deploy.sh)), which:

1. Validates the input (40-hex SHA, plain username, token charset) and takes a lock.
2. Checks the SHA is on `origin/main`, then `git merge --ff-only origin/main` as
   `oby` (updates the compose file/config; no building).
3. Logs in to GHCR with a throwaway `DOCKER_CONFIG` (deleted on exit), sets
   `CAMPBUDDY_TAG=<sha>`, runs `docker compose pull` and `docker compose up -d`.
4. **Health check:** waits for healthchecks to leave `starting`, then fails (with
   recent logs) if any service isn't `running` or is `unhealthy`.
5. `docker image prune -f`, and logs the result to syslog (`journalctl -t campbuddy-deploy`).

`concurrency: deploy-production` in CI plus the script's lock keep deploys from
overlapping. They don't keep deploys in order: a slower run for an older commit
can still reach `deploy` after a newer one has gone live. The head-of-`main`
check covers that, so an older commit never replaces a newer one.

The catch: only the newest commit on `main` deploys. If its run fails, nothing
deploys until a fix lands, even when the commit before it was green. Re-running
the latest run still deploys. Re-running an older run skips, so roll back by
hand as in [Rollback](#rollback).

### Updating the deploy script

Changes to `deploy/campbuddy-deploy.sh` take effect only after re-installing it
as root, which is on purpose: a commit alone can't change what runs as root.

```bash
cd /home/oby/campbuddy && git pull --ff-only
sudo install -o root -g root -m 0755 deploy/campbuddy-deploy.sh /usr/local/sbin/campbuddy-deploy
```

Migrations run automatically inside the `app` container's `entrypoint.sh`
(`alembic upgrade head`) before the scheduler starts — see
[Schema Changes](agents/schema-changes.md). Because `set -e` is in the
entrypoint, a failed migration crashes the `app` container, which the deploy
health check catches. For **riskier** migrations (NOT NULL backfills, large index
rebuilds), run them explicitly first as described in that doc.

Total downtime is the few seconds Docker takes to swap containers.

---

## Rollback

Every image is tagged by commit SHA, so rollback needs no rebuild. `docker image
prune -f` only removes *dangling* (untagged) layers, so recently-deployed
SHA-tagged images stay cached on the VPS — rolling back to a recent build needs
no pull or login. SSH into the VPS and redeploy an earlier SHA:

```bash
cd /home/oby/campbuddy
git log --oneline -10                        # find the last good commit SHA
CAMPBUDDY_TAG=<old-sha> docker compose up -d  # uses the locally cached image
```

If that image is no longer on the VPS, authenticate to GHCR first with a token
that has `read:packages`, then re-run:

```bash
echo <token> | docker login ghcr.io -u <github-username> --password-stdin
CAMPBUDDY_TAG=<old-sha> docker compose pull && CAMPBUDDY_TAG=<old-sha> docker compose up -d
```

To return to tracking `main` after fixing forward, just push the fix — the next
deploy pins to the new SHA.

---

## Security Notes

- The deploy key has SSH access to the VPS — treat the private key like a
  password and never commit it. GitHub encrypts secrets at rest and masks them in
  logs.
- CI pushes to GHCR with the built-in `GITHUB_TOKEN` (`packages: write`); no
  personal token is stored. The VPS pulls with the same token (scoped
  `packages: read`), passed over SSH for the deploy only, then logged out.
- The deploy key belongs to a dedicated `deploy` user that is **not** in the
  `docker` group (Docker access is root-equivalent). Its `authorized_keys` entry
  is `restrict,command=…`: no shell, no port/agent forwarding, and every login
  runs the deploy script. sudo allows only that script, with no arguments. A
  leaked key can at most redeploy a commit that is already on `main`.
- `/home/deploy/.ssh` and the deploy script are root-owned, so the `deploy`
  user can't loosen its own restrictions.

---

## Optional Add-Ons (not currently enabled)

- **Manual deploy / one-click rollback** — add `workflow_dispatch` with an image
  tag input and point the deploy at it.
