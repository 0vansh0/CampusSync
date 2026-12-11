# Milestone 12C.4 Audit

**Assessment: B. PARTIAL — executed scenarios pass, required operational and transaction evidence remains incomplete.**

Date: 2026-12-10 (Asia/Kolkata). Source HEAD: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`. The worktree was already dirty before this milestone. Directly changed for 12C.4: `apps/api/src/modules/immersion/arrival.ts`, `apps/api/src/modules/immersion/router.ts`, `tests/arrival-validation.test.ts`, `tests/physical-operations.integration.test.ts`, `scripts/qa-run.mjs`, and the reports listed below.

## Evidence executed

| Disposable run | Command | Outcome | State / cleanup |
|---|---|---|---|
| `b2f1d069d705` | `npm run qa:run -- --suite operations --students 8` | Migrations applied; 2 PostgreSQL/API tests passed. Authorized staff readiness persisted with staff attribution; unassigned staff received 403 and caused no readiness row. | Baseline and post-suite: 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings, 0 outbox. Run-owned DB/container/volume removed and verified. |
| `cc3ffb80ac59` | `npm run qa:run -- --suite immersion --students 8` | Existing immersion integration suite: 13/13 tests passed. | Baseline: 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings. Post-test: 9 students, 605 rooms, 1,536 beds, 6 booking rows, 12 outbox rows. Isolated run-owned DB/container/volume removed and verified. |
| `dd0401325244` | `npm run qa:run -- --suite operations --students 8` | 3/3 PostgreSQL/API tests passed. Includes actual synthetic booking, readiness rejection, concurrent two-staff check-in, committed-operation supervisor recovery after assignment revocation, individual key issue/return, and checkout. | Baseline: 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings. Before cleanup: 1 booking, 1 admission, 1 checkout, 1 key custody, 1 key-return event, 1 Digital Pass, 2 outbox events. Run-owned DB/container/volume removal verified. |

Failed attempts were retained: `7eee148d56ca` failed while restoring a joined assignment fixture after admission/recovery had already succeeded; `3c2512f355bd` and `f607cf2ff14d` exposed Prisma `void` result misuse in key issuance locking. Each failure captured post-test census and verified run-owned cleanup. The final run above passed after correcting the locking API.

These are synthetic disposable fixtures. Final operational records existed only in the disposable run and were captured before cleanup. No shared-key transfer, key concurrency, checkout concurrency, room turnover, physical QR scanning, or real-camera test was executed.

## Defect found and correction

`readinessInput` was a strict Zod object that omitted `counterId`, while `POST /staff/readiness` read that field to authorize the counter. The schema now requires `counterId`, and the route uses the parsed value. A new end-to-end synthetic workflow also exposed Prisma raw SQL calls treating PostgreSQL's `pg_advisory_xact_lock` (`void` result) as a row-returning `$queryRaw`; those locks now use `$executeRaw`. Key asset serialization uses a transaction-scoped advisory lock keyed to the asset ID. The final PostgreSQL route run verified key issuance and return.

## Blocker decisions

| Blocker | Decision | Missing closure evidence |
|---|---|---|
| OPS-01 | OPEN | Admission/rejection, individual key issue/return, and checkout were executed against PostgreSQL. Shared-key lifecycle, checkout/turnover, late-departure, failed-inspection, pass matrix, browser, and camera evidence remain missing. |
| TX-01 | OPEN | Existing hold claim contention plus one actual two-staff concurrent admission passed. Required key/checkout, waitlist, room change/swap, emergency, cancellation/expiration, and broader inventory races remain untested. |
| OPS-02 | PARTIAL — OPEN | A committed check-in was reconciled through the admin supervisor API after the staff assignment was revoked; staff mutation and staff operation lookup were denied, and audit attribution was checked. The authorized supervisor browser workflow and genuinely uncommitted recovery case remain unverified. |

AUTHZ-01, DEP-01, and RTA-01 retain prior open statuses. No unrelated blocker is closed here.

## Quality gates

- `npm run qa:run -- --suite operations --students 8`: final run `dd0401325244`, exit 0; 3 tests passed; isolated cleanup verified. Earlier failed attempts and their cleanup are recorded above.
- `npm run qa:run -- --suite immersion --students 8`: exit 0; 13 tests passed; isolated cleanup verified.
- `npm run lint`: exit 0.
- `npm test`: first run 73 passed / 1 failed because the readiness schema test omitted the newly required `counterId`; updated test; rerun 74/74 passed across 17 files.
- `npm run typecheck`: exit 0 (root command, including Prisma generation and both workspaces).
- `npm run build`: exit 0 (root command, API and web workspaces). Web output: CSS 90.48 kB (16.06 kB gzip); largest emitted JS chunk 485.67 kB (151.72 kB gzip). This build result is not operational workflow evidence.

## Limits

No authenticated browser operational scenario or real QR camera scan was executed. Shared key transfer, Phase 1 late departure, Phase 2 reuse, failed inspection, turnover, broad last-bed/hold/waitlist/change/swap/emergency contention, full invariant census, and actual disconnected-response simulation remain unverified. The committed recovery test called the authorized supervisor API directly rather than exercising the UI. Main and persistent manual QA databases were not targeted.
