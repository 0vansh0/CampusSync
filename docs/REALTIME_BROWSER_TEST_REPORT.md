# Real-time Browser Test Report — Milestone 12C.3

## Scope and environment

Scope is RTA-01 only. Browser checks used the repository's disposable runner (`npm run qa:run -- --suite realtime-browser --students 8`) with synthetic demo accounts, sandbox delivery disabled, and fresh run-owned PostgreSQL databases. No test targeted `campussync` or the persistent manual `campussync_qa` database.

| Run | Result | Baseline | Cleanup |
| --- | --- | --- | --- |
| `d7c8d75ff851` | Failed before booking: observer redirected to sign-in and had no live badge | 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings, 0 outbox | Verified; run-owned DB and volume removed |
| `44d836502863` | Failed before booking: live badge was absent; final browser context was sign-in | Same baseline | Verified; run-owned DB and volume removed |
| `79e26dedfbca` | Passed full booking propagation assertions; final census 1 booking, 2 outbox rows, 1 pass | Same synthetic baseline | Verified; run-owned DB and volume removed |

The successful 12C.1 browser smoke (`9ed584beb7a5`) proves authenticated profile retrieval in a disposable browser only; it does not prove realtime propagation.

## Scenario intended by the browser test

The new Playwright scenario creates independent sessions for Student A, Student B, an unrelated student, an administrator reservation view, an administrator dashboard, and assigned staff. It expects the live indicators and pre-booking views, makes a UI booking, then asserts the rendered admin reservation, dashboard metric, staff expected-arrival row, and Student B's unavailable bed. It also listens for domain events using the unrelated synthetic account and checks the outbox publication in PostgreSQL.

The first implementation opened the admin dashboard in a second tab sharing the same refresh cookie. Inspection of the auth code showed refresh-token rotation, so the test was changed to use a second independent admin context. The harness now navigates within authenticated SPA contexts, skips the intro overlay, uses the configured open business-time window, and asserts UI elements by their actual structure. These were test-harness corrections; no unrelated login/session defect is claimed.

## Final successful run — 2026-12-10

Run `79e26dedfbca` passed using disposable database `campussync_test_79e26dedfbca` with 8 synthetic students. Baseline was 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, no student bookings, and no outbox rows. Final census had one booking, two outbox rows, and one Digital Pass. The runner verified removal of only this run's database container and volume; the main and persistent manual QA environments were not targeted.

Separate authenticated contexts represented Student A, Student B, an admin reservation view, a separate admin dashboard session, assigned staff, and an unrelated student. Student A held and confirmed one bed. Without refresh, the administrator reservation row and confirmed count updated, assigned staff expected-arrivals showed the student as expected (not admitted), and Student B's same bed became unavailable. The unrelated student page did not expose the record and their authenticated socket received zero domain events. PostgreSQL confirmed the booking and published `reservation.confirmed` outbox row.

Observed timing: outbox-created-to-assertion-complete 324 ms; confirmation-response-to-assertion-complete 312 ms. This is one proxy sample, not a commit timestamp, percentile, or guarantee. See `REALTIME_PROPAGATION_LATENCY.md`.

Earlier disposable attempts (`24219326eb0a`, `6d778f18a21d`, `3061faae02d1`) failed on test setup/assertions (booking-window clock, ambiguous selector, or intro splash); runner censuses and cleanup records are preserved. The last run passed after correcting these harness issues.

## Remaining limits

Duplicate/out-of-order injection, reconnect recovery, worker/API interruption, hold release/expiry/cancellation, room change/swap propagation, broad filters/pagination, broad socket authorization, and multi-instance behavior were not verified. RTA-01 therefore remains open.

See [archive/MILESTONE_12C_3_AUDIT.md](archive/MILESTONE_12C_3_AUDIT.md) and [REALTIME_PROPAGATION_LATENCY.md](REALTIME_PROPAGATION_LATENCY.md).

## Milestone 12C.3B recovery rerun — 2026-12-10

The earlier successful flow was repeated before source changes in run `6850a4dfd1ca`; it passed the same cross-portal assertions and cleanup. A subsequent recovery run `fb1ed5fbae0f` intentionally disconnected observer browsers but failed: Socket.IO's transient `connect_error` caused session restoration to clear authenticated state when the service was unreachable. The disposable database was captured and removed by the runner. This failure was retained as evidence.

After the targeted client correction in `apps/web/src/services/realtime.tsx`, run `4a9e86896402` passed. Observer contexts were placed offline while Student A committed the reservation, then restored. Administrator reservation and dashboard views and the assigned staff view re-established the `Live updates` state; missed reservation state appeared without a manual refresh. The student's bed remained unavailable. In the same isolated run, the already-published `hold.created` (older) and `reservation.confirmed` outbox rows were requeued by direct QA database manipulation. Their original IDs were delivered again; the admin view still contained exactly one reservation row, the metric stayed at one, and the bed remained disabled. No test-only event injection endpoint was added.

Run `4a9e86896402` baseline/final census: 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, zero bookings/outbox before; one booking, two outbox rows and one Digital Pass after. Runner cleanup verified the run-owned database/volume removal; manual QA and main databases were not targeted. The event was published and confirmed from PostgreSQL. Run output and sanitized artifacts are under `.qa-runs/4a9e86896402/` (local QA artifacts, not publication material).

The current test does **not** cover hold release/expiration, cancellation, API restart, publication interruption, room change/swap, filtered pagination/sorting, or multi-tab same-session refresh. The outbox replay is a duplicate/older-event client-state test; it is not a worker interruption/recovery test. These remain open.

## Milestone 12C.5B independent regression

Run `572276cdcd52` (`npm run qa:run -- --suite realtime-browser --students 8`) passed 1/1 after the offline-pass assertions were separated from this test. Student A's actual booking propagated without refreshing: the administrator reservation row and confirmed-booking count updated, assigned staff expected arrivals updated, and Student B saw the bed unavailable. The unrelated student socket observed 0 domain events. Observer contexts were genuinely disconnected during the booking and recovered state on reconnect. PostgreSQL had one committed booking and two outbox rows before run-owned cleanup. Cleanup was verified.

The outbox-created-to-browser-assertion proxy was 1,784 ms in this single run. It is not a paint timestamp or a percentile. Hold release/expiry/cancellation, outbox/API interruption, room change/swap, administrator filter coverage, 30 samples, and distributed Socket.IO behavior remain unverified.
