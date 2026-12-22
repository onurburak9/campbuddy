# Site preferences in the scan wizard

**Date:** 2026-12-22
**Status:** Built.
**Builds on:** `2026-12-21-site-fit-design.md` (backend, live since #149).

## Why

Site preferences work, but can only be set through the API or `scans.yaml`, so no camper can use
them. This adds an optional wizard step, and makes the choice visible and editable afterwards.

## The step

Third of four: Campground, Dates and gear, **The site**, How we tell you.

```
step 3 of 4
What matters at the site?
Optional. You'll hear about every open site either way. Pick what you'd like and we'll list the best fits first.

What would you like at the site?
[Shade] [Water nearby] [Level driveway] [Drive-in parking] [Pets allowed] [Electric hookup]

Which of these are must-haves? (optional)                          <- only once something is picked above
[Shade] [Water nearby]                   <- only what's picked above
A site that says it doesn't have one is still sent, just listed last. If it doesn't say, check
before you book.

Some sites don't list all of this. You'll still get the alert, it just won't mention that detail.

[Back] [Next: how we tell you]                                      [Cancel]
```

- Picking in the first row saves `"nice"`; picking it in the second makes it `"must"`. Unpicking in
  the first row removes it from both.
- Nothing is required. Next works with nothing picked, and the scan is created with
  `site_preferences: null`, so its alerts look as they do today.
- "Must-haves", not "dealbreakers": the backend never hides an opening, and "dealbreaker" would
  suggest it does.

## After the scan exists

- **Edit what we watch** (settings tab): the same two rows, between dates and notifications.
  Clearing every pick sends `null`, which clears the saved preferences.
- **What we watch** summary: a "Site" row, e.g. `Shade (must-have), Water nearby`, or `Any`.
- **Configuration** card (overview, and the admin scan page): the same row.

## Approaches

- **One three-state chip per preference:** compact, but nobody expects a second tap to mean "must".
- **Any / Nice / Must row per preference:** clear, but six rows is heavy for an optional step.
- **Two chip rows (picked by the owner):** each tap does one thing, and it reuses `ChoiceChip`.

## Builder's calls

- Labels live in `lib/sitePreferences.ts`, like `lib/equipmentTypes.ts`. The fields are one
  component shared by the wizard and the edit form.
- No new "Skip" button: Next already skips. No guided tour for this step.
- Frontend only: the API already accepts, validates and returns `site_preferences`.
- Tests: form state, the fields, the wizard (skip and pick), settings and Configuration in vitest;
  the two e2e wizard specs that create a scan get the extra Next, and one also picks preferences.

## Not included

- Reason lines on the results tab (needs the verdict stored).
- Hiding the step for other providers: only Recreation.gov can be selected today.
