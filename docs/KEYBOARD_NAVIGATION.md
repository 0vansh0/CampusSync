# Keyboard navigation status

## Verified from source

- The main workspace has a keyboard-reachable skip-to-main-content link and a focusable `<main id="main">` landmark.
- The language selector uses native buttons with `aria-pressed` state and visible focus rings.
- The global navigation uses links and buttons, includes Escape dismissal for open overlays, and reports expanded/collapsed state for navigation groups.
- The login form uses labels associated with controls, native submit behavior, and a keyboard-operable password visibility button.
- Reduced-motion preference is considered by the global menu and animated login/landing components.

## Not manually verified

Keyboard-only end-to-end completion of booking, roommate invitation, support/maintenance, global search, bulk actions, reports, QR desk, check-in and checkout was not exercised. Modal focus trapping/restoration and complex table keyboard behavior need route-level manual checks. Do not treat source inspection as a successful keyboard test.
