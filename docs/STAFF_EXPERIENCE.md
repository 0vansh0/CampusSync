# Staff experience — operational stabilization

## Existing operational journey

The staff start route redirects to the check-in desk. The current arrival desk requires an assigned counter, accepts a decoded QR credential or exact booking reference/roll number, verifies with the API, requires identity confirmation, records room readiness, and submits admission through the server. Key issuance is exposed only when the assigned counter permits it. A manual lookup route is available if camera access fails. Camera startup errors are shown and the scanner effect stops/clears when the scanner closes or the component unmounts.

Checkout, occupancy, hostel maintenance, housekeeping/turnover and support are routed to their existing feature modules. `docs/check-in-operations.md`, `docs/key-custody.md`, and `docs/milestone-6b-checkout-turnover.md` describe existing state and operational protections.

## Milestone 11I.3 changes

- `/staff/gate` now presents authenticated staff title, department, primary hostel and active counter permissions from the staff dashboard/counter APIs.
- Available links are based on assigned counter/hostel/department data; API authorization remains decisive.
- The home checks the current user's local operation queue and persistently surfaces interrupted or review-required operations after navigation/refresh on the same device.
- Staff checkout and housekeeping operational queries now use the existing bounded 20-second fallback when realtime is not live.
- QR verification, physical admission, checkout and key custody services were retained; this milestone did not replace them.

Automated verification for this code change: unit suite (61 tests/13 files), lint, web/API typechecks and both production builds passed. The PostgreSQL suite rejected the configured database name because it does not end in `_qa` or `_test`; no integration cases ran and the database was not modified. No QR scan, physical admission, key issuance, checkout, task completion, staff-permission workflow or mobile-device flow was executed in a browser.

## Remaining operational gaps

Full outbox events for arrival-slot edits, check-in/out, key custody, readiness and room change/swap are not present/verified; bounded query polling and reconnect reconciliation are fallback paths. Cross-account IndexedDB cleanup, multi-counter concurrency, browser camera capabilities and one-handed physical-device workflows remain unverified. Do not treat QR decoding as authorization: the API remains the verification authority. See [Milestone 11I.3 audit](archive/MILESTONE_11I_3_AUDIT.md).
