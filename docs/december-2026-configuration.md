# December 2026 immersion configuration and verification

CampusSync's December 2026 cycle is an unofficial demonstration. All users, academic records, hostel inventory, reservations and operational records are synthetic. Nothing here represents approved IIT Patna policy or capacity.

## Primary event and phases

The primary event is `December 2026 Campus Immersion`. Its parent uses a multi-phase demonstration programme and has no semester association, so the event is not presented as a BS-MS Semester 3 event. The two published child phases hold the academic eligibility rules and accommodation schedules.

| Phase | Accommodation interval (Asia/Kolkata) | Eligibility rules |
| --- | --- | --- |
| Phase 1 | 10 Dec 2026, 2:00 PM – 19 Dec 2026, 10:00 AM | BS-MS, BS and BSc semesters 1, 2 and 4 (any specialization); BSc · CSDA semester 5; BBA and BBA-MBA semester 1 |
| Phase 2 | 20 Dec 2026, 2:00 PM – 29 Dec 2026, 10:00 AM | BS-MS, BS and BSc semesters 3 and 6 (any specialization); BS semesters 7 (any specialization); BBA and BBA-MBA semesters 3 and 5 |

Accommodation intervals use the half-open convention `[start, end)`. The 28-hour turnover interval is 19 Dec, 10:00 AM – 20 Dec, 2:00 PM IST. Booking windows are synthetic: they open 1 Dec 2026, 12:00 AM IST and close at each phase's accommodation start. Registration closes 5 Dec 2026, 11:59 PM IST. These window values do not change the accommodation dates.

## Released inventory and the zero-bed defect

Each phase currently has **1,331 active bed allocations**, released through `releasePhaseInventory()` in the seed transaction. Both phases reuse the same physical beds because their accommodation intervals do not overlap:

| Hostel | Active beds released to each phase |
| --- | ---: |
| CV Raman Hostel | 493 |
| Demonstration Girls' Hostel | 494 |
| Kalam Hostel | 344 |
| **Total per phase** | **1,331** |

There are 2,662 phase allocation rows across the two stays, representing 1,331 distinct physical beds. These are all synthetic `GENERAL` pool allocations. The phase release preview still applies operational status, maintenance, protected occupancy, administrative reservation, booking and overlapping release checks.

The admin immersion query counted only legacy `ImmersionBedAllocation` rows on the parent event. The December beds are stored as child-phase `PhaseBedAllocation` rows, so the legacy-only aggregate returned zero even though releases existed. The admin event response now aggregates phase allocations and phase-specific availability and reports the child phase summaries under the expandable parent row. Historical and synthetic testing events are filtered separately rather than removed.

## Development testing

Apply the additive migration and seed with:

```sh
npm run db:migrate
npm run db:seed:immersions
```

Rerunning the seed is repeatable and does not delete reservation history. The seed reports active database allocation counts after release. The local development API exposes an admin-only virtual business clock:

| Method | Endpoint | Purpose |
| --- | --- | --- |
| GET | `/api/immersion/admin/demo-clock` | Read whether the development clock is enabled and its current instant |
| PUT | `/api/immersion/admin/demo-clock` | Set `{ "now": "2026-12-19T09:00:00+05:30" }` to test a time-gated workflow, or `{ "now": null }` to return to wall time |

Only immersion workflow time uses this override. Authentication sessions and token expiry continue to use wall-clock time. The route is unavailable outside `NODE_ENV=development` and its changes are audited.

The admin event list supports `category=PRIMARY`, `category=HISTORICAL`, `category=TESTING`, or `category=ALL`. The default is `PRIMARY`.

## Verified local demo accounts

All seeded demo accounts use the local `.env` value of `DEMO_PASSWORD`. Set a unique local-only value; no default credential is published in the repository. Demo accounts are rejected in production.

| Role | Sign-in | Synthetic academic/operational context |
| --- | --- | --- |
| Student · Phase 2 | `student0001@campussync.example` | BS-MS · AICS · Semester 3 |
| Student · Phase 2 | `student0002@campussync.example` | Same-phase synthetic roommate profile |
| Student · Phase 1 | `student0003@campussync.example` | BSc · CSDA · Semester 5 |
| Student · Phase 1 test profile | `student0004@campussync.example` | BSc · CSDA · Semester 5 · Women category / demonstration girls' hostel |
| Administrator | `admin01@campussync.example` | Immersion and phase administration |
| Check-in staff | `staff01@campussync.example` | Assigned CV Raman demonstration counter |
| Check-in staff | `staff02@campussync.example` | Assigned Kalam demonstration counter |
| Check-in staff | `staff03@campussync.example` | Assigned girls' hostel demonstration counter |

The currently seeded rules evaluate two of the 1,000 synthetic student profiles as Phase 1 eligible and two as Phase 2 eligible. The rest remain recorded with their evaluated ineligible states. Academic rule coverage should not be mistaken for real programme or student data.

## Local verification performed

The running development API and database were exercised through authenticated routes. Verified outcomes:

- Phase 1 and Phase 2 accounts can read their eligible phase; a Phase 1 student receives `404` when requesting Phase 2.
- The alternate Phase 1 test account booked a bed in the demonstration girls' hostel, received a pass, and cancelled the reservation, leaving that account available for a fresh booking test.
- Attendance registration succeeded for the Phase 1 and Phase 2 demo accounts.
- The virtual clock made Phase 2 booking unavailable before the opening time and available after the opening time.
- Individual Phase 2 hold and confirmation succeeded; cancellation retained the booking record and changed its state to `CANCELLED`.
- A ready same-phase roommate pair confirmed two beds atomically; cancelling both retained both booking records. The deterministic seed restored the synthetic group to `READY` for future manual testing.
- A Phase 2 waitlist entry was created and removed successfully.
- A Phase 1 digital pass and arrival-slot reservation were present; assigned staff completed check-in and, with the virtual clock at the departure window, checkout. The admission and checkout record remain in the database as synthetic test history.
- Admin event filters returned one primary event, two historical events, and two synthetic testing events.
- `npm test`: 29 tests passed. API and web typechecks and production builds passed. Vite reported the existing large-chunk advisory for one JavaScript bundle.
- A headless Chrome browser session signed in through the `/login` form, reached `/admin`, opened `/admin/immersions`, and expanded the flagship phase details.

Local review screenshots are stored under `docs/verification/` in this checkout, but are intentionally excluded from Git and source archives as test artifacts. The historical report recorded individual and group reservation API scenarios against local services; that evidence is not current release certification. The source still contains historical group models/routes, whose status must be reconciled with the current individual-booking policy before any public demonstration. These checks do not constitute production load testing or institutional acceptance.

## Known limitations

- The seeded rules are represented by synthetic programme codes and need institute-approved academic mappings before any real use.
- The phase inventory dashboard describes synthetic released inventory. It does not promise real institutional availability.
- The development clock is process-local; restart returns it to wall time. It is not a production scheduler.
- The dedicated `npm run test:immersion` transactional suite was not run against the configured development database: its safety guard requires a database URL ending in `_qa` or `_test`. The scenario checks above used the existing local development services without resetting records.
- No production load or concurrent-buyer stress test was run against the local development database.
