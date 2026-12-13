# Accessibility Remediation Report — Milestone 12C.5

## Milestone 12C.6B update — 2026-12-11

Disposable run `757b940884bb` passed four authenticated browser tests: existing student, administrator and staff portal axe scans (3/3), plus a new student mobile-navigation check that includes an axe scan (1/1). The mobile test used synthetic login and viewport emulation at 320, 360, 390, 412, 768, 1024 and 1280px. Run baseline/post-test census matched and the run-owned database was cleaned up.

The new student bottom navigation has accessible localized text, active-route semantics and 44px+ controls; shared buttons are now at least 44px. The control keeps the mobile layout below `sm` and is not rendered at tablet/desktop widths. The pass did not test login contrast or the historic administrator accessible-name mismatch, all protected routes, English/Hindi route matrices, keyboard-only workflows or any screen reader. No physical-device testing was performed. **A11Y-01 remains OPEN**; these four tests do not establish WCAG conformance.

## Authenticated portal axe baseline

Run `a83f5e674d9f` used the disposable database and authenticated student/admin/staff accounts. All three scans failed `color-contrast`. Examples from axe's rendered-color computation were:

- Student breadcrumb/footer: foreground `#62748e` on `#f7f8fc`, 4.48:1 (required 4.5:1).
- Administrator keyboard hint: `#62748e` on `#f1f5f9`, 4.34:1.
- Administrator small chart labels: `#90a1b9` on `#fbfcfd`, 2.56:1.
- Additional muted labels included 4.36:1 on pale indigo surfaces.

The first run also included transient fade/entrance animation states. The regression test now requests reduced motion and waits for route presentation to settle so the scan evaluates a stable state.

## Remediation and re-test

`apps/web/src/styles.css` assigns darker accessible neutral slate tokens (`slate-400` and `slate-500`) for the same cool gray-blue visual family. This fixes the affected muted label contrast without a global forced color override. `tests/a11y/authenticated-portals.spec.ts` now emits element-level axe evidence and scans after reduced-motion presentation settles.

Run `4a9071eea8ab`: authenticated student, administrator and staff portal scans passed, 3/3. The disposable baseline and final census matched and cleanup was verified.

## Scope not covered

The historic admin accessible-name mismatch was not independently reproduced by the current portal axe scan, and this run does not prove it was corrected. Login/password recovery, all protected routes and interaction states, English/Hindi, manual keyboard workflows, screen readers and responsive sizes were not comprehensively scanned. No physical device or assistive technology testing is claimed. This is not WCAG certification; A11Y-01 remains open pending the entire authenticated route and manual test matrix.

## Milestone 12C.5B regression

`npm run qa:run -- --suite authenticated-a11y --students 8` passed 3/3 authenticated student, administrator, and staff portal scans in disposable run `9fcd3689aa1a`. Baseline/final census remained 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings and 0 outbox; run-owned cleanup was verified. This bounded route set does not cover login contrast, the unresolved administrator accessible-name scenario, the full protected-route/interaction matrix, keyboard workflows, Hindi, or assistive technology. A11Y-01 remains open.
