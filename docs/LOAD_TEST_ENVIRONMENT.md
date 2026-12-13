# Load-test environment

## Verified local setup

* Source `HEAD`: `f259c5a15e43e825905cb096b03111136446806e`; working tree was already dirty before this milestone and remains dirty. This milestone added `scripts/qa-run.mjs`, `tests/performance/qa-mixed-load.mjs`, and fixture registration logic in `apps/api/prisma/qa-run-fixtures.ts`.
* Disposable QA uses unique `campussync_test_<runId>` database and matching restricted role, a run-specific Compose project/volume, a dedicated API port/process, run-scoped private attachment path, and disabled external delivery. Cleanup verifies containers/volumes are gone. Main `campussync` and persistent `campussync_qa` were not used.
* Verified run IDs: mixed smoke `86b84507bcd4`; read benchmark `9a429921abd0`; integration `12ec2b19510c`; operations regression `b3e22ba86dad`; realtime browser `ea3c1c7a998c`. Failed harness attempts `2d9f2464b4cb`, `77b4ada7cc3b`, `dbd23a8360eb`, `7eb2f155e2c0`, and `37461ecaf094` also had verified disposable cleanup.
* Synthetic fixture version `12c1-v1`; successful mixed run: 12 students (10 verified, 2 pending), 5 phase/attendance-ready registrations, 3 synthetic hostels, 600 rooms, 1,500 beds, 2,660 phase allocations, 6 counters, and 6 staff-counter assignments.
* Host observed: Ryzen 5 5600H, 6 cores/12 logical processors, 7.34 GiB total RAM with about 0.79 GiB free at inspection. Docker reports 12 CPUs and 3.50 GiB memory. Node 24.17.0, npm 12.2.1, Prisma 6.19.3, PostgreSQL 16.16. One API process with embedded worker loops; not a separate worker service. Load generator ran on the same Windows host. Network was local loopback to QA API and isolated Docker PostgreSQL.

## Commands actually run

```powershell
npm run qa:run -- --suite mixed-load --students 12
npm run qa:run -- --suite performance --students 12
npm run qa:run -- --suite integration --students 12
npm run qa:run -- --suite operations --students 12
npm run qa:run -- --suite realtime-browser --students 8
```

The mixed smoke uses ten authenticated API journeys and a bounded `Promise.all` of ten journeys, not a sustained or arrival-rate workload. Evidence artifacts are retained under the ignored `.qa-runs/<runId>/` directories; sanitized result files do not contain credentials or QR values. The read benchmark uses 1/10/25/50 explicit async workers and 25 ms think time.

## Limitations

The demo fixture generator currently yields only five eligible, attendance-ready student records at population 12. The mixed test therefore uses 4 distinct eligible bookers, 1 eligible browse student, 1 administrator, and 4 staff sessions. It cannot represent the proposed student-heavy 40/25/15/10/10 traffic mix. Host free memory is insufficient evidence to safely scale up from this run. No production capacity inference is justified.
