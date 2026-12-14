# CampusSync Database Reset Report

## Outcome

The local synthetic demonstration database was reset on 2026-12-06 (Asia/Kolkata). The reset removed all 1,300 synthetic student accounts and their dependent activity, plus eight obsolete synthetic immersion events. The December 2026 event, its two published phases, academic configuration, accommodation infrastructure, staff/admin accounts, and audit history were preserved. No new students were added to the main workspace.

This is a clean **synthetic demonstration workspace**, not a production or institutional student database. The existing import workflow accepts synthetic `.example`/`.test` addresses and provisions disabled demo accounts; it is not an approved workflow for importing real institutional records or issuing real student credentials.

## Target and safeguards

| Check | Observed result |
| --- | --- |
| Configured database | `campussync` |
| Connection location | `127.0.0.1:5432` in local Docker Compose |
| Runtime environment | `development` |
| Database engine | PostgreSQL 16.16 |
| Synthetic data guard | All 1,300 student accounts, the only institute, all hostels, and all immersion events were marked demo data before reset |
| Migration status | `prisma migrate status` reported 19 migrations found and the database up to date |
| Destructive method | Explicit allowlisted Prisma deletes, in one transaction; no schema drop, `TRUNCATE CASCADE`, or migration reset |
| Confirmation | Exact database-specific phrase required by the reset command |

The script refuses non-development mode, a non-loopback connection, a database other than `campussync`, a non-demo student/institute/hostel/event, mismatched student/profile counts, or changed/missing retained phase dates. It also requires a dump whose hash matches a successful isolated-restore marker.

## Backup and restoration

- Backup: `E:\CampusSync-private-backups\campussync-pre-reset-20261206-002256\campussync.dump`
- Format: PostgreSQL custom-format full database dump from PostgreSQL 16.16.
- SHA-256: `80DFE9024D61BFC8B96D20C642B3F5956B751729D1DD713AFAE649C7E71C0594`
- ACL: restricted to the current Windows user; stored outside the repository and all public web directories.
- Restore verification: restored to a separate local PostgreSQL database before deletion; all 74 tables and 14,271 rows matched the pre-reset snapshot. The temporary verification database was dropped afterward.
- Pre-reset counts/configuration: `E:\CampusSync-private-backups\campussync-pre-reset-20261206-002256\before-reset.json`
- Post-reset counts: `E:\CampusSync-private-backups\campussync-pre-reset-20261206-002256\after-reset.json`

To restore the backup **to a separate database** in the local Compose container (keep the existing `campussync` database untouched):

```powershell
$containerId = (docker compose ps -q db).Trim()
docker compose exec -T db createdb -U campussync campussync_restore
docker cp E:\CampusSync-private-backups\campussync-pre-reset-20261206-002256\campussync.dump ($containerId + ':/tmp/campussync.dump')
docker compose exec -T db pg_restore -U campussync --exit-on-error --no-owner --dbname=campussync_restore /tmp/campussync.dump
docker compose exec -T db rm -f /tmp/campussync.dump
```

Drop only the disposable restore database when finished with `docker compose exec -T db dropdb -U campussync campussync_restore`. Do not substitute `campussync` for `campussync_restore` unless intentionally restoring over the reset workspace.

## Dependency and deletion plan

The Prisma schema and live PostgreSQL foreign keys were inspected. Student profiles restrict deletion through academic history, event/phase eligibility, phase registration, booking, roommate, pass, arrival, admission, checkout, support, assistance, and key custody relations. The reset deletes dependent leaves before their parents.

| Data group | Action |
| --- | --- |
| Student authentication/profile/academic history/import history | Delete all synthetic student users, profiles, history, import receipts, and student refresh sessions |
| Eligibility, registration and student exceptions | Delete all event and phase eligibility/registration rows; retain the saved event/phase eligibility rules |
| Reservations and historical synthetic group records | Delete holds, confirmed/cancelled/expired bookings, booking history, waitlist entries, group test records, room invitations, and related claims |
| Digital pass and physical operations | Delete passes, arrival reservations/delay reports, admissions, checkout requests/records, and related operational records |
| Notifications/jobs | Clear all 2,021 notification rows and 33 scheduled jobs; no notification outbox table exists in this schema |
| Operational test data | Clear synthetic room readiness, housekeeping/turnover task history, reports, and student support/assistance records |
| Obsolete events | Delete the eight other demo events and their event/phase children, policies, allocations, commands, counters/slots, and schedules |
| Synthetic maintenance fixtures | Delete only two rows identified by the exact seed IDs and `Synthetic example ·` reason marker |
| Security/audit records | Preserve prior audit rows; append the reset audit record. Audit actor references are nullable and may be set null when a deleted student was the actor |
| Physical/configuration records | Preserve hostels, blocks, floors, rooms, beds, staff, counter assignments, retained phase schedules, active release rows, academic structure, policies, turnover plan, and schema/migrations |

There are no attachment tables or persistent student-import upload directory in the inspected schema/source; spreadsheet uploads are parsed from request memory. Student preferences/checklists observed in the client are browser localStorage, not database rows. No Redis cache or IndexedDB offline-pass store is configured. The service worker caches the public shell/static assets and explicitly bypasses `/api/` requests. Old student sessions are invalidated because authentication checks the database refresh-session row on every access-token request; student session rows were removed. Devices that remain offline cannot be remotely scrubbed, so this report does not claim their localStorage has been physically erased.

## Before and after counts

The database had 14,271 total rows across 74 public tables before reset and 5,174 afterward. The final audit count is two above the immediate reset count: one reset audit record and one administrator login audit record generated by the post-reset login check. The remaining 21 `_prisma_migrations` rows are preserved.

| Table / measure | Before | After |
| --- | ---: | ---: |
| `User` (all roles) | 1,307 | 7 |
| Student accounts | 1,300 | 0 |
| `StudentProfile` | 1,300 | 0 |
| `StudentAcademicHistory` | 1,302 | 0 |
| `StudentImport` | 1 | 0 |
| `RefreshSession` | 50 | 26 (admin/staff only) |
| `ImmersionEvent` | 9 | 1 |
| `ImmersionPhase` | 2 | 2 |
| `ImmersionEligibility` | 1,005 | 0 |
| `PhaseEligibility` | 2,000 | 0 |
| `PhaseRegistration` | 4 | 0 |
| `StudentBooking` (all statuses) | 9 | 0 |
| `StudentBookingHistory` | 22 | 0 |
| `DigitalAllotmentPass` | 12 | 0 |
| `ArrivalSlotReservation` | 3 | 0 |
| `PhysicalAdmission` | 2 | 0 |
| `CheckoutRequest` / `CheckoutRecord` | 1 / 2 | 0 / 0 |
| Roommate groups / memberships / room invitations | 1 / 2 / 1 | 0 / 0 / 0 |
| `BookingWaitlistEntry` | 2 | 0 |
| `Notification` / `ScheduledJob` | 2,021 / 33 | 0 / 0 |
| `RoomReadiness` | 6 synthetic READY rows | 0 (requires fresh authorized verification) |
| `Maintenance` | 2 synthetic seed examples | 0 |
| `ImmersionBedAllocation` (obsolete events) | 19 | 0 |
| `PhaseBedAllocation` (retained event) | 2,662 | 2,662 |
| `BookingPolicy` | 5 | 1 (retained event) |
| `AuditLog` | 250 | 252 after verification logins |
| Hostels / rooms / beds | 3 / 600 / 1,500 | 3 / 600 / 1,500 |
| Total rows | 14,271 | 5,174 |

The empty post-reset metrics are: student accounts 0; profiles 0; bookings 0; active holds 0; room invitations 0; waitlist entries 0; passes 0; arrival reservations 0; physical admissions 0; checkout records 0; and support tickets 0. The current schema has no separate student feedback table.

## Retained schedule and inventory

The retained event is `December 2026 Campus Immersion`, published in `Asia/Kolkata`. Its configured registration deadline, booking windows, event policy, phase rules, and released inventory were left unchanged.

| Phase | Database timestamps (UTC) | Operational schedule (IST) |
| --- | --- | --- |
| Phase 1 | 2026-12-10 08:30 to 2026-12-19 04:30 | 10 Dec 2026, 2:00 PM to 19 Dec 2026, 10:00 AM |
| Phase 2 | 2026-12-20 08:30 to 2026-12-29 04:30 | 20 Dec 2026, 2:00 PM to 29 Dec 2026, 10:00 AM |

The retained inventory contains 1,331 active General beds for each phase. The authoritative phase inventory preview reported 1,331 ordinarily bookable beds and zero conflicts in each phase after reset. Maintenance fixtures were synthetic and removed; the pre-existing blocked room status was not changed. All six arrival slots, six departure slots, six counters, and six staff-counter assignments were preserved. Room readiness is empty, so staff must establish readiness again before an admission can proceed.

## Fresh student import

The existing admin student-import routes provide CSV/XLSX templates, parsing, preview, row errors, duplicate checks, confirmation idempotency, profile creation, and rule-based phase eligibility calculation. The generated current template headers are:

```text
roll_number, full_name, email, programme_code, specialization_code, batch_name,
semester, accommodation_category, verification, academic_status
```

Observed active academic configuration before reset:

- Programme codes: `DEMO-BSMS`, `DEMO-BS`, `DEMO-BSC`, `DEMO-BBA`, `DEMO-BBA-MBA`, `DEMO-MULTI`.
- Current configured batches: `Demo Cohort A`, `Demo Cohort B`, `Demo Cohort C` under `DEMO-BSMS`; `Synthetic BSc CSDA cohort` under `DEMO-BSC`.
- Configured semesters are program-specific; current semester ordinals are 1–7 where configured. `DEMO-MULTI` has no semester rows.
- Current active hostel audiences/categories: `MEN`, `WOMEN`. Import now rejects categories that do not match an active hostel audience in the selected institute.
- Verification values: `PENDING`, `VERIFIED`, `REJECTED`.
- Academic status values: `ACTIVE`, `INACTIVE`, `GRADUATED`, `WITHDRAWN`.
- `specialization_code` is optional and must use letters, digits, underscore, or hyphen; actual phase rules decide eligibility.
- Imported addresses must end in `.example` or `.test` in this demo-only service.

**Provisioning limitation:** the importer creates `isDemo=true` accounts with a disabled placeholder password and sends no activation messages. Thus imported records cannot log in until an authorized account-provisioning workflow is implemented. This reset does not create a shared password or weaken that safeguard. Do not use this demo-only importer for real institutional student data.

## Import validation results

A disposable local PostgreSQL clone restored from the verified backup was used for integration checks and then dropped. No validation students were added to the reset database.

- Downloaded and parsed the generated CSV and XLSX templates.
- Imported the example row from each generated template in the validation clone.
- Previewed and confirmed three additional synthetic records; phase rules calculated Phase 1 eligible, Phase 2 eligible, and Phase 2 ineligible states as configured.
- Four invalid rows were rejected: unsupported category, nonexistent programme, unsupported semester, and duplicate roll/email in one upload.
- Validation clone contained five temporary student records before it was dropped.

The new `student-import.ts` category validation is covered by a regression assertion in `tests/immersion.integration.test.ts`. No actual import was performed against the freshly reset main workspace.

## Authentication and operational verification

- Administrator demo account login: HTTP 200; refresh/session restoration: HTTP 200; admin dashboard: HTTP 200.
- Staff demo account login: HTTP 200; refresh/session restoration: HTTP 200; staff dashboard: HTTP 200.
- Production-mode login attempt for a demo account: HTTP 401, as required.
- Main workspace has no student profile or student account, so student login is not expected until import and account provisioning.
- Old passes cannot validate because all database pass rows and credentials were removed. Physical occupancy/admission records are zero.
- No job rows remain to recreate deleted student notifications. Seed scripts are explicit; startup does not execute them. `archive/README.md` now warns not to run `npm run db:seed` after this reset because it intentionally repopulates demo fixtures.

## Files changed

- `apps/api/prisma/reset-student-data.ts` — development-only allowlisted dry-run/apply reset with backup verification, typed confirmation, safeguards, a single deletion transaction, and post-reset assertions.
- `package.json` — preview and apply commands.
- `apps/api/tsconfig.seed.json` — typecheck the reset script.
- `apps/api/src/modules/immersion/student-import.ts` — validate accommodation categories against configured active hostel audiences.
- `tests/immersion.integration.test.ts` — invalid-category regression case.
- `.gitignore` — ignore backup files/directories; PostgreSQL dumps and ZIPs were already ignored.
- `archive/README.md` — document safe reset invocation and the explicit seed warning.
- `docs/DATABASE_RESET_REPORT.md` — this report.

The local `.env`, schema, migrations, source application interfaces, and database schema were not changed. No ZIP/release packaging script was found. The database dump and count snapshots are outside the repository; the repository ignores `*.dump`, `*.backup`, and backup directories. This workspace does not expose Git history/status, so historical tracking of prior secrets or external archives could not be audited here.

## Commands and test results

| Check | Result |
| --- | --- |
| `npm run db:reset:student-data:preview -- --backup=...` | Passed; preview only, no mutation |
| Explicit reset script apply with exact phrase | Passed; transaction committed and row assertions passed |
| `npm test` | Passed: 7 test files, 32 tests |
| Direct API TypeScript check (`npx tsc --noEmit -p apps/api/tsconfig.json`) | Passed |
| Direct reset/seed TypeScript check (`npx tsc --noEmit -p apps/api/tsconfig.seed.json`) | Passed |
| Direct web TypeScript check (`npx tsc --noEmit -p apps/web/tsconfig.json`) | Passed |
| Targeted ESLint on all modified TypeScript files | Passed |
| `npm run build -w @campussync/api` | Passed |
| `npm run build -w @campussync/web` | Passed; Vite reports the existing 627.62 kB main JS chunk exceeds its 500 kB advisory threshold |
| Root `npm run typecheck` | Wrapper failed during Prisma client generation with Windows `EPERM` rename on `query_engine-windows.dll.node`; the three direct TypeScript checks passed |
| Root `npm run lint` | Failed on eight unused-variable errors in unrelated existing frontend files; modified files pass targeted lint |

No browser/device UI test was required for this database reset. The import flow was exercised through the API in a real isolated PostgreSQL restore, not through a browser. No production database or institutional records were accessed.

## Remaining limitations

1. The student import route remains demo-only and cannot provision login-ready real student accounts; institutional enrollment requires a separately approved activation/account workflow.
2. Preferences/checklist values stored in browser localStorage on disconnected/offline devices cannot be erased remotely. Deleted database-backed student sessions deny subsequent API access.
3. Root typecheck/build wrappers can be affected by Windows Prisma engine file locks. Direct API/web builds and direct TypeScript checks passed; the web build has an existing large-chunk advisory.
4. Repository-wide lint has unrelated pre-existing failures listed above.
5. No institutional dataset or account-activation policy was provided, so no real student data was imported and no real activation messages were sent.
