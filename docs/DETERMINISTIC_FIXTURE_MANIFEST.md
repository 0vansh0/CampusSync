# Deterministic Fixture Manifest

## Version and ownership

Fixture version: `12c1-v1`. Every automated run has a unique test-run ID and uses it as fixture owner, seed identifier, database suffix, database role suffix, Compose project suffix and artifact directory. Shared domain fixtures use stable synthetic identifiers and idempotent upserts; test-only mutations are confined to the run database. The repeated runs use unique infrastructure but the same fixture version and `--students 8` profile.

## Shared fixture builder

`apps/api/prisma/seed.ts` establishes the synthetic institute, academic configuration, students and accommodation inventory. `seed-immersions.ts` sets up the two configurable synthetic phases and allocations. `qa-run-fixtures.ts` enriches the data with explicitly verified/unverified/incomplete and gender-category cases, readiness, maintenance, a protected reserve and a shared key. All IDs and contact addresses are synthetic. Female inventory is visibly labeled as synthetic Asima Girls Hostel inventory; its names and counts are test data, not asserted institutional capacity.

For the executed 8-student profile, observed fixture summary: 15 users, 8 student profiles (6 verified, 2 pending/incomplete), 5 staff profiles, 3 hostels, 15 floors, 600 rooms, 1,500 beds, 2 phases, 2,660 phase bed allocations, 1 shared key, and one female Phase 1 plus one female Phase 2 verified student. The baseline census is the full Prisma model-count map saved by each run.

The default load profile is 1,000 students; `--students` accepts 8–5,000. The shared builders are reused; profiles are population sizes and test-suite selections, not separate fixture implementations. Room/floor/bed quantities are synthetic implementation fixtures and must not be presented as actual IIT Patna inventory.

## Coverage qualification

Male/female verified cases, pending and incomplete student cases, both phases, synthetic hostel/room/bed inventory, staff, admin, maintenance, readiness, protected inventory, and shared key data are generated. A restricted administrator fixture is not generated because the current schema does not express an admin scope/permission grant distinct from `User.role=ADMIN`. The fixture manifest does not claim such a test account exists. Staff assignments are tested through configured assignment/counter records; distinct role enums not present in the schema are not invented.

## Run record fields

The run manifest records: `testRunId`, source revision, dirty worktree flag, fixture version, random seed, database and role identifiers, loopback host/port, Compose project, suite, population, start/finish time, fixture owner, external-delivery state, API/web ports, final result and cleanup evidence. Secrets are excluded from the manifest.
