# Accessibility audit (Milestone 11I.6)

Automated Playwright/axe coverage scanned the public landing and login pages at 390 CSS pixels with no reported axe violations. A 320px keyboard-focus check for the login page passed. The service-worker cache assertion also passed in the public browser context. The workflow is wired into the existing GitHub Actions accessibility workflow. WCAG scans are not coverage of the authenticated student, staff or admin routes.

Manual keyboard-only tests for booking, bed selection, staff scanner/admission, checkout/key custody, admin search/tables/dialogs, and operation reconciliation were not performed. NVDA, VoiceOver and TalkBack testing was not performed. No full WCAG 2.2 AA conformance claim is made.
