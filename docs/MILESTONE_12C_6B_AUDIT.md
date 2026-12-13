# Milestone 12C.6B Audit

Date: 2026-12-11  
Source revision: `f259c5a` (`f259c5a15e43e825905cb096b03111136446806e`)  
Working tree: dirty at start and finish; this checkout contains changes from prior active milestones. Do not attribute all working-tree changes to 12C.6B. The 12C.6B-specific frontend, QA, test and documentation files are listed below.

## Assessment

**B. PARTIAL — IMPROVEMENTS IMPLEMENTED BUT REQUIRED EVIDENCE REMAINS INCOMPLETE.**

Shared visual tokens and controls were tightened, an application route error boundary and mobile student navigation were added, oversized-file warnings were introduced, and the authenticated responsive navigation checks pass in isolated QA. Full large-file decomposition, application-wide typography/component migration, complete route/state localization and accessibility testing, production route transfer measurements, Lighthouse metrics, physical-device checks, and human usability testing remain incomplete. This milestone does not close A11Y-01, PERF-01 or any existing operational/security blocker.

## Independently verified baseline

The audit found an existing light-only token architecture and Source Serif 4 / Inter / Noto Sans Devanagari typography, feature-folder route modules, lazy route loading, shared Button and shared surface components (`surfaces.tsx` includes card/badge/input/table/loading/empty/error/modal patterns), and current English/Hindi resources. It also found no route-level React error boundary and no persistent mobile student navigation before this change.

Before and after source inventory in `apps/web/src` is unchanged: 56 TS/TSX/CSS files; 582 `text-xs` tokens, 67 exact 10px/11px classes, and 421 `rounded-full` tokens. The five identified modules remain at 644/618/559/326/323 lines (admin/dashboard/portals/student accommodation/landing) and 102,513/83,932/78,837/47,850/46,183 bytes. The exact small-text utility is visually floored at 12px, but source classes and pill tokens have not been comprehensively migrated.

## Changes in this milestone

- `apps/web/src/styles.css`: aligned root semantic values to the requested light palette and added a narrow 12px floor for exact 10px/11px text utility selectors. Font stacks and light-only mode were already present.
- `apps/web/src/components/ui/button.tsx`: 44px minimum action target, modest radius and token-based focus styling; no new component library.
- `apps/web/src/components/ui/RouteErrorBoundary.tsx`, `apps/web/src/routes/app.tsx`: route-scoped render error recovery with a safe retry and translated message; pathname changes reset the boundary.
- `apps/web/src/layouts/workspace.tsx`: student-only four-destination mobile bottom navigation using existing routes/localization, active state, safe-area padding and main-content clearance.
- `eslint.config.mjs`: warning-only 300-line maintainability signal for the five named feature files.
- `tests/a11y/student-mobile-navigation.spec.ts`: authenticated mobile navigation/axe viewport regression.
- `scripts/qa-run.mjs`, `playwright.config.ts`: browser suite selection includes the mobile test, prebuild occurs before preview startup, and only the Vite build subprocess receives production `NODE_ENV`.
- Added design-system, architecture, component inventory, mobile usability, Lighthouse, localization and institutional asset-permission reports; updated accessibility and release blocker reports.

The root visual palette's named opaque text/state pairs were calculated in `FRONTEND_DESIGN_SYSTEM.md`; they exceed applicable AA text ratios. These calculations do not validate every component, alpha-composited state, image or focus treatment. Login layout and light-only appearance were preserved.

## Runtime and quality evidence

Disposable run `15ff52f1c536` executed `npm run qa:run -- --suite authenticated-a11y --students 8` against database/role `campussync_test_15ff52f1c536`, with external delivery disabled. Authenticated student, administrator and staff axe tests and the responsive student navigation test passed: 4/4. Mobile viewport emulation covered 320, 360, 390, 412, 768, 1024 and 1280px. Baseline and post-test census matched: 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings and 0 outbox records. Run-owned database/volume cleanup was verified; persistent manual QA and main database were not targeted. It was a UI/a11y run; it did not make a booking.

An earlier equivalent run `757b940884bb` also passed 4/4 but built a development-mode preview artifact. The runner was corrected after finding that QA's `NODE_ENV=development` leaked into the Vite build. The production-mode retry `15ff52f1c536` passed the same tests and emitted a 492.13 kB entry, matching root build output. A separate attempt `1ad451973cf7` timed out while Playwright waited for a web server during concurrent API/web startup; no browser test ran, census matched, and cleanup was verified. The runner now builds first and starts preview afterward.

Root gates on 2026-12-11: `npm run typecheck` PASS; `npm run lint` PASS with five warning-only max-lines findings; `npm test` PASS, 17 files / 74 tests; `npm run build` PASS. The root build emitted a 492.13 kB entry (154.20 kB gzip), 334.64 kB largest secondary shared chunk (99.92 kB gzip), and 91.79 kB CSS (16.26 kB gzip). Route chunks were emitted; sizes are not authenticated route transfer measurements.

## Remaining limitations and blocker status

- Large feature modules were not split. Avoiding artificial fragmentation without route-level regression coverage was a deliberate scope choice; warnings now make this debt visible.
- Full `text-xs` and `rounded-full` use was not refactored. Their measured source counts are unchanged. The 10/11px appearance is raised to 12px through a compatibility rule only.
- Not all headings/card statistics across every route were converted or audited. No claim of complete design-token consolidation is made.
- The mobile test covers navigation layout and a portal axe scan, not full booking, pass, support or maintenance workflows. No screenshot was retained. Browser emulation is not Android/iOS device testing.
- The two-minute first-time booking target was not measured with human participants.
- Lighthouse and route network-transfer measurements, LCP/CLS/INP, screen-reader tests, complete keyboard test matrix and authenticated English/Hindi route-state coverage were not run.
- Institutional asset permissions for campus photography and IIT Patna marks remain unconfirmed; see `INSTITUTIONAL_ASSET_PERMISSIONS.md`. The project remains described as an unofficial synthetic-data prototype.
- Demo account choices and the demo password sentinel are gated by `import.meta.env.DEV` in login source; a string search of the successful production build found no demo account identifiers or password sentinel. The production-mode bundle excludes these development controls. The public bundle still contains permission-unconfirmed institute/hostel images, recorded as publication gate ASSET-01.
- A11Y-01 remains OPEN; PERF-01 remains OPEN. Historical AUTHZ-01, DEP-01, RTA-01, OPS-01, TX-01, OPS-02, OFF-01, PUSH-01 and LOAD-01 statuses remain unchanged.

## 12C.6B-specific files

Application/QA/test changes: `apps/web/src/styles.css`, `apps/web/src/components/ui/button.tsx`, `apps/web/src/components/ui/RouteErrorBoundary.tsx`, `apps/web/src/routes/app.tsx`, `apps/web/src/layouts/workspace.tsx`, `eslint.config.mjs`, `scripts/qa-run.mjs`, `playwright.config.ts`, `tests/a11y/student-mobile-navigation.spec.ts`.

Documentation: `FRONTEND_DESIGN_SYSTEM.md`, `FRONTEND_ARCHITECTURE_REFACTOR.md`, `FRONTEND_COMPONENT_INVENTORY.md`, `MOBILE_USABILITY_REPORT.md`, `LIGHTHOUSE_PERFORMANCE_REPORT.md`, `LOCALIZATION_COVERAGE_REPORT.md`, `INSTITUTIONAL_ASSET_PERMISSIONS.md`, `ACCESSIBILITY_REMEDIATION_REPORT.md`, `RELEASE_BLOCKERS.md`, this audit.
