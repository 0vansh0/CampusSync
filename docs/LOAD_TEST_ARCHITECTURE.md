# Load-test architecture — Milestone 12C

## Executed path

The only executed HTTP workload is `npm run qa:perf:read-smoke`. It first calls the shared QA environment guard and verifies the connected Prisma database identity, then signs in ten existing synthetic student accounts, performs ten parallel cycles of profile and dashboard reads, and logs out refresh sessions. It does not mutate reservations, inventory, or student records. The API and PostgreSQL run locally; load and API share the same host.

The existing `npm run bench:inventory` creates synthetic inventory in a transaction and deliberately rolls the transaction back after warm query samples. It is a database query benchmark, not an end-to-end booking load test.

## Not present or not verified

No k6/Artillery installation, arrival-rate workload, multi-process API, shared Socket.IO adapter, separate worker process, or reproducible multi-role workload was available. The API process embeds worker loops. No client-side or server-side peak memory/CPU sampler was active. Thus neither executed path supports a concurrent-user capacity claim.

## Safety boundary

All mutating benchmark setup was guarded to `campussync_qa` and rolled back. The main `campussync` database was not targeted. Never remove the QA volume as part of normal test execution.
