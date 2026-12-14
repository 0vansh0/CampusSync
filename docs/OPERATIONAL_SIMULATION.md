# Operational Simulation — Milestone 12B

## Result

**Simulation did not complete.** The isolated QA database and several core API/database cases were exercised, but the required two-phase operational lifecycle was not run. Milestone 12A's decision remains C and its P1 evidence blockers remain open. No physical check-in, checkout, key handover, room turnover, or phase-two admission is claimed.

## Environment boundary

`npm run qa:status` verified PostgreSQL 16 QA database `campussync_qa`, role `campussync_qa`, loopback port 55432, with 29 migrations. The guarded QA test scripts verified the target before mutation. No main `campussync` database was used. QA external delivery is disabled. No real students or external providers were contacted.

## Executed scenarios

- Auth/session/role API integration: 9/9 passed.
- Inventory API integration: 9/9 passed, including real CSV/XLSX template/import behavior and transaction rollback.
- Immersion API/PostgreSQL integration: 13/13 passed, including eligibility/window cases, phase release conflict, individual hold/confirmation/cancellation, conflicting bed claims, roommate-independent reservations, and rejection of collective booking hold/confirm/proposal APIs.
- Realtime outbox rollback: 1/1 passed; no committed-browser propagation was tested.
- Unit: 72/72 passed; root typecheck and lint passed.
- Authenticated Playwright: 6/10 passed; 4 axe scans failed. It did not exercise booking-to-operations flows.
- Root `npm run build`: PASS after the test run; 2,268 web modules, entry 485.58 kB / 151.67 kB gzip, largest secondary chunk 334.64 kB / 99.92 kB gzip.

## Not simulated

There was no complete authenticated student booking journey, four-context synchronization test, arrival admission, key custody, checkout, maintenance task lifecycle, inspection/turnover, late-departure case, phase-two admission, post-stay feedback, or reconciled admin report. No virtual clock was advanced. Current wall clock was 2026-12-09 (Asia/Kolkata). See `archive/MILESTONE_12B_E2E_REPORT.md` and `SIMULATION_DEFECT_REGISTER.md`.

## Decision

**C. BLOCKED — CRITICAL DEFECTS OR MISSING REQUIRED EVIDENCE.** This report is an honest partial QA execution record, not a full simulation certification.
