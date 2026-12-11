# QA Baseline Census

## Census behavior

`scripts/qa-census.ts` uses Prisma's model metadata to count every model, after the same environment and live database identity guard used by tests. It emits JSON counts plus the run/database/role identity, never record contents. The disposable lifecycle writes a fixture baseline, suite before/after census, post-test census, and a result/cleanup record under `.qa-runs/<id>/`.

## Repeatability evidence (2026-12-10)

Command: `npm run qa:run:repeat -- --suite auth --students 8` (exit 0). Fixture version `12c1-v1`.

| Run | Disposable DB / role | Auth result | Baseline → final | Cleanup |
|---|---|---|---|---|
| `88d4b232f193` | `campussync_test_88d4b232f193` | 9/9 passed | All model counts identical; 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings, 0 outbox events | Run volume/containers removed and verified |
| `f6d9d73b48d7` | `campussync_test_f6d9d73b48d7` | 9/9 passed | All model counts identical to run 1 baseline and final; same summary counts | Run volume/containers removed and verified |

The final baseline comparison file `repeatability-2026-12-10T09-14-41-000Z.json` recorded `identicalBaselineCensus: true`. In the first run, the only observed post-suite change was `AuditLog` 20→25 (the suite's expected authentication audit writes); no student, inventory, reservation, hold, invitation, pass or outbox counts changed. The second run's before/after census also matched. Each database was newly migrated and seeded, not reused. An earlier pair also passed before the seed's real-name correction.

## Persistent manual QA preservation

Before and after the disposable runs, `npm run qa:status` and `npm run qa:report` verified database `campussync_qa`, role `campussync_qa`, loopback port 55432 and 29 migrations. Census remained 1,008 students, 2 admins, 5 staff, 14 hostels, 2,167 rooms, 6,753 beds, 58 bookings, 0 holds, 27 invitations, 27 passes, 0 admissions and 0 custody records. This is evidence of count stability, not a claim that every main database row was byte-for-byte snapshotted.

Full JSON evidence is retained locally under the ignored `.qa-runs` directory; no row-level records or secrets are part of this report.
