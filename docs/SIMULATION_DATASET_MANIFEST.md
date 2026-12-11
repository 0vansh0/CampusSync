# Simulation Dataset Manifest — Milestone 12B

## Target and snapshot

Read-only `npm run qa:report`, after the current integration and Playwright runs, verified `campussync_qa` / `campussync_qa` on PostgreSQL 16 with 29 migrations. Counts below are QA-only synthetic/test data, not genuine IIT Patna data.

| Record class | Post-run count |
|---|---:|
| Student profiles | 1,008 |
| Administrators | 2 |
| Staff profiles | 5 |
| Hostels | 14 total: 6 Unspecified, 1 Women, 2 Men, 5 MEN |
| Rooms | 2,167 |
| Beds | 6,753 |
| Booking records | 58 |
| Holds | 1 |
| Room invitations | 27 |
| Waitlist entries | 0 |
| Digital passes | 27 |
| Physical admissions | 0 |
| Key custody records | 0 |
| Demo phases | 11 |

These are post-test totals, including historical/test records and duplicate synthetic infrastructure variants. They do not constitute the requested clean, deterministic ~1,000-student simulation fixture.

## Observed drift during the run

The read-only census immediately before this run's guarded tests was: 1,007 students, 12 hostels, 1,858 rooms, 5,732 beds, 51 bookings, 1 hold, 24 invitations, 24 passes, zero admissions/custody, 10 phases. The final census was 1,008 students, 14 hostels, 2,167 rooms, 6,753 beds, 58 bookings, 1 hold, 27 invitations, 27 passes, zero admissions/custody, 11 phases. Counts changed because integration suites persist test-created records. No cleanup was performed; no records were deleted to make counts appear clean.

This contamination makes lifecycle totals and baseline-to-final reconciliation unreliable until fixtures are isolated per run or a reviewed QA-only cleanup/clone process is established.

## Accounts and role coverage

The seed has 2 admin and 5 staff accounts, but the account matrix documents that staff are not dedicated gate/reception/housekeeping/maintenance/supervisor identities, and administrator restriction levels are not separately represented. The current run did not test a full gender × phase × verification fixture matrix through browser workflows. All addresses and identities are synthetic; secrets remain in ignored `.env.qa` and are not repeated here.
