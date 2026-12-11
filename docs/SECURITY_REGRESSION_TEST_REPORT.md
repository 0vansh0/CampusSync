# Security Regression Test Report — Milestone 12C.2

## Disposable runtime run

`npm run qa:run:integration -- --students 8` — exit 0; run `480bfcaed0a3`; synthetic disposable database, matching run-owned role, preflight and PostgreSQL identity verification passed; 29 migrations; run-owned container and volume cleanup verified.

- Auth: 9/9.
- Inventory: 9/9.
- Immersion: 13/13.
- PostgreSQL real-time outbox rollback: 1/1.
- Total reported integration assertions: 32 passed, 0 failed.

New cross-student probes confirm foreign booking list omission, null pass metadata without private fields, foreign pass issuance rejection (404), foreign cancellation rejection (404), and unchanged owner booking status (`CONFIRMED`).

## Root quality checks

- `npm test`: 74 passed across 17 files.
- `npm run typecheck`: exit 0.
- `npm run lint`: exit 0.
- `npm run build`: exit 0 (API and web); Vite retains its existing chunk-size warning.
- `npm audit --json`: exit 1, 0 critical / 5 high / 5 moderate remaining.
- `npm audit --omit=dev --json`: exit 1, 0 critical / 5 high / 5 moderate remaining.

The previous authenticated axe failures remain historical and were not rerun for this milestone. This report does not close A11Y-01 or assert full security coverage.
