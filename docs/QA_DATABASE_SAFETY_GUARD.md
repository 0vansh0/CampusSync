# QA Database Safety Guard

`assertQaEnvironment()` fails closed unless explicit `QA_TESTS_ALLOWED=true`, `QA_ENVIRONMENT=isolated`, the exact fixed QA host/port/database/role, a separate strong QA password, a QA-only application secret, fixed local origins/proxy, isolated attachment directory, and `QA_EXTERNAL_DELIVERY=false` are present. It also parses `DATABASE_URL` and compares host, port, database, role and password against those values.

`assertQaDatabaseIdentity(prisma)` connects and checks `current_database()`, `current_user`, and PostgreSQL server port before test or seed writes. The migration command performs the same identity preflight before calling `prisma migrate deploy`. Database name suffix checks alone have been removed from inventory and immersion suites.

Guarded entry points include auth, inventory, immersion, realtime outbox, inventory benchmark, student seed and immersion seed. Unit tests cover the valid QA target and refusal of the main URL, missing authorization, wrong host/role, and external delivery.

Never execute a mutation after guard failure. Do not add a website reset endpoint or a generic reset command. Existing student-data reset commands are not part of QA setup and were not invoked.
