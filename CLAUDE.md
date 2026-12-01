# CampBuddy

Self-hosted campsite availability monitor. Polls campground systems via camply, adds available sites to cart via Playwright, notifies users via email and Telegram.

## Quick Start

```bash
# 1. Set up virtual environment (camply requires pydantic v1 — keep deps isolated)
python3 -m venv .venv
source .venv/bin/activate          # or use .venv/bin/<command> directly

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment
cp .env.example .env
# Generate ENCRYPTION_KEY and edit .env:
python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"

# 4. Seed scans and run
mkdir -p data
python cli.py seed config/scans.yaml
python main.py
```

## Why a venv

camply 0.34.1 pins pydantic v1, which is incompatible with most modern Python projects (which use v2). The `.venv` keeps CampBuddy's dependencies isolated. Always activate it before running tests, CLI commands, or main.py.

## Key Commands

All commands assume the venv is active OR you prefix with `.venv/bin/`.

```bash
# Testing
pytest tests/ -v                                                  # run all tests
pytest tests/ --cov=core --cov=db --cov-report=term-missing      # with coverage

# Scan management
python cli.py seed config/scans.yaml    # create users + scans from YAML
python cli.py list-scans                # show all scans and status
python cli.py pause <id>                # pause a scan
python cli.py resume <id>               # resume a paused scan
python cli.py delete-scan <id>          # delete scan + all history
python cli.py test-notify <scan_id>     # send a test notification

# User management
python cli.py list-users                # show all users and their scan counts
python cli.py promote-admin <email>     # grant admin access (add --revoke to remove it)

# Docker
docker compose build
docker compose up -d
docker compose logs -f app
docker compose down
```

## Directory Structure

```
api/            — FastAPI REST API: routes, schemas, JWT auth, deps
core/           — availability, booking, crypto, notifier, runner, scheduler
core/services/  — shared business logic (scans, users, history, exceptions)
db/             — SQLAlchemy models and session factory
config/         — settings (pydantic v1 BaseSettings) and scans.yaml
playwright_service/ — isolated Playwright FastAPI sidecar
tests/          — mirrors core/, core/services/, api/, and db/ structure
docs/adr/       — architecture decision records
docs/agents/    — agent task guides (read when doing specific kinds of work)
docs/superpowers/ — design specs and implementation plans
cli.py          — CLI entry point (click)
main.py         — scheduler entry point
```

## Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ENCRYPTION_KEY` | yes | Fernet key for encrypting Recreation.gov passwords |
| `SMTP_HOST` | no | SMTP server (default: smtp.gmail.com) |
| `SMTP_PORT` | no | SMTP port (default: 587) |
| `SMTP_USER` | yes | SMTP login |
| `SMTP_PASSWORD` | yes | SMTP password / app password |
| `SMTP_FROM` | yes | From address shown in emails |
| `TELEGRAM_BOT_TOKEN` | no | Bot token from @BotFather; leave empty to disable |
| `PLAYWRIGHT_SERVICE_URL` | no | Internal URL of Playwright sidecar (default: http://playwright:8001) |
| `CART_ADD_MAX_SITES` | no | Max sites one scan run may add to cart (default: 5). Each add is a real 15-min hold |
| `PLAYWRIGHT_CHANNEL` | no | Browser build the sidecar drives. Unset: `chrome` if Google Chrome is installed (amd64 images), else bundled Chromium (arm64). Empty forces bundled Chromium |
| `PLAYWRIGHT_HEADLESS` | no | Set `true` to run the sidecar browser headless. Default `false` — Recreation.gov silently rejects headless logins |
| `PLAYWRIGHT_DEBUG_ARTIFACTS` | no | Opt-in sidecar recording: `video`, `trace` or `video,trace`. Failure screenshots are always on. Files stay on the host in `./data/debug` — see [Debugging with Grafana](docs/agents/debugging-with-grafana.md#seeing-what-the-browser-showed) |
| `PLAYWRIGHT_DEBUG_DIR` | no | Where the sidecar writes debug files (default `/app/debug`, bind-mounted to `./data/debug`) |
| `DATABASE_URL` | no | SQLite path (default: sqlite:///./data/campbuddy.db) |
| `API_SECRET_KEY` | yes (api) | JWT signing key — generate with `python -c "import secrets; print(secrets.token_hex(32))"` |
| `COOKIE_SECURE` | no | Set `true` when serving the API over HTTPS (default: false) |
| `REGISTRATION_ENABLED` | no | Set `false` to disable open signup via `POST /api/v1/auth/register` (default: true) |
| `APP_BASE_URL` | no | Public base URL used to build password-reset email links (default: http://localhost:3000) |
| `GITHUB_TOKEN` | no | Fine-grained PAT (Issues: read/write on this repo) for the feedback widget; falls back to email if unset or the API call fails |
| `GITHUB_FEEDBACK_REPO` | no | Repo feedback issues are created in (default: onurburak9/campbuddy) |
| `FEEDBACK_NOTIFY_EMAIL` | no | Fallback recipient for feedback if GitHub issue creation fails (default: SMTP_USER) |
| `GRAFANA_URL` | no | Grafana base URL for the admin page's "Logs in Grafana" links; empty hides them |
| `GRAFANA_LOGS_DATASOURCE_UID` | no | Loki datasource uid for those links (default: grafanacloud-logs) |
| `GRAFANA_LOGS_CONTAINER` | no | Container whose logs the links open (default: campbuddy-app-1, the scheduler) |

## Agent rules

- Always add tests for new behaviour; mock all external I/O (camply, httpx, smtplib, Telegram) and use in-memory SQLite — see [Testing Guide](docs/agents/testing.md)
- Follow naming, session, and datetime conventions — see [Code Conventions](docs/agents/code-conventions.md)
- When changing `db/models.py`, always generate a migration in the same commit — see [Schema Changes](docs/agents/schema-changes.md)
- When adding a new campground provider, follow the four-step checklist — see [Adding a Provider](docs/agents/adding-provider.md)
- To debug runtime behaviour from logs/metrics (Grafana Cloud via MCP), see [Debugging with Grafana](docs/agents/debugging-with-grafana.md)
- In the frontend, build UI from `components/ui/` and color it with the design tokens in `frontend/src/index.css` (Tailwind names like `bg-surface`, `text-soft`), never hex or `dark:` overrides. The rules are on the public `/design` page. Token values come from `docs/design/app-mockups.html`, and `src/styles/tokens.test.ts` fails if they drift apart

## Architecture

See `ARCHITECTURE.md` for component diagram, data flow, and ADR links.
