# Accessibility Remediation Report — Milestone 12C.5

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
