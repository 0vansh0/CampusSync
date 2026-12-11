# Load test report — Milestone 12C

## Executed

1. `npm run qa:status`: PASS before and after; identity remained `campussync_qa`, QA role, PostgreSQL 16, 29 migrations.
2. `npm run bench:inventory`: PASS; synthetic large inventory fixture ran inside a transaction and was absent after rollback. See `PERFORMANCE_BASELINE.md` for measured timings.
3. `npm run qa:api`: PASS; guard verified the isolated target and API listened at port 3011.
4. `npm run qa:perf:read-smoke`: PASS; 10 synthetic users, 200 read requests, 0 failures. 93.01 observed read requests/s for a 2.15-second burst. This does not establish a supported sustained load.

## Not run

No 100/250/500/1000/2000-user stage test, sustained arrival-rate load, realistic mixed student/admin/staff load, write/booking load, or distributed multi-instance load was run. Existing synthetic QA census has accumulated artifacts, and there is no dedicated deterministic multi-role load fixture. A 10-user read burst is not an acceptable substitute.

## Outcome

No reservation integrity violation was observed because no booking mutation was included. No booking success rate or expected conflict rate can be calculated. Read endpoint latency is materially above the proposed p95 target in this local setup.
