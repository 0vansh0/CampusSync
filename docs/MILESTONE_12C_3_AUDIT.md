# Milestone 12C.3 — Real-Time Synchronization Audit

## Overall assessment

**B. PARTIAL — synchronization works in the executed scenario, but required evidence remains incomplete. RTA-01 remains OPEN.** The core student booking-to-open-admin/staff/eligible-student propagation passed in a disposable, database-backed browser test. Recovery, broader event coverage, and sufficient performance sampling have not been demonstrated.

## Source and isolation

- Git revision: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`; working tree was dirty before and during testing, so the revision does not uniquely identify all tested changes.
- Successful run: `79e26dedfbca`; database/role `campussync_test_79e26dedfbca`, loopback-only, 8 synthetic students, isolated Compose DB volume, external delivery disabled.
- Baseline census: 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 student bookings, 0 realtime outbox rows.
- Final census: 1 student booking, 2 outbox rows, 1 Digital Pass. Runner status was `PASSED`; cleanup verified the run-owned DB container and volume were removed. Main `campussync` and persistent manual `campussync_qa` were not targeted.

## Existing event pipeline

Booking confirmation uses the canonical authentication, eligibility, inventory, and PostgreSQL transaction services. Reservation state and the `reservation.confirmed` outbox record are written in the transaction. The API dispatcher emits `domain:event` for committed records and records publication; this is at-least-once delivery. Authenticated Socket.IO connections receive server-derived scopes. The web client deduplicates event IDs in-process, invalidates targeted TanStack Query keys, and refetches authoritative API data. `/api/` is excluded from service-worker caching. An earlier disposable rollback test passed 1/1, proving only the tested outbox rollback coupling.

## Successful browser evidence

The test used independent authenticated contexts for Student A, Student B, two admin sessions, assigned staff, and an unrelated student; it also listened on an authenticated unrelated-student socket. Student A created a hold and confirmed a booking through the browser. PostgreSQL contained the committed reservation and published outbox event. Without refresh:

- Admin reservation row and confirmed-booking metric updated.
- Assigned staff expected-arrivals displayed the reservation as **Expected arrival**, not physical admission.
- Student B saw the same bed unavailable.
- Unrelated student UI did not expose the record; unrelated socket observed zero domain events.

Timing for this single run: outbox `createdAt` 2026-12-10T16:13:00.235Z; confirmation response observed 2026-12-10T16:13:00.247Z; assertion completion 2026-12-10T16:13:00.559Z. Outbox-created-to-assertion interval was 324 ms; response-to-assertion interval was 312 ms. These are proxies, not exact commit/paint timestamps. No percentile is reported from one sample.

## Defects found and changes

- Staff expected arrivals were absent from the command home; added an assignment-scoped API and UI that only includes confirmed reservations in active verification-capable counter assignments with configured hostel and phase.
- Staff home requested the wrong path through the immersion API helper; corrected it to the actual staff dashboard API while retaining its cache key.
- Added staff query invalidation and bounded fallback refresh paths.
- An earlier test clock fell after configured Phase 2 booking close; moved the isolated browser/server business clock inside the existing booking window. Accommodation schedule and rules were unchanged.
- Corrected Playwright assertions for status, metric card value, staff name-plus-roll display, and intro-splash dismissal.

## Files changed in this milestone

- `apps/api/src/modules/immersion/router.ts`
- `apps/web/src/services/realtime.tsx`
- `apps/web/src/features/immersion/common.tsx`
- `apps/web/src/features/immersion/gate-operations.tsx`
- `tests/a11y/realtime-booking.spec.ts`
- `scripts/qa-run.mjs`
- Required reports under `docs/`.

## Checks executed

| Command / test | Result |
|---|---|
| `npm run qa:run -- --suite realtime-browser --students 8` (run `79e26dedfbca`) | PASS; browser test 1/1; isolated cleanup verified |
| `npm run qa:run -- --suite realtime --students 8` (run `f8461a19db3f`) | PASS; realtime outbox suite 1/1; isolated cleanup verified |
| `npm run test` | PASS; 17 files, 74 tests |
| `npm run lint` | PASS |
| `npm run typecheck` | PASS |
| `npm run build` | PASS; root API and web builds; Vite still reports a JavaScript chunk above 500 kB |

The successful browser runner also built and served a production web preview. Earlier disposable browser attempts had setup/assertion failures; their censuses and cleanup results are retained in `.qa-runs/` and summarized in the browser report.

## Outstanding evidence / RTA-01

Not run: 30-sample latency distribution; duplicate/out-of-order event injection; reconnect/missed-event recovery; API/outbox worker interruption and recovery; hold release/expiry/cancellation updates; room-change and atomic room-swap propagation; full admin filters/search/sorting/pagination matrix; broad socket authorization matrix; multiple API instances. One successful single-instance flow is insufficient for closure.

See `REALTIME_BROWSER_TEST_REPORT.md`, `REALTIME_PROPAGATION_LATENCY.md`, `REALTIME_RECONNECTION_TESTS.md`, `REALTIME_EVENT_FAILURE_RECOVERY.md`, and `RELEASE_BLOCKERS.md`. No unrelated release blocker is closed by this milestone.
