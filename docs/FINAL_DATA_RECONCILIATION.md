# Final Data Reconciliation — Milestone 12B

## Snapshot

The guarded read-only `npm run qa:report` after tests verified `campussync_qa` and reported: 1,008 student profiles, 2 admins, 5 staff, 14 hostels, 2,167 rooms, 6,753 beds, 58 booking rows, 1 hold, 27 invitations, 0 waitlist entries, 27 passes, 0 admissions, 0 key custody rows, and 11 phases.

These totals include test-generated synthetic records and cannot be compared with an intended clean seed. They are not an audited reconciliation of every claim, reservation, pass, occupancy, key or readiness state.

## Integrity evidence

The report listed PostgreSQL constraints including `PhaseBedAllocation_no_overlapping_active_bed_allocations`, `StudentBooking_no_overlapping_active_bed_claims`, `StudentBooking_no_overlapping_student_claims`, room/bed capacity checks, and date checks. The guarded integration suites exercised subsets and passed. This report did not query each database row to prove no orphaned claim, invalid active pass, duplicate admission, custody conflict, category mismatch, or false readiness state exists.

## Limitation and action

QA aggregate counts changed during the tests, indicating persistent fixture/test contamination. Do not delete records or reset the primary database to make totals neat. Use a reviewed, isolated per-run database/cleanup strategy and execute the missing full reconciliation queries before considering the simulation complete. Reconciliation status: **PARTIAL; full lifecycle integrity NOT VERIFIED**.

## Milestone 12C.4 isolated run reconciliation (2026-12-10)

The initial `operations` run `b2f1d069d705` captured baseline and post-suite counts in its disposable DB: 8 synthetic students, 3 hostels, 600 rooms, 1,500 beds, zero bookings, zero outbox events. It ran two readiness route tests and produced no booking or admission/custody artifacts; the baseline counts matched after the suite. The runner verified cleanup of only that run's database container and volume.

The existing `immersion` suite run `cc3ffb80ac59` began with 8 students, 3 hostels, 600 rooms, 1,500 beds, zero bookings, and zero outbox events. After 13 passing tests it recorded 9 students, 3 hostels, 605 rooms, 1,536 beds, 6 booking rows, and 12 outbox events. These committed artifacts were captured before the disposable database was removed; the runner verified owned cleanup. No row-level full operational invariant census was produced. Main and persistent manual QA databases were not targeted. Overall lifecycle reconciliation remains **PARTIAL**.

Final operational run `dd0401325244` started from 8 students, 3 hostels, 600 rooms, 1,500 beds, zero bookings and zero outbox events. The 3/3 API integration tests created one confirmed synthetic booking, one physical admission, one checkout, one key custody/return event, one Digital Pass, and two outbox events. Full pre-cleanup census also recorded one admission and one checkout, then the runner verified cleanup of only this run-owned database/volume. Failed attempts `7eee148d56ca`, `3c2512f355bd`, and `f607cf2ff14d` preserved their post-test census and also verified owned cleanup. No aggregate census of every physical invariant or shared-key state was performed. Persistent QA and main databases were not targeted.
