# Axe CI testing

The existing `.github/workflows` accessibility workflow installs Chromium and runs `npm run test:a11y` on pull requests and pushes. This milestone expanded the same Playwright suite with: public service-worker Cache Storage inspection for `/api/` entries and login keyboard focus at a 320px viewport. Existing `@axe-core/playwright` tests remain scoped to `/` and `/login`.

Authenticated route and dynamic operational-state axe scenarios are still absent. CI enforcement exists for the public suite but does not establish accessibility of private routes or full WCAG conformance. Local suite result: 6 Playwright tests passed (including the two public axe scans); API proxy requests logged connection refused because the API was not running. No authenticated pages were tested.
