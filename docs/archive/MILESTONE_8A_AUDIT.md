# CampusSync 2.0 — Milestone 8A audit

**Audit date:** 5 December 2026 (Asia/Kolkata)  
**Scope:** Repository source and documentation available in this workspace, current development API/database, web/API builds, and automated tests. This is a bounded code and environment review, not a claim of an exhaustive security audit.

## Executive summary

The confirmed review findings were addressed where safe in this milestone: the published demo password was removed from frontend and documentation, login demo-account selection is compiled only into the Vite development server, API authentication rejects demo identities in production, the demo clock endpoints are not mounted outside development, fake login readiness/countdown values were removed, the public landing schedule now reads published event/phase data from an API, and the admin immersion spotlight no longer depends on the December seed ID. The previously withheld campus/hostel photographs have since been restored from the local asset review archive at the user's request. Their source document still says reuse permission is unconfirmed; the institutional mark remains withheld.

The audit remains **partially implemented**. The workspace has no `.git` directory, so tracked status and Git history could not be checked. The root typecheck script hit a Windows Prisma engine file lock; standalone API TypeScript checking and both production workspace builds passed. Lint still reports 10 existing errors in unrelated files. Auth integration checks passed for all three roles and production demo rejection, but that suite also found a database fixture mismatch: 1,300 demo student records are present while its configured expectation is 1,000. No records were deleted or reset. Browser end-to-end tests, new-event switching/creation, and broad phase-specific booking regression tests were not run.

## Findings matrix

| Issue | Severity | Affected files / areas | Root cause | Correction | Verification |
| --- | --- | --- | --- | --- | --- |
| Published demo password in deliverable code/docs | High | `apps/web/src/features/auth/public.tsx`, `README.md`, `docs/december-2026-configuration.md`, `docs/inventory.md`, `docs/demo-workflow.md` | A shared demo password had been embedded in role-preview code and published documentation. | Removed the password literal and frontend password autofill; docs now point to a local-only environment variable. | Production bundle string scan found no password literal or demo role email; auth integration test passed all three role logins and production rejection. The local database password itself was not rotated. |
| Development identities and virtual time exposure | High | `apps/web/vite.config.ts`, `apps/web/src/features/auth/public.tsx`, `apps/api/src/app.ts`, `apps/api/src/modules/auth.ts`, `apps/api/src/modules/immersion/router.ts`, seed scripts | Demo UX and virtual clock controls needed to be restricted by environment, with server-side enforcement. | Vite injects the demo UI flag only for the non-preview `serve` command; backend auth rejects demo users when `NODE_ENV=production`; seed scripts require development plus explicit opt-in; clock routes are mounted using the app's validated environment configuration, not ambient process state. | Production bundle scan removed demo account identifiers. Integration verified student/admin/staff development-config logins, production rejection, clock endpoint available for development config and 404 for test config. |
| Seeded immersion ID in reusable admin navigation/overview | Medium | `apps/web/src/components/navigation/TopMenuHeader.tsx`, `apps/web/src/features/immersion/immersions-overview.tsx`, `apps/api/prisma/seed-immersions.ts` | Admin shortcuts queried and linked to one development fixture ID. | Admin overview selects a multi-phase event from authorized event data and builds its links from the returned ID; the shared nav now links to the event list. Seed ID remains only in synthetic seed data. | Source search shows the seeded ID only in `seed-immersions.ts`; production web bundle contains no such ID. New-event creation/switching was not exercised. |
| Public schedule dates and cohort rules hardcoded | Medium | `apps/api/src/app.ts`, `apps/web/src/features/auth/landing.tsx`, `docs/public-schedule-api.md` | Landing schedule presentation relied on the December fixture instead of published event data. | Added `GET /api/public/schedule` with a narrow published event/phase projection and sanitized eligibility rules; landing phase matching, dates, turnover and calendar links derive from the response and event timezone. Countdown is nonnegative and handles progress/end/unavailable states. | Live development endpoint returned the published December event, two phases, `Asia/Kolkata`, and six rules per phase. UTC timestamps correspond to 10 Dec 2026 2 PM–19 Dec 10 AM and 20 Dec 2 PM–29 Dec 10 AM IST. Other lifecycle variants/new events were not integration-tested. |
| Fake login progress/countdown | Medium | `apps/web/src/features/auth/public.tsx` | Login cycle card showed static readiness and a fixed remaining-days value. | Removed the fabricated readiness gauge and fixed countdown rather than replacing them with invented values. | Source and production bundle scans found neither legacy value. |
| Unverified institutional images / implied facilities | Medium | `apps/web/public/images/landing/*`; `apps/web/src/features/auth/landing.tsx`; `apps/web/src/features/auth/public.tsx`; `docs/asset-permission-register.md` | `SOURCES.md` states reuse permission was not confirmed. | Restored the original photos from the local review archive at the user's request; updated landing/login references and removed synthetic SVG placeholders. | Production build passed; browser smoke displayed the restored reflection and hostel exterior photos and the source contains no synthetic `/images/demo` references. Login path redirected because the browser already had an authenticated session; permission remains unconfirmed. |
| Git tracking/history and release archives | Medium | `.gitignore`, repository root and packaging scripts | Workspace has no `.git` directory; no release ZIP script was found in the inspected source. | Ignore rules now exclude real `.env*` files (keeping `.env.example`), dependencies, build output, caches, logs, dumps, ZIPs, and test artifacts. | `.gitignore` inspected; no `.git` directory was present, so tracked status/history cannot be asserted. No packaging script was identified. |
| Seeded demo data count differs from test default | Medium | Local database; `tests/auth.integration.test.ts` | Current data contains 1,300 demo students, while the test defaults to expecting 1,000 unless `DEMO_STUDENTS` is set. | No data was changed; preserve current records and reconcile fixture expectation/configuration in a follow-up. | Integration output: role login/session/permission checks and production rejection passed; inventory assertion failed only on 1,300 vs 1,000. |

## Requirement status

Statuses use the requested vocabulary. “Verified” means evidence was obtained in this workspace; it does not imply the whole application or production environment was exhaustively assessed.

| Requirement | Status | Notes / evidence |
| --- | --- | --- |
| 1. Verify external review findings | PARTIALLY IMPLEMENTED | Findings matrix above reflects source/runtime evidence inspected. Repository history and a full static security scan were unavailable. |
| 2. Secrets and environment security | PARTIALLY IMPLEMENTED | `.env.example` is placeholder-only and `.gitignore` excludes real environment files. Local `.env` was preserved. Git tracking/history and actual deployment secrets could not be inspected. |
| 3. Development account isolation | IMPLEMENTED BUT NOT VERIFIED | Frontend selection is dev-server-only; API authentication blocks demo identities in production; seeds and clock are guarded. Build scan and auth production-denial test passed; actual production deployment and route matrix were not exercised. |
| 4. Remove hardcoded immersion identifiers | PARTIALLY IMPLEMENTED | Shared navigation and admin overview no longer refer to the seeded ID. The seed fixture retains it intentionally. A full create/switch event journey was not tested. |
| 5. Dynamic landing schedule | IMPLEMENTED BUT NOT VERIFIED | Public endpoint, API documentation, dynamic matching, dates and countdown behavior implemented. Development data was checked live; additional event lifecycle and privacy regression cases remain. |
| 6. Remove fake statistics/decorative metrics | PARTIALLY IMPLEMENTED | Confirmed fake login values removed. All dashboard metrics/progress indicators across the entire app were not individually audited for authoritative source/calculation. |
| 7. Correct phase-specific student data | PARTIALLY IMPLEMENTED | Landing phase data is API-derived, and existing booking/auth services remain in place. All student booking, pass, invite, arrival, checkout, notification and history surfaces were not revalidated in this milestone. |
| 8. API/database integrity audit | PARTIALLY IMPLEMENTED | Reviewed auth, seed isolation, phase/public query and key booking services at source level; existing auth integration tests passed. No new concurrency, resource-authorization, roommate, occupancy, reallocation, or historical-record DB suites were run. |
| 9. Institutional branding and asset audit | PARTIALLY IMPLEMENTED | Photo assets were restored to the public image path at the user's request, but the source records reuse permission as unconfirmed. Institutional logo remains withheld. Synthetic placeholder SVGs were removed; asset register updated. |
| 10. Repository/archive cleanup | PARTIALLY IMPLEMENTED | Ignore rules hardened; public `dist` excludes source archives. No `.git` metadata was available and no release packaging script was identified, so archive contents/tracked secrets remain unverified. |
| 11. Mandatory verification | PARTIALLY IMPLEMENTED | Unit tests, API auth integration, API/web builds, standalone API typecheck, bundle scan and live schedule request performed. Lint failed on 10 existing unrelated issues; root typecheck blocked by a Prisma Windows file lock; browser/new-event/booking concurrency coverage remains. |
| 12. Scope restrictions | IMPLEMENTED AND VERIFIED | No database reset or visual redesign was performed. Existing `.env` and valid application records were preserved; changes stay within security, configuration, public schedule and asset disclosure scope. |
| 13. Completion report | IMPLEMENTED AND VERIFIED | This report and supporting API/asset documents were added. |

## Environment, credentials and isolation

- `.env.example` contains placeholders only. `.env` is ignored and was not deleted or printed.
- The current source no longer publishes the known demo password. Treat that prior value as compromised and do not reuse it.
- Rotate the local `DEMO_PASSWORD` to a unique random value and update the password hashes of existing demo accounts through a controlled development-only rotation process. The current seed inserts missing demo users but does not update passwords for already existing users, so changing `.env` alone does **not** rotate existing accounts. No reset or password mutation was performed in this milestone.
- Rotate `ACCESS_TOKEN_SECRET` in each deployment secret store with a newly generated value of at least 32 characters, then restart the API. This invalidates existing access JWTs. Review/revoke refresh sessions separately under the deployment’s approved session-rotation procedure; no external credentials or sessions were revoked here.
- No separate refresh-token signing secret is configured: refresh tokens are random opaque values stored as digests in the database.
- No credential values are included in this report. Since Git history was unavailable, any prior committed secret must be treated as potentially exposed; removing a value from the current checkout does not erase past commits.

## Dynamic immersion and phase context

- The public schedule endpoint returns only published/released managed events and non-draft/non-archived phases, with a reduced eligibility-rule projection. Synthetic testing scenarios are excluded by the existing event naming convention.
- `/` selects from endpoint data, matches rules against selected academic programme/specialization/semester, formats in the event timezone, calculates turnover from adjacent phases, and derives calendar links from the selected phase.
- Admin event navigation now opens the event list; the admin immersion overview chooses a returned multi-phase event and constructs links using its database ID.
- December 2026 remains in the synthetic seed configuration, not as a shared frontend route dependency. Student and staff phase/assignment authorization continues to be enforced by the backend; those full workflows were not regression-tested here.
- Endpoint contract: [public-schedule-api.md](../public-schedule-api.md).

## Asset permission register

See [asset-permission-register.md](../asset-permission-register.md). Original image files are present in both `apps/web/public/images/landing/` and `docs/asset-review/withheld-institutional-assets/`. The source document says reuse permission is “not confirmed”; obtain written permission before public redistribution. The IIT Patna mark remains withheld. The favicon uses the self-contained CampusSync `campussync-mark.svg`, not a raster institutional logo.

## Repository cleanup and modified files

- Hardened `.gitignore`; replaced `.env.example` values with placeholders.
- Removed published credential text from `README.md`, `docs/december-2026-configuration.md`, and `docs/inventory.md`; corrected `docs/demo-workflow.md`.
- Restricted demo login UI in `apps/web/src/features/auth/public.tsx`; removed static login readiness/countdown and updated login backgrounds to the restored campus/hostel photos.
- Added the public schedule endpoint in `apps/api/src/app.ts` and dynamic schedule rendering in `apps/web/src/features/auth/landing.tsx`.
- Made development clock-route registration depend on the validated app configuration in `apps/api/src/modules/immersion/router.ts`; added role/clock environment coverage in `tests/auth.integration.test.ts`.
- Replaced the hardcoded admin immersion shortcut in `apps/web/src/components/navigation/TopMenuHeader.tsx` and `apps/web/src/features/immersion/immersions-overview.tsx`.
- Kept virtual clock controls behind development-only API route registration in `apps/api/src/modules/immersion/router.ts` (and the existing business-clock guard).
- Restored six archived landing photographs to `apps/web/public/images/landing/`, replaced synthetic placeholder references in landing/login, removed the three concept SVGs, and updated the asset register. The source history remains unavailable because `.git` is absent.
- Added this report and `docs/public-schedule-api.md`.

No source, migrations, or database records were deleted. No database reset occurred.

## Verification results

| Check | Result |
| --- | --- |
| `npm test` | Passed: 6 files, 29 tests. |
| `npm run test:integration` | 7 of 8 tests passed, including student/admin/staff login under development config, session restore/role enforcement, dev-only clock route, and production demo rejection. Inventory fixture assertion failed: actual 1,300 demo students vs expected 1,000. No database reset or record deletion performed. |
| `npm run build -w @campussync/web` | Passed. Vite reports large JS chunks above 500 kB; optimization remains. |
| `npm run build -w @campussync/api` | Passed. |
| `npx tsc --noEmit -p apps/api/tsconfig.json` | Passed. |
| Root `npm run typecheck` | Not completed: Prisma client generation failed with Windows `EPERM` while renaming its query-engine file, apparently locked by the running local API process. |
| `npm run lint` | Failed on 10 lint errors in pre-existing unrelated files (`dashboard.tsx`, hostels, immersion admin/arrival, support). The modified landing and navigation files had no reported lint errors. |
| Production web bundle scan | Passed: no known demo password, seeded demo account emails, seeded immersion ID, former login readiness value, or static login countdown found in built JS. |
| Public schedule live request | Passed against local API: 1 published December event, 2 published phases, Asia/Kolkata, 6 rules per phase; timestamps correspond to the configured 10–19 Dec and 20–29 Dec IST windows. |
| Git/history inspection | Blocked: current workspace is not a Git worktree (`.git` absent). |
| Browser smoke / end-to-end | Landing page browser smoke passed and displayed the original courtyard reflection and hostel exterior photographs. Attempting `/login` redirected to the existing authenticated admin session, so its blurred background was verified by source references rather than the rendered login page. Authenticated portal booking flows and browser end-to-end were not run. |

## Remaining security and verification concerns

1. Rotate the previously published demo password and API access-token signing key as described above. Existing demo password hashes are not automatically rotated by the current seed behavior.
2. Confirm deployment secret stores and old Git history in the authoritative repository/CI environment. Do not assume `.gitignore` removes already tracked values.
3. Resolve the demo account fixture count disagreement without deleting the extra 300 records; inspect whether those accounts are valid additional fixtures or stale synthetic records.
4. Run production-built route checks for demo clock endpoints and demo login UI, browser smoke tests, event create/switch scenarios, phase-specific student booking and roommate journeys, and PostgreSQL concurrency tests against an isolated QA database.
5. Complete a metric-by-metric dashboard provenance audit and verify all remaining phase dates/statuses against database-backed phase data.
6. Obtain written permission for restored institutional photographs before public redistribution. No actual archive script was found, and the workspace lacked Git metadata and release pipeline context.
7. Fix the reported lint baseline and rerun root typecheck after the local API releases its Prisma engine file lock.

Milestone 8A is not fully verified; this report does not authorize or begin Milestone 8B.
