# Debugging with Grafana

CampBuddy's containers ship logs and infra metrics to **Grafana Cloud**
(`onurburak9.grafana.net`). Claude Code can query them directly through the
Grafana MCP server (see [Setup](#setup)). Use this when debugging runtime
behaviour that logs alone (`docker compose logs`) can't show — historical
issues, cross-container correlation, or resource problems.

## What's actually in Grafana

| Signal | Datasource (uid) | Source | Use for |
|--------|------------------|--------|---------|
| **Logs** | `grafanacloud-logs` (Loki) | container stdout | scan runs, booking attempts, notifier errors, tracebacks |
| **Metrics** | `grafanacloud-prom` (Prometheus) | Docker integration (`job=integrations/docker`, cadvisor) | container CPU / memory / network / fs, crash loops, OOMs |

**Containers** (label `container` in Loki, label `name` in Prometheus):

| Container | Component | Look here for |
|-----------|-----------|---------------|
| `campbuddy-app-1` | scheduler (`main.py`) | scan cycles, availability checks, booking, notifications |
| `campbuddy-api-1` | FastAPI (`api/`) | REST/auth requests, API errors |
| `campbuddy-frontend-1` | nginx + React SPA | static serving, proxy errors |
| `campbuddy-playwright-1` | Playwright sidecar | browser automation, cart/add failures |

**What is NOT available:** no Prometheus app-level metrics (no counters or
histograms — the app exposes no `/metrics` endpoint), and no traces from
campbuddy (a Tempo datasource exists but campbuddy sends nothing to it).
Prometheus metrics are container-resource only.

**Structured app events are available in Loki.** The scheduler emits logfmt
event lines that `| logfmt` parses into fields, so LogQL metric queries give
you counts, rates and alerts without any Prometheus instrumentation — see
[Cart-add outcomes](#cart-add-outcomes).

## Loki (logs) — LogQL

Loki labels: `container, instance, job, service_name, stream`.

```logql
# All logs from the scheduler
{container="campbuddy-app-1"}

# Errors across every campbuddy container
{container=~"campbuddy-.*"} |~ "(?i)error|exception|traceback"

# Booking / Playwright failures
{container=~"campbuddy-(app|playwright)-1"} |~ "(?i)book|cart|playwright"

# stderr only (stream label)
{container="campbuddy-app-1", stream="stderr"}
```

Tip: narrow the time range — Loki queries scan by time, and campbuddy is
low-volume, so `now-6h` or `now-24h` is usually enough.

**Retention is ~15 days** (observed: a `now-30d` query returns nothing older).
Anything earlier is only in `scan_runs` / `scan_results` in SQLite.

**An empty result is not a clean bill of health.** Before concluding "no
failures", check that scans are running at all. An idle scheduler logs only
the `sync_jobs` heartbeat — exactly 2 lines every 30s, 5,760/day:

```logql
# Anything other than the heartbeat? (empty => no scan has run)
{container="campbuddy-app-1"} != "sync_jobs"

# On startup: 1 job = __sync_jobs__ only, i.e. zero active scans
{container="campbuddy-app-1"} |= "Scheduler started with"
```

## Cart-add outcomes

`core/events.py` emits one logfmt line per cart-add attempt from
`campbuddy-app-1`. This is the signal to use when asking "is add-to-cart
actually working?" — `cart_added=False` in the database alone can't tell a
genuine failure from a site that was never attempted.

```
event=cart_add result=success scan_id=12 campsite_id=42210 duration_ms=18004
event=cart_add result=failure scan_id=12 campsite_id=42035 reason=button_disabled duration_ms=4120 error="Add to Cart is disabled for these dates"
event=cart_add result=skipped scan_id=12 reason=over_cap capped=5 found=69
```

| Field | Notes |
|-------|-------|
| `result` | `success` \| `failure` \| `skipped` |
| `reason` | closed set, safe as a label (see below) |
| `error` | raw sidecar message, whitespace-collapsed to one line |
| `duration_ms` | per-site, measured in the sidecar |
| `login_detail` | only on `reason=login_failed`: *why* the sign-in failed (see [Sign-in outcomes](#sign-in-outcomes)) |
| `login_status` | HTTP status of Recreation.gov's auth reply, when there was one |

Reason codes: `button_disabled` (already held or unbookable), `no_redirect`
(click didn't reach order details), `login_failed` (Recreation.gov rejected
the sign-in), `no_credentials` (auto_book on but the account has no stored
Recreation.gov login), `sidecar_unavailable`, `sidecar_error`,
`sidecar_timeout` (the app's HTTP call expired before the sidecar answered;
the sidecar's `recgov_login` line still has the sign-in detail), `over_cap`,
`unknown`.
Keep this set small — it is used as a Grafana label. The full message lives in
the `error` field and in `scan_results.cart_error`.

```logql
# Success vs failure over the last hour
sum by (result) (count_over_time(
  {container="campbuddy-app-1"} | logfmt | event="cart_add" [1h]))

# Why are cart-adds failing?
sum by (reason) (count_over_time(
  {container="campbuddy-app-1"} | logfmt
  | event="cart_add" | result="failure" [24h]))

# Failure ratio (0-1)
sum(count_over_time({container="campbuddy-app-1"} | logfmt | event="cart_add" | result="failure" [1h]))
/
sum(count_over_time({container="campbuddy-app-1"} | logfmt | event="cart_add" | result=~"success|failure" [1h]))

# p95 cart-add latency
quantile_over_time(0.95,
  {container="campbuddy-app-1"} | logfmt | event="cart_add"
  | unwrap duration_ms [1h])

# Everything that failed for one scan
{container="campbuddy-app-1"} | logfmt | event="cart_add" | scan_id="12" | result="failure"
```

## Shared availability fetches

Scans watching the same campground and month share one Recreation.gov fetch
(#102, [ADR 009](../adr/009-share-recreation-gov-fetches.md)). Every fetch
logs one line from `campbuddy-app-1`:

```
event=availability_fetch provider=RecreationDotGov kind=availability cache=miss duration_ms=812 scan_id=12 campground_id=233683 month=2027-01
event=availability_fetch provider=RecreationDotGov kind=availability cache=hit duration_ms=0 scan_id=14 campground_id=233683 month=2027-01
event=availability_fetch provider=RecreationDotGov kind=metadata cache=wait duration_ms=640 scan_id=15 campground_id=233683
```

| Field | Notes |
|-------|-------|
| `kind` | `availability` (one month) or `metadata` (the campground's campsite list) |
| `cache` | `miss`: fetched from Recreation.gov. `hit`: reused an entry younger than half this scan's interval (60 s max). `wait`: another scan was fetching the same key, and this one used its result. After 30 s it stops waiting and fetches for itself, which logs `miss` with a `duration_ms` over 30000 |
| `duration_ms` | the fetch time on a miss, the wait on a wait, ~0 on a hit |

Failed fetches are never cached, and they raise as before, so they show up
as failed runs rather than as cache lines.

```logql
# Fetches per hour, by cache result
sum by (cache) (count_over_time(
  {container="campbuddy-app-1"} | logfmt | event="availability_fetch" [1h]))

# Share of fetches served without calling Recreation.gov (0-1)
sum(count_over_time({container="campbuddy-app-1"} | logfmt | event="availability_fetch" | cache=~"hit|wait" [1h]))
/
sum(count_over_time({container="campbuddy-app-1"} | logfmt | event="availability_fetch" [1h]))

# Requests actually sent to Recreation.gov per hour, by kind
sum by (kind) (count_over_time(
  {container="campbuddy-app-1"} | logfmt | event="availability_fetch" | cache="miss" [1h]))
```

No `availability_fetch` lines at all while scans are running means the
wrapper isn't applying. The likely cause is that camply's method names
changed, which also logs a "not sharing Recreation.gov fetches" warning; see
the ADR.

## Sign-in outcomes

The sidecar (`campbuddy-playwright-1`) emits one `recgov_login` line per
sign-in attempt. It watches the reply from Recreation.gov's auth endpoint
(`POST /api/accounts/login/v2/`) and stops waiting as soon as that reply is a
rejection. That turns a 45s selector timeout into an answer within a few
seconds.

The first production line (scan 24, Dec 1), from before the fields below
the table were added:

```
event=recgov_login result=failure login_detail=no_logged_in_marker auth_status=200 unmatched_auth_posts=0 duration_ms=90403 browser=chromium/147.0.7727.15
```

A failure line now looks like this one, from a real-Chromium run against
stubbed routes (not production):

```
event=recgov_login result=failure login_detail=no_logged_in_marker auth_status=200 auth_replies=1 unmatched_auth_posts=0 auth_flags=prompt_mfa auth_keys=access_token,account,prompt_mfa duration_ms=8636 form_ms=32 submit_ms=6066 browser=chromium/147.0.7727.15 inner_width=1440 url_path=/log-in modal_open=false artifact=20261201T064039Z-fc8fd0
```

| `login_detail` | Meaning | Next step |
|----------------|---------|-----------|
| `challenge_required` | auth endpoint replied 4xx "additional challenge required": reCAPTCHA scored the session too low | see [Current status](#current-status-additional-challenge-required) |
| `auth_rejected` | any other 4xx/5xx from the auth endpoint; `auth_error` says why | credentials or account state (locked, needs verification) |
| `no_auth_request` | submitted, but the auth endpoint never answered | client gave up before calling the API. **If `unmatched_auth_posts` > 0, suspect the URL matcher first** (`AUTH_PATH` in `login_outcome.py`): an auth-looking POST went out but didn't match. Confirm with `login_diagnose`, which prints every POST URL |
| `no_logged_in_marker` | auth replied 2xx, but the account button never appeared | MFA/verification prompt, or `LOGGED_IN_SELECTOR` is stale |
| `stale_selectors` | the login form never rendered | run `selector_check` |
| `edge_block` | the login page itself was a WAF/block page | source IP / edge |
| `unknown` | navigation or other unexpected error; `error_type` names the exception | sidecar logs around the same timestamp |

| Field | Notes |
|-------|-------|
| `auth_status`, `auth_replies` | status of the last auth reply, and how many there were |
| `auth_error` | server error text from a 4xx/5xx reply only; emails masked, capped at 200 chars |
| `auth_keys` | top-level key names of the auth reply (a token reply vs. a challenge reply look different) |
| `auth_flags` | top-level **auth-flow** booleans that are true, e.g. `prompt_mfa`. Nothing from nested objects such as `account`: flags about the person are personal data even at one bit |
| `form_ms`, `submit_ms`, `duration_ms` | time to the rendered form, time from submit to giving up, total |
| `inner_width`, `url_path`, `modal_open` | on failure: viewport width (in the narrow layout the account button moves into the Navigation Menu, so a small width would explain a missing marker), path (no query), whether the login modal was still open |
| `verification_notice` | on failure: `true` when the modal shows Recreation.gov's "Additional Verification Required … verify that you're human … complete the reCAPTCHA challenge" notice. Only this boolean is shipped; the modal's text (which shows the typed email) stays in the local facts file |
| `captcha_widget` | on failure: `rendered` if a visible reCAPTCHA iframe is on the page, `absent` otherwise. After a 4xx the sidecar waits `CHALLENGE_SETTLE_MS` (5s) before capturing so the widget has time to draw |
| `artifact` | on failure: session id of the [local debug files](#seeing-what-the-browser-showed), present only if they were written |

No values are read from a 2xx reply, which carries a JWT and the account
object. Only its key names and auth-flow flags are taken. The detail is also
attached to the app's `cart_add` event (`login_detail`, `login_status`) and to
`scan_results.cart_error`.

```logql
# Why are sign-ins failing?
sum by (login_detail) (count_over_time(
  {container="campbuddy-playwright-1"} | logfmt
  | event="recgov_login" | result="failure" [24h]))

# Sign-in success rate (0-1)
sum(count_over_time({container="campbuddy-playwright-1"} | logfmt | event="recgov_login" | result="success" [7d]))
/
sum(count_over_time({container="campbuddy-playwright-1"} | logfmt | event="recgov_login" [7d]))

# Every attempt, newest first
{container="campbuddy-playwright-1"} | logfmt | event="recgov_login"
```

The sidecar logs with the same `time LEVEL logger — message` format as the
app. Python's default `LEVEL:logger:message` would glue `event` onto the
logger name, and `| logfmt` would never match `event="recgov_login"`.

### Seeing what the browser showed

Grafana says *that* a sign-in failed. The debug files say what the page looked
like. They live **on the droplet only**, in `./data/debug` (mounted at
`/app/debug` in the sidecar). They can show the account holder's name and a
trace holds session cookies, so never paste them into issues or chats.

| File | When | Contents |
|------|------|----------|
| `<artifact>-login.png` | every failed sign-in | viewport screenshot at the moment we gave up (full-page captures resized the page and timed out on the 1-vCPU VPS) |
| `<artifact>-login.json` | every failed sign-in | the login modal's own text (`modal_text`: the verification notice shows up here), header button labels, dialog/heading text, `method path status` of every recreation.gov API call and page navigation after submit (no query strings, no bodies), the auth reply's key names, timings |
| `<artifact>.webm` | opt-in `video` | video of the whole session. The email is visible being typed; the password shows as dots |
| `<artifact>-trace.zip` | opt-in `trace` | Playwright trace (DOM snapshots, network, console), **started after the auth reply** and only after the password field has been cleared (snapshots record input values), so the password is in neither the requests nor the DOM. If the field can't be cleared, no trace is started |

Retention: newest 20 screenshots/facts files and 5 videos/traces. Files are
root-owned and `0600`, so a plain `scp` gets "Permission denied". Make a copy
you own, fetch it, then delete the copy. `sudo docker compose cp` doesn't help:
its copies are root-owned too.

```bash
# on the VPS (app dir: /home/oby/campbuddy)
cd ~/campbuddy
sudo cp data/debug/<artifact>* ~/ && sudo chown oby:oby ~/<artifact>*

# on your laptop
scp 'oby@<vps>:~/<artifact>*' /tmp/campbuddy-debug/
npx playwright show-trace /tmp/campbuddy-debug/<artifact>-trace.zip   # step through the session

# back on the VPS
rm ~/<artifact>*
```

Delete the local copies when you're done: the video and facts file show the
account email.

To turn on video and trace for one debugging window, and only briefly: on the
1-vCPU VPS, video roughly doubled the sidecar's CPU use and pushed one sign-in
to ~245s of the app's 260s budget (scan 25, Dec 1). Prefer `trace` alone,
and add `video` only when you need to watch the whole session:

```bash
echo 'PLAYWRIGHT_DEBUG_ARTIFACTS=trace' >> .env   # or video,trace
docker compose up -d playwright
# ... run the attempt, fetch the files ...
sed -i '/^PLAYWRIGHT_DEBUG_ARTIFACTS=/d' .env && docker compose up -d playwright
```

The sidecar logs `event=debug_artifacts writable=true|false modes=...` at
startup. `writable=false` means no files will be written at all; check the
`./data/debug` mount. Each saved video or trace is logged as
`event=debug_artifact session=<artifact> kind=video|trace`.

### First run with auto_book

When enabling auto_book on a scan, the first thing to confirm is that the
cart path is being reached at all:

```logql
{container="campbuddy-app-1"} | logfmt | event="cart_add"
```

Nothing at all means the runner returned before the cart phase — almost always
because the run found no *new* sites (dedup: a site already in `scan_results`
is not re-carted). `result=skipped reason=no_credentials` means the scan is
configured but the account has no Recreation.gov login stored; check with
`docker compose exec app python cli.py list-users` and look for `recgov=yes`.

Expect `reason=login_failed` from the production host: as of #79 the
automated sign-in is **not reliably working there** (see
[Current status](#current-status-additional-challenge-required) below). It
works from a dev laptop, so a passing local test says nothing about
production.

### Investigating login_failed

Start with `login_detail` on the [sign-in events](#sign-in-outcomes): it
answers most of what this section used to require a manual run for. For a
deeper look (page probe, captcha nodes, browser-identity A/B tests),
`playwright_service/login_diagnose.py` stops at the login step and places no
cart holds:

```bash
docker cp playwright_service/login_diagnose.py \
    "$(docker compose ps -q playwright)":/app/login_diagnose.py
docker compose exec -T playwright python /app/login_diagnose.py \
    --email you@example.com --password 'your-password'
```

| Verdict | Meaning |
|---------|---------|
| `EDGE_BLOCK` | the page itself was challenged — edge/WAF, usually the source IP |
| `STALE_SELECTORS` | the form markup changed again; run `selector_check` |
| `AUTH_REJECTED` | an auth request was sent and refused — credentials or account state |
| `SILENT_REJECTION` | form submitted, no auth request ever sent — reCAPTCHA bot scoring |
| `SUCCESS` | sign-in works from this host |
| `PAGE_OK` | `--no-submit` run: page and fields fine, no login attempted |

`SILENT_REJECTION`: the client gives up before calling the API, so nothing
reaches Recreation.gov to reject — reCAPTCHA scored the browser too low to
even submit. `AUTH_REJECTED`: the request reached Recreation.gov and came back
4xx; the redacted response body is printed, and its `error` field says why.

| Flag | Use |
|------|-----|
| `--no-submit` | probe the page without a login attempt (safe to repeat; no lockout risk) |
| `--settle N` | seconds to watch after submit (default 60) |
| `--as-macos [MAJOR]` | present as macOS Chrome via CDP (UA, client hints and `userAgentData` agree) |
| `--channel chromium` | drive the bundled Chromium instead of the default Google Chrome (`PLAYWRIGHT_CHANNEL`), for an A/B against it |
| `--profile DIR` | persistent profile, so cookies/localStorage survive between runs |

#### Current status: "additional challenge required"

On the production droplet the diagnostic reports `AUTH_REJECTED` with
`400 {"error":"additional challenge required"}` from
`POST /api/accounts/login/v2/`, intermittently. reCAPTCHA Enterprise still
issues a token (its own 200 only means a token was minted, not that it scored
well); this error is what Recreation.gov does with a low score.

| Hypothesis | Status |
|------------|--------|
| Source IP / datacenter reputation | **Ruled out** (#78) — a real Chrome tunnelled through the droplet's own IP gets 200 |
| Browser identity (UA, client hints) | **Ruled out** (#79) — `--as-macos` still gets 400 |
| Bundled Chromium vs. real Google Chrome, and Playwright's automation tells | **Ruled out** (#105) — scan 26 (Dec 1) ran patchright + Chrome 158 and still got 400, with `verification_notice=true captcha_widget=rendered` |
| Host environment: no GPU (SwiftShader WebGL), 1 vCPU (`hardwareConcurrency=1`), Xvfb display | **Untested, leading** — the only remaining difference from the passing real Chrome (#78), which ran on a laptop with a GPU. Test: patchright + Chrome on a machine with a GPU, tunnelled through the droplet |
| Fresh, unrecognised device on every run | **Untested, weaker** — `--profile` (the passing real Chrome also had a fresh profile) |

Update this table when a hypothesis is tested, and remove the section once
production sign-in is fixed.

### Alerting

No Prometheus needed — point a Grafana alert rule at the Loki datasource:

```logql
sum(count_over_time({container="campbuddy-app-1"} | logfmt
    | event="cart_add" | result="failure" [15m])) > 3
```

`reason="login_failed"` is the one worth paging on: it means Recreation.gov
started rejecting sign-ins, which is how the last outage began. Note that
cart-adds are sparse (a handful per scan interval), so use `count_over_time`
windows of 15m or more rather than `rate()`.

If you later want 13-month retention or cheaper wide-range queries, the
`reason` codes are already low-cardinality and map straight onto
`cart_add_total{result,reason}` — that needs a `/metrics` endpoint in
`main.py` plus a scrape config in the Grafana Cloud agent.

## Prometheus (metrics) — PromQL

Container label is `name` (not `container`). Available `container_*` metrics:
`container_cpu_usage_seconds_total`, `container_memory_usage_bytes`,
`container_last_seen`, `container_fs_usage_bytes`,
`container_network_{receive,transmit}_bytes_total` (+ error/drop counters),
`container_spec_memory_reservation_limit_bytes`.

```promql
# Memory per campbuddy container
container_memory_usage_bytes{name=~"campbuddy-.*"}

# CPU cores used (rate over 5m)
rate(container_cpu_usage_seconds_total{name=~"campbuddy-.*"}[5m])

# Is a container alive / restarting? (gap => not seen)
time() - container_last_seen{name="campbuddy-app-1"}
```

## Debugging playbook

- **Scan not finding / booking sites** → `campbuddy-app-1` logs, filter for the
  scan id or campground; check `campbuddy-playwright-1` for cart failures.
- **No notification received** → `campbuddy-app-1` logs, filter `notifier` /
  `smtp` / `telegram`.
- **API/UI broken** → `campbuddy-api-1` (500s, auth) then `campbuddy-frontend-1`.
- **App crash-looping / slow** → Prometheus `container_last_seen` gaps +
  `container_memory_usage_bytes` near the reservation limit.

## Setup

The MCP server is configured in [`.mcp.json`](../../.mcp.json) (project root):
`uvx mcp-grafana --disable-write` (read-only), `GRAFANA_URL` inline, token via
env var. The **service account token is never stored in the repo** — export it
in your shell so Claude Code inherits it at launch:

```bash
# ~/.zshrc  (Grafana → Administration → Service accounts → Viewer role → token)
export GRAFANA_SERVICE_ACCOUNT_TOKEN=glsa_...
```

Then start Claude Code from that shell and run `/mcp` to approve + verify the
`grafana` server. `--disable-write` keeps it read-only; drop that flag only if
you want Claude to build/edit dashboards.

### Troubleshooting: every call returns 503

Grafana Cloud's free tier **pauses the instance after a period of
inactivity**. While paused, every API call — and therefore every MCP tool —
fails with an empty-looking 503 (the MCP surfaces it as
`getDataSources (status 503): {}`). Confirm with curl, which shows the body:

```bash
curl -s -H "Authorization: Bearer $GRAFANA_SERVICE_ACCOUNT_TOKEN" \
  https://onurburak9.grafana.net/api/datasources
# {"code":"Loading","message":"Click on the checkbox to continue loading your instance"}
```

Fix: open https://onurburak9.grafana.net in a browser, tick the checkbox, and
wait for the instance to finish loading. No token or MCP
change is needed — retry the query once the UI loads. This is a human
verification gate; don't automate it.

Pausing blocks querying, not ingestion: after a pause, daily line counts for
`campbuddy-app-1` were continuous with no gap, so no logs are lost. A 401/403
instead means the token is wrong or expired; an empty `GRAFANA_SERVICE_ACCOUNT_TOKEN` means Claude Code was launched from a
shell that didn't export it.
