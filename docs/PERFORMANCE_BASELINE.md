# Performance baseline — Milestone 12C.6

Historical Milestone 12C values are retained below and are not comparable to the corrected harness: 10 sessions, 200 reads, observed 93.01 RPS over an interval including authentication setup/teardown; endpoint p95 profile 1356.5 ms and dashboard 1648.0 ms. The old client stopped latency before consuming response bodies and did not report exact in-flight scheduling. See [methodology](API_BENCHMARK_METHODOLOGY.md).

## Corrected isolated baseline

Command: `npm run qa:perf:read -- --repeat 2`. Source HEAD `f259c5a15e43e825905cb096b03111136446806e`, fixture `12c1-v1`, PostgreSQL 16.16, one local API process, 50 synthetic students, 3 hostels, 600 rooms, 1,500 beds. Runs `33e7274db420` and `2066b7570ba1` used independent disposable DB/role/volume sets, had identical baseline census, zero HTTP failures and verified cleanup. These runs include the profile duplicate-query correction and are post-change measurements; pre-change comparator runs are below.

### Post-change latency p95 (ms)

| Run | concurrency | Profile | Student dashboard | Throughput RPS |
|---|---:|---:|---:|---:|
| 33e7274db420 | 1 | 61.1 | 107.5 | 11.5 |
| 33e7274db420 | 10 | 88.4 | 159.1 | 101.0 |
| 33e7274db420 | 25 | 210.5 | 354.8 | 121.4 |
| 33e7274db420 | 50 | 358.1 | 616.5 | 130.9 |
| 2066b7570ba1 | 1 | 46.2 | 85.5 | 12.9 |
| 2066b7570ba1 | 10 | 65.9 | 123.5 | 109.3 |
| 2066b7570ba1 | 25 | 111.5 | 190.3 | 158.4 |
| 2066b7570ba1 | 50 | 207.3 | 399.1 | 183.1 |

Each endpoint has 100 samples at each stage. Both meet the proposed 500 ms p95 threshold in these two runs, but the first run's 50-worker dashboard p95 is 616.5 ms. Do not claim stable target compliance at that concurrency from two variable repetitions.

Other equivalent profiler-enabled pre-change runs: `da90d663c2c6` had 50-worker profile/dashboard p95 227.1/344.0 ms; `bde5c4dcbcf7` had 648.7/787.6 ms, with zero HTTP failures and measured PostgreSQL CPU p95 above 100% in the latter. This run-to-run variance prevents attribution of broad p95 changes to the code correction.

The historical profile/dashboard p95 breach was not reproduced in the corrected baseline at 1–25 workers. At 50 workers, results vary and dashboard exceeded target once after the change. PERF-01 remains open. Other critical endpoints listed in the milestone request have not yet been benchmarked.
