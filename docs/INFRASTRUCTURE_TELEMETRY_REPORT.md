# Infrastructure telemetry report

## Measurements

From mixed-load run `86b84507bcd4`, 14 one-second API process samples: peak RSS 214,396,928 bytes (204.4 MiB), peak heap 80,907,264 bytes (77.2 MiB), maximum sampled event-loop p95 32.1 ms. Process CPU was reported as average user/system milliseconds per one-second sample (195/45 ms); these are not converted to utilization claims. QA PostgreSQL container: seven Docker stats samples, CPU p50 6.58%, p95/max 42.46%, maximum memory 105.6 MiB. Database connection snapshot at workload completion: 1 active, 13 idle. Lock waits, continuous pool wait time, transaction duration distribution, deadlocks, API CPU peak percentage, OS pressure during the run, load-generator CPU/RAM, and outbox oldest age were not instrumented.

Read benchmark run `9a429921abd0`: API 31 one-second samples, peak RSS 232,751,104 bytes (222.0 MiB), heap 112,048,352 bytes (106.9 MiB), maximum event-loop p95 63.2 ms; DB 16 Docker samples, CPU p50 6.38%, p95/max 104.98%, memory max 100.9 MiB. Connection snapshot was 1 active/13 idle. PostgreSQL global counter deltas bracket measured stages: 7,603 commits, zero rollbacks, 62,555 buffer hits, 6 reads. Counter deltas include benchmark control queries.

Host at inspection: Ryzen 5 5600H, 6 cores/12 logical processors, 7.34 GiB total RAM with ~0.79 GiB free; Docker reports 12 CPUs and 3.50 GiB memory. PostgreSQL 16.16, Node 24.17.0, npm 12.2.1, Prisma 6.19.3. One API process embeds job loops; no separate worker process. Load generator shares host. Local network loopback to API; QA PostgreSQL is in isolated Docker project.

Measurements are sparse point samples and cannot characterize sustained resource saturation. Host RAM was not sampled continuously. Unknown telemetry is explicitly left unmeasured.
