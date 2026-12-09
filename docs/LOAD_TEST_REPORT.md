# CampusSync Load Test Report

**Status:** Not run; no 9G load result or capacity claim is available.

The repository has an immersion integration suite with a last-bed concurrency scenario in `tests/immersion.integration.test.ts`, plus inventory integration and benchmark suites. The booking suite requires a seeded database whose name ends in `_qa` or `_test`. The current `.env` database name is `/campussync`; therefore it was intentionally not run against this non-isolated database. A TCP probe found PostgreSQL listening on localhost, but did not make a database connection or change data.

No k6 installation or reproducible 100/250/500/1,000-user load harness was found or executed. No throughput, success/conflict/error rates, p50/p95/p99, database contention, CPU/memory, or mixed staff/admin/student load numbers are available. Run the existing regression suite first against an explicitly provisioned isolated, seeded QA database, then prepare a separate synthetic load environment before testing these concurrency levels.
