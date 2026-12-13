# Database query execution plans — Milestone 12C.6

Plans were collected only against run-owned PostgreSQL 16.16 QA databases by safe `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` SELECT probes. They are saved in `.qa-runs/da90d663c2c6/artifacts/read-benchmark.json` and `.qa-runs/2066b7570ba1/artifacts/read-benchmark.json`; no institutional target was analyzed.

Representative findings in the 50-student fixture:

| Predicate | Plan | Observation |
|---|---|---|
| User by primary key | Sequential scan | 57 rows; about 0.15 ms execution in latest captured probe; tiny fixture makes scan acceptable |
| StudentProfile by userId | Sequential scan | 50 rows; about 0.26 ms; tiny fixture |
| PhaseEligibility by studentId + phaseId | Sequential scan | 100 rows; about 0.17 ms; tiny fixture |
| StudentBooking by studentId and phase/status filter | Index scan using `StudentBooking_no_overlapping_student_claims` | No rows in probe; latest captured execution about 8.7 ms, planning about 4.3 ms; index also carries integrity semantics |

These are predicates representative of profile/dashboard access, not captured generated Prisma SQL for every request. Their small row counts do not justify new indexes. No migration or index change was made. Larger production-like cardinality plans are still needed before schema tuning.
