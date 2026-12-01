#!/usr/bin/env bash
# CampBuddy deploy entry point on the VPS.
#
# Installed as /usr/local/sbin/campbuddy-deploy (root:root, 0755). The GitHub
# Actions deploy job reaches it like this:
#
#   ssh deploy@vps  ->  forced command in ~deploy/.ssh/authorized_keys
#                   ->  sudo /usr/local/sbin/campbuddy-deploy   (only sudo rule)
#
# so the deploy key can do nothing except hand this script a commit SHA and a
# short-lived GHCR token. Input on stdin, exactly:
#
#   line 1: <40-hex commit sha> <github user>
#   line 2: <GHCR token>
#
# Editing this file in the repo does NOT change what runs on the VPS: re-install
# it as root (see docs/deploy-vps.md, "Updating the deploy script"). That is on
# purpose: a commit alone can't change what runs as root.
set -euo pipefail

APP_DIR=/home/oby/campbuddy
APP_USER=oby
LOCK=/run/lock/campbuddy-deploy.lock

die() { echo "campbuddy-deploy: $*" >&2; exit 2; }

# --- read + validate input before touching anything --------------------------
read -r GIT_SHA GHCR_USER EXTRA || die "expected '<sha> <user>' on line 1"
GHCR_TOKEN=""
read -r GHCR_TOKEN || true   # tolerate a missing trailing newline
[[ "$GIT_SHA" =~ ^[0-9a-f]{40}$ ]]                    || die "invalid commit sha"
[[ "$GHCR_USER" =~ ^[A-Za-z0-9-]{1,39}(\[bot\])?$ ]]  || die "invalid github user"
[[ -z "${EXTRA:-}" ]]                                 || die "unexpected extra input on line 1"
# The token's format isn't fixed (GitHub has changed it before), and it only ever
# reaches `docker login --password-stdin`, never a command line, so just require
# a single non-empty line without whitespace or control characters.
[[ -n "$GHCR_TOKEN" && "$GHCR_TOKEN" != *[[:space:][:cntrl:]]* ]] || die "missing or malformed token"

# One deploy at a time (CI also has a concurrency group; this covers manual runs).
exec 9>"$LOCK"
flock -w 600 9 || die "another deploy is still running"

logger -t campbuddy-deploy "deploy requested for ${GIT_SHA}"
cd "$APP_DIR"

as_app() { runuser -u "$APP_USER" -- env HOME="/home/$APP_USER" "$@"; }

# --- update compose file/config; only commits that are on main ---------------
as_app git fetch -q origin main
as_app git merge-base --is-ancestor "$GIT_SHA" origin/main \
  || die "commit ${GIT_SHA} is not on origin/main"
as_app git merge -q --ff-only origin/main

# --- pull the images built for this commit -----------------------------------
# Throwaway docker config so the registry token is never written to a lasting place.
DOCKER_CONFIG=$(mktemp -d)
export DOCKER_CONFIG
trap 'rm -rf "$DOCKER_CONFIG"' EXIT
echo "$GHCR_TOKEN" | docker login ghcr.io -u "$GHCR_USER" --password-stdin >/dev/null

export CAMPBUDDY_TAG="$GIT_SHA"
docker compose pull
docker compose up -d

# --- post-deploy health check ------------------------------------------------
# -a so crashed/exited containers (e.g. a failed migration in `app`) show up.
# Wait (up to ~90s) for healthchecks to leave "starting" before judging.
for _ in $(seq 1 30); do
  starting=$(docker compose ps -a --format '{{.Service}} {{.Health}}' | awk '$2 == "starting"')
  [ -z "$starting" ] && break
  sleep 3
done
docker compose ps -a

not_running=$(docker compose ps -a --format '{{.Service}} {{.State}}' | awk '$2 != "running"')
if [ -n "$not_running" ]; then
  echo "::error::Services not running after deploy:"
  echo "$not_running"
  docker compose logs --tail=50
  logger -t campbuddy-deploy "deploy ${GIT_SHA} FAILED (not running)"
  exit 1
fi

unhealthy=$(docker compose ps -a --format '{{.Service}} {{.Health}}' | awk '$2 == "unhealthy"')
if [ -n "$unhealthy" ]; then
  echo "::error::Unhealthy services after deploy:"
  echo "$unhealthy"
  docker compose logs --tail=50
  logger -t campbuddy-deploy "deploy ${GIT_SHA} FAILED (unhealthy)"
  exit 1
fi

docker image prune -f
logger -t campbuddy-deploy "deploy ${GIT_SHA} OK"
