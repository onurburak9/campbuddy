# ADR 009: Share Recreation.gov fetches across scans

**Date:** 2026-12-01
**Status:** Accepted, implemented (#102). The code is in `core/availability_cache.py`,
attached in `core/availability.py::check_availability`.

## Context

Every scan queried Recreation.gov independently. For each campground, a run
fetched the campsite metadata (paginated) and one month of availability per
month in its search window. N scans watching the same campground and month
made N identical requests per interval.

That costs Recreation.gov load. It also costs time on our 1-vCPU host: camply
rate-limits itself to 3 requests/s per process, so the duplicates queue behind
each other. Campnab, the closest comparable service, batches members'
searches into one scan, and we want to be at least as considerate.

## Decision

Cache the two camply calls that reach Recreation.gov, below
`check_availability`, and keep all filtering per scan:

| Call | Cache key |
|------|-----------|
| `get_recdotgov_data(campground_id, month)`: month availability, parsed JSON, after camply's own retries | `("availability", provider, campground_id, "YYYY-MM")` |
| `paginate_recdotgov_campsites(facility_id)`: campsite metadata, once per campground | `("metadata", provider, campground_id, equipment)` |

- **Freshness.** A scan uses an entry only if it is younger than half its own
  `polling_interval`, capped at 60 s. An entry's age counts from the end of the
  fetch, so with the full interval a 60 s scan would reuse its own 58 s-old
  result on the next run and really check every 2 minutes.
- **Single flight.** A per-key lock makes concurrent scans (APScheduler's
  thread pool) wait for the in-flight fetch instead of duplicating it. They
  wait at most 30 s, then fetch for themselves. camply retries a failing
  availability request for up to 100 minutes, sleeping up to 30 minutes between
  attempts, and one scan's backoff must not hold up the others.
- **Failures are never cached.** The next scan fetches again.
- **Each scan receives a deep copy,** so in-place processing can't leak
  between scans.
- **Methods are wrapped on each search's own provider instance.** Nothing
  global is patched, and a non-Recreation.gov or mocked provider is left
  alone.
- **Every fetch logs** `event=availability_fetch ... cache=hit|miss|wait`.

## Alternatives considered

1. **Wrap camply's request methods (chosen).** The least change to how we
   search. The cost is that we depend on two camply method names
   (`get_recdotgov_data`, `paginate_recdotgov_campsites`) in a version pinned
   at 0.34.1 (ADR 005). If camply renames them, `attach` logs a
   warning and scans run as before, unshared. `availability_fetch` events
   disappear, which shows up in Grafana.
2. **Group scans by campground into one job,** fetching once and fanning out.
   It shares more, but it changes scheduling, run records and per-scan
   intervals.
3. **Call the availability endpoint ourselves.** Most control, but the most
   code, and it duplicates camply's parsing and filtering.

## Consequences

- With a 60 s cap, sharing happens when scans for the same campground and
  month run within a minute of each other. Scans on different intervals still
  drift apart, so the hit rate depends on timing. The Grafana queries in
  `docs/agents/debugging-with-grafana.md` measure it.
- RIDB lookups made while camply builds a search (resolving recreation areas
  and campsite ids to campgrounds) are not shared. They hit a different API
  and are out of scope here.
- The cache is per process and in memory. A restart starts it empty.
