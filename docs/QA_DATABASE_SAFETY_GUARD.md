# QA Database Safety Guard

`assertQaEnvironment()` fails closed for both persistent `isolated` and per-run `disposable` QA. Persistent mode requires explicit `QA_TESTS_ALLOWED=true`, exact fixed manual-QA host/port/database/role, a separate strong QA password, a QA-only application secret, fixed local origins/proxy, isolated attachment directory, and `QA_EXTERNAL_DELIVERY=false`. Disposable mode additionally requires `QA_DISPOSABLE_AUTHORIZATION=DISPOSABLE-<run id>`, run-bound database and role names, reserved loopback DB/API/web port ranges, matching run-only origins and attachment path, strong generated secrets, and external delivery disabled. `DATABASE_URL` must exactly match the selected target.

`assertQaDatabaseIdentity(prisma)` connects and checks `current_database()`, `current_user`, PostgreSQL server port and (for disposable mode) non-superuser status before migration or test/seed writes. The migration command performs identity preflight before `prisma migrate deploy`. Database name suffix checks alone are not accepted as proof of safety.

Guarded entry points include auth, inventory, immersion, realtime outbox, inventory benchmark, student seed, immersion seed, disposable fixture enrichment, and census. The disposable lifecycle runs `scripts/qa-preflight.ts` before Compose startup and live identity checks before migration. Unit tests cover persistent/disposable valid targets and refusal of main/unknown DBs, missing authorization, mismatched configuration, wrong role/port and unsafe privilege.

Never execute a mutation after guard failure. Do not add a website reset endpoint or a generic reset command. Existing student-data reset commands are not part of QA setup and were not invoked.
