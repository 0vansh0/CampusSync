# Milestone 11H.1 Audit

## Summary

Implemented backend category enforcement across the booking and operational paths found in source, constrained category configuration/import, added an administrator discrepancy report, and added a database-view migration for legacy allocation forecasting. No live records were changed. The live database was unreachable, so actual hostel classifications, data discrepancies, PostgreSQL enforcement behaviour, and end-to-end browser scenarios remain unverified. This milestone is not fully verified for institutional use.

## Modified files

- `apps/api/src/modules/immersion/accommodation-eligibility.ts` — shared normalization, student category validation, hostel/bed authorization, and row-level shared lock.
- `apps/api/src/modules/immersion/phase-inventory.ts`, `release.ts`, `booking.ts`, `waitlist.ts` — canonical release, availability, phase/legacy holds, confirmation, offers, and category-aware capacity calculation.
- `apps/api/src/modules/immersion/roommates.ts`, `roommate-social.ts`, `groups.ts`, `accommodation-requests.ts` — invitation, roommate discovery, legacy group inventory, room-change, and swap safeguards.
- `apps/api/src/modules/immersion/arrival.ts` — pass issue/verification, arrival, and check-in category validation.
- `apps/api/src/modules/immersion/academic.ts`, `student-import.ts`, `router.ts` — category validation, protected admin correction, audit log, and discrepancy endpoint.
- `apps/api/src/modules/inventory/validation.ts`, `core.ts` — explicit hostel category choices and guarded/audited changes.
- `apps/api/prisma/migrations/20261207120000_hostel_category_eligibility/migration.sql` — legacy operational-view classification conflict.
- `apps/web/src/features/hostels/manage.tsx`, `apps/web/src/features/immersion/academic.tsx`, `apps/web/src/features/immersion/portals.tsx`, `apps/web/src/i18n/resources.ts` — explicit category administration and English/Hindi student messages.
- `tests/accommodation-eligibility.test.ts`, `package.json` — category regression tests included in the test script.
- `docs/HOSTEL_ELIGIBILITY_POLICY.md`, `docs/HOSTEL_CATEGORY_AUDIT.md`, `docs/MILESTONE_11H_1_AUDIT.md` — policy, evidence and status report.

## Requirement status matrix

| Requirement | Status | Evidence / limitation |
|---|---|---|
| 1. Audit existing implementation | IMPLEMENTED BUT NOT VERIFIED | Source/schema review completed; live records unavailable. |
| 2. Explicit hostel classification | IMPLEMENTED BUT NOT VERIFIED | API validates MEN/WOMEN; synthetic fixtures are not real institutional evidence. |
| 3. Authoritative student category | IMPLEMENTED BUT NOT VERIFIED | Import and admin correction validated; actual CSV/XLSX/API integration not run. |
| 4. Shared backend eligibility | PARTIALLY IMPLEMENTED | Shared category validator plus existing phase/inventory services; no single service encapsulates every policy dimension. |
| 5. Student hostel discovery | IMPLEMENTED BUT NOT VERIFIED | SQL filters by both allocation and hostel audience; browser/API data not exercised. |
| 6. Direct API manipulation protection | IMPLEMENTED BUT NOT VERIFIED | Server-side category checks at resource IDs; negative integration tests unavailable. |
| 7. Holds and confirmation | IMPLEMENTED BUT NOT VERIFIED | Phase and legacy creation/confirmation revalidate; PostgreSQL transaction behavior not run. |
| 8. Category-specific shortage handling | PARTIALLY IMPLEMENTED | Existing waitlist and compatible category pools remain; no new shortage notification/assistance workflow. |
| 9. Roommate compatibility | IMPLEMENTED BUT NOT VERIFIED | Category is a hard filter; existing institute/phase/verification/consent/block checks retained. |
| 10. Room invitations | IMPLEMENTED BUT NOT VERIFIED | Create/lookup/accept and room inventory checked; individual bookings remain separate. |
| 11. Waitlist | IMPLEMENTED BUT NOT VERIFIED | Category and hostel destination revalidated before offer hold. |
| 12. Room changes/swaps | IMPLEMENTED BUT NOT VERIFIED | Source/destinations revalidated; no live execution scenario run. |
| 13. Admin category management | IMPLEMENTED BUT NOT VERIFIED | Explicit selector, active-dependency guard, audit event; no DB test run. |
| 14. Assisted/emergency booking | PARTIALLY IMPLEMENTED | No distinct assisted or emergency allocation service found; emergency reserve inventory is category-tagged by release checks. |
| 15. Gate verification | IMPLEMENTED BUT NOT VERIFIED | Mismatches return assistance-required and do not proceed to admission; staff workflow not exercised. |
| 16. Capacity forecasting | IMPLEMENTED BUT NOT VERIFIED | Category-aware release calculations and migration; no actual data/query result. |
| 17. Existing database audit | IMPLEMENTED BUT NOT VERIFIED | Identifier-only read-only report endpoint exists; unable to execute. |
| 18. Localization/accessibility | PARTIALLY IMPLEMENTED | English/Hindi category messages and semantic error text added; screen-reader/browser verification not performed. |
| 19. Automated tests | PARTIALLY IMPLEMENTED | 3 new isolated regression tests; requested PostgreSQL integration matrix not run. |
| 20. End-to-end verification | NOT IMPLEMENTED | No database, test accounts, browser workflow, or screenshots were available. |
| 21. Scope restrictions | IMPLEMENTED AND VERIFIED | No reset, deletion, reclassification, reservation cancellation, or design overhaul performed. |
| 22. Final implementation report | IMPLEMENTED AND VERIFIED | This report and two supporting documents created with explicit limitations. |

## Verification performed

- `npm test`: **PASS**, 55 tests across 11 files (52 existing plus 3 new category tests).
- `npx vitest run tests/accommodation-eligibility.test.ts`: **PASS**, 3 new tests covering normalization, direct hostel mismatch rejection, and canonical preview mismatch/unclassified rejection.
- `npx tsc --noEmit` in `apps/api`: **PASS**.
- `npx tsc --noEmit -p tsconfig.seed.json` in `apps/api`: **PASS**.
- `npx tsc --noEmit` in `apps/web`: **PASS**.
- Targeted ESLint for modified source and test files: **PASS**.
- Root `npm run lint`: **FAIL**, due to five unused-symbol errors in unrelated existing files: `hostels/bulk.tsx` (`XIcon`), `hostels/overview.tsx` (`Field`), `immersion/admin-routes.tsx` (`CheckoutDesk`), and `immersion/arrival-admin.tsx` (`max`, `index`). No errors were reported in the modified files by targeted ESLint.
- `npm run build` in `apps/api`: **PASS**.
- `npm run build` in `apps/web`: **PASS**; Vite warns that the existing main JavaScript chunk is larger than 500 kB after minification.
- Root `npm run typecheck`: Prisma client generation failed with Windows `EPERM` while renaming the query engine DLL (a running Node process held the file). Direct API, seed, and web TypeScript checks passed using the generated client already present.
- PostgreSQL integration/API/browser tests: **NOT RUN**. Database was unavailable, and no synthetic isolated DB was verified.
- Database audit endpoint, migration application, category counts, booking scenarios, staff verification, and screenshots: **NOT VERIFIED**.
- Git status/history inspection: **NOT AVAILABLE**; this workspace directory is not a Git repository (`git status` returned “not a git repository”).

## Remaining release blockers and limitations

1. Verify the actual target database is an authorized local/synthetic environment and restore connectivity.
2. Back up the database, execute the read-only category audit endpoint, and review every discrepancy. Do not reclassify hostels from their names.
3. Obtain explicit institutional approval for real hostel classifications and student category source-of-truth.
4. Apply the new migration only after backup and migration review; then run real PostgreSQL concurrency/integration tests for holds, confirmations, waitlist offers, swaps and category-change races.
5. Run separate synthetic female/male phase journeys and direct-ID manipulation tests in API and browser, then capture real screenshots if evidence is required.
6. Add a dedicated authorized assisted/emergency workflow only if the existing system requires one; any such path must call the same category validator.

The code changes are implemented and statically verified, but the complete 11H.1 definition of done is not verified. No claim is made that all institutional accommodation classifications or security properties have been independently validated.

## Asima Girls Hostel integration addendum (2026-12-07)

### Verified source

The official [IIT Patna campus-tour page](https://www.iitp.ac.in/visit/campus-tour) lists “Asima Girls Hostel” and says Asima Hostel provides accommodation for girls. The public name and `WOMEN` category are therefore verified from that source. The page does not establish room/floor/bed inventory, capacity, or phase release values.

### Repository and database result

- The only Asima-like source fixture is `demo-girls`, named “Demonstration Girls’ Hostel”, with `audience: Women`. This is deliberately synthetic. `seed.ts` generates fictional floors, rooms, and beds for it, and `seed-immersions.ts` releases synthetic inventory; changing that fixture to Asima would misrepresent generated inventory as real institutional data. It remains unchanged.
- There is no hardcoded generic female-hostel label in student/admin/staff operational source requiring a UI rename. Those screens consume configured hostel names. Once the verified existing institutional record is renamed, its current identifier and relationships will continue to flow through those views.
- A read-only check found a loopback database endpoint, but its database name could not be positively classified as development/synthetic. Per the environment safety rule, no connection, mutation, migration, rename, category update, inventory release, or record creation was performed.
- Consequently no actual Asima database record was configured, no duplicate was created, and Phase 1/Phase 2 releases, floor/room/bed configuration, Gate-Staff, maintenance, turnover, or occupancy records were not verified against an Asima record.
- The existing backend category validator still rejects unclassified and incompatible destinations across the code paths listed in the main audit. These source-level checks do not establish the requested real booking journeys.
- Assisted booking remains absent as a distinct service. The capacity documentation (`docs/CAPACITY_FORECASTING.md`) confirms that the current overview is descriptive and is not a dedicated category-aware projected demand forecast; do not describe category forecasting as complete.

### Asima-specific status

| Requirement | Status | Evidence / limitation |
|---|---|---|
| Verify Asima name and women-only category | IMPLEMENTED AND VERIFIED | Official IIT Patna campus-tour page explicitly names Asima Girls Hostel and describes accommodation for girls. |
| Rename existing institutional placeholder while preserving identifiers | BLOCKED | Target database not positively identified as synthetic; no database connection/write performed. |
| Configure `Hostel.audience = WOMEN` on actual Asima record | BLOCKED | Actual record and dependencies could not be inspected. |
| Prevent duplicate Asima record | IMPLEMENTED BUT NOT VERIFIED | No record created; duplicate check against actual DB could not be run. |
| Use actual Asima name throughout portal views | IMPLEMENTED BUT NOT VERIFIED | Views use configured hostel names; actual configured record remains unverified/unmodified. |
| Phase 1 and Phase 2 inventory integration | BLOCKED | No verified Asima rooms/beds or release configuration was available. No inventory was released. |
| Configure actual floors, rooms, beds, capacities | BLOCKED | Official source does not provide these details; no values were invented. |
| Booking, roommate, waitlist, change/swap and Gate-Staff E2E | IMPLEMENTED BUT NOT VERIFIED | Backend category checks exist; isolated authenticated browser/API journeys and screenshots were unavailable. |
| Admin-assisted booking | NOT IMPLEMENTED | No distinct assisted-booking service was found in the inspected API. |
| Category-specific capacity forecasting | PARTIALLY IMPLEMENTED | Existing counts are category-aware in places; a dedicated projected category forecast is documented as absent. |
| Maintenance and turnover association | IMPLEMENTED BUT NOT VERIFIED | Existing records are hostel-linked and name-driven; no Asima data was present/verified to exercise these workflows. |

### Verification run for this addendum

- `npm test`: **PASS**, 55 tests across 11 files.
- `npm run build` in `apps/api`: **PASS**.
- `npm run build` in `apps/web`: **PASS**; Vite reports the existing 723.14 kB main JS chunk (225.41 kB gzip) exceeds its 500 kB warning threshold.
- PostgreSQL/API/browser Phase 1 and Phase 2 booking tests: **NOT RUN**. The database target was not positively identified as a synthetic environment, and no authorized isolated browser session/data was available.
- Male direct API denial, database duplicate detection, Asima inventory counts, forecasts, and screenshots: **NOT VERIFIED**.

The Asima integration is **blocked for database configuration and end-to-end verification**. The verified public identity is documented, but the synthetic fixture is intentionally not repurposed as actual hostel data.
