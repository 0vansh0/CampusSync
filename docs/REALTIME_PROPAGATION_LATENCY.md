# Real-time Propagation Latency — Milestone 12C.3

## Measurement status

One valid browser run is recorded: `79e26dedfbca`. It created one reservation through Student A's authenticated UI, queried the committed `reservation.confirmed` outbox row, asserted it was published, and completed visible-state assertions.

| Sample | Outbox created | Confirmation response observed | Render assertions complete | Outbox-created → render | Response → render |
|---|---|---|---|---:|---:|
| `79e26dedfbca` | 2026-12-10T16:13:00.235Z | 2026-12-10T16:13:00.247Z | 2026-12-10T16:13:00.559Z | 324 ms | 312 ms |

Sample count is **1**. p50/p95/p99 and representative maximum are **not reported** because one sample cannot characterize a distribution. Outbox `createdAt` is transaction data, not an exact PostgreSQL commit timestamp. The browser timestamp marks completion of visible assertions, so these are timing proxies. The confirmation response is post-commit evidence; response-to-render remains a proxy, not an instrumented paint timestamp. The proposed p95 <= 2 seconds target remains unverified.

Historical profile/dashboard API p95 values (1,356.5 ms / 1,648 ms in the 12C report) are not realtime latency and are not used in this sample.

## Milestone 12C.3B additional observations — 2026-12-10

The same timing fields were collected for two further successful disposable browser runs. The 12C.3B run captures outbox row creation, confirmation response observation and completion of visible Playwright assertions. It still does not instrument PostgreSQL commit time or browser paint time.

| Run | Outbox-created → assertions complete | Response observed → assertions complete | Result |
| --- | ---: | ---: | --- |
| `6850a4dfd1ca` | 1,039 ms | 1,023 ms | Passed baseline repeat |
| `4a9e86896402` | 1,724 ms | 1,662 ms | Passed after network recovery and duplicate/old event replay |

Across the three observations (including the historical `79e26dedfbca` sample), sorted outbox-created-to-assertion proxies are 324, 1,039, and 1,724 ms. With the nearest-rank convention (`ceil(p*n)`), the descriptive p50 is 1,039 ms, p95 and p99 are both 1,724 ms, and min/max are 324/1,724 ms. For response-to-assertion proxies the values are 312, 1,023, and 1,662 ms; nearest-rank p50 1,023 ms, p95/p99 1,662 ms, min/max 312/1,662 ms. These are **n=3 observations**, not the required 30 independent samples. They are coarse, run-to-run, single-instance observations, not representative p95 evidence; the proposed p95 ≤ 2 seconds target therefore remains **unverified**. No sample is fabricated or imputed.

## Milestone 12C.5B observation

Run `572276cdcd52` recorded outbox `createdAt` 2026-12-11T09:15:22.386Z, confirmation response observed at 2026-12-11T09:15:22.406Z, and browser assertion completion at 2026-12-11T09:15:24.170Z. This adds one observation: outbox-created-to-assertion 1,784 ms; response-observed-to-assertion 1,764 ms. It does not increase the earlier comparable three-sample series because test setup, browser scenario, and clocks differ. It is one single-instance sample and cannot establish p95/p99 or verify the 30-sample target.
