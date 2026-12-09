# Final Accessibility Report — 11I.7

Target: WCAG 2.2 AA practices. This report documents the actual limited test scope and makes no full-conformance claim.

## Automated and keyboard evidence

- Playwright/axe ran on `/` and `/login` at 390×844; **0 violations reported** on those two scanned states.
- Login keyboard test: first Tab produced a visible focus outline.
- Login at 320 px: no horizontal overflow after the responsive header fix.
- Guest language selector changed the document language, survived refresh, and returned to English.
- Reduced-motion emulation skipped the intro splash.
- Service-worker public cache inspection found no cached `/api/` paths.

## Not covered

No authenticated student/admin/staff route was scanned; no full keyboard-only booking or physical operations flow was completed; no screen reader (NVDA, JAWS, VoiceOver, TalkBack) was used; no 200% text-resize audit, color contrast inventory, table/dialog/focus-obscuration audit, or physical mobile test was completed. These checks are **BLOCKED / NOT VERIFIED**, not compliant by inference.

## Correction made

The login page language selector caused 16 px horizontal overflow at 320 px. The header now wraps and automated regression verifies the page fits 320 CSS px. The approved composition and fields are unchanged.
