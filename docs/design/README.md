# App design mockups (December 2026)

Static mockups for carrying the landing page's design language
([design doc](../superpowers/specs/2026-12-01-landing-page-redesign-design.md))
into the login and logged-in pages. They're a reference for the redesign
issues, not product code.

Open `app-mockups.html` in a browser. A picker switches screens, and a
Day/Night toggle (it starts from your device setting) switches all of them
at once. The PNGs in `mockups/` are the same screens, linked from the issues.

| Screen | Mode | File |
|--------|------|------|
| Design rules page (`/design`) | day | `mockups/design-rules-day.png` |
| Log in | day / night | `mockups/login-day.png`, `mockups/login-night.png` |
| Scan · Overview | day / night | `mockups/scan-overview-day.png`, `mockups/scan-overview-night.png` |
| Scan · Results | day | `mockups/scan-results-day.png` |
| Scan · Settings | day | `mockups/scan-settings-day.png` |
| New scan wizard | day | `mockups/new-scan-wizard-day.png` |
| Account settings | day | `mockups/account-settings-day.png` |
| Admin | day | `mockups/admin-day.png` |
| Tutorial (tour step) | night | `mockups/tutorial-night.png` |
| First visit / no scans | day | `mockups/first-visit-day.png` |
| Landing section divider (contour, chosen) | day | `mockups/landing-divider-contour-day.png` |

Decisions captured here (owner, 2026-12-01):

- **Dividers:** landing sections are separated by divider C, two thin
  contour lines.
- **One day/night mode for the whole site.** The landing page, auth pages
  and the app share it. It follows the device setting
  (`prefers-color-scheme`) until the visitor picks; the toggle overrides
  it, and the choice is remembered.
- **The logo and the name always go home.** That's the landing page when
  logged out and the dashboard when logged in. On public pages a logged-in
  visitor sees **Dashboard** instead of **Log in**.
- **Clear zones in the app:**
  - a dark menu bar (forest by day, deep navy at night)
  - a white or dark scan list, with the open scan marked in orange
  - the main area on a pale sky with panels on top
- **Illustrations are images, not live 3D.** A low-poly tent, campfire,
  pine, birds and animals are rendered once and shipped as image files.
