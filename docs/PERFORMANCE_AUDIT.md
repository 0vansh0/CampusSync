# CampusSync 2.0 — Milestone 9G Performance Audit

**Audit date:** 5 December 2026 (Asia/Kolkata)  
**Environment:** Windows development workstation, Node/npm workspace build, Vite 7.3.8 production build. No throttled network or production backend was used. The configured database is `/campussync`, not an isolated QA database.

## Bundle measurements

The baseline is the production build recorded immediately before this milestone's changes. The final build used `npm run build` in `apps/web`.

| Artifact | Baseline raw | Baseline gzip | Final raw | Final gzip | Change |
| --- | ---: | ---: | ---: | ---: | ---: |
| Initial JS entry | 689.31 kB | 209.51 kB | 627.62 kB | 195.95 kB | −61.69 kB / −13.56 kB |
| Main immersion route chunk | 653.39 kB | 173.24 kB | Split across focused chunks | — | See below |
| CSS | 86.74 kB | 15.53 kB | 86.74 kB | 15.53 kB | unchanged |

Final route/feature chunks: admin routes 30.10 kB (8.06 kB gzip), portal screens 85.02 kB (19.76 kB gzip), academic routes 48.08 kB (12.97 kB gzip), dashboard 63.75 kB (15.34 kB gzip), admin feature 134.32 kB (30.68 kB gzip), arrival desk 9.47 kB (3.29 kB gzip), and checkout 11.33 kB (3.40 kB gzip). `html5-qrcode` is a separate 334.64 kB (99.92 kB gzip) dynamic chunk referenced by the staff scanner route; it is requested only after opening the camera scanner.

The initial entry is still 627.62 kB raw and Vite still warns about chunks above 500 kB. It exceeds the 250 kB compressed initial-JavaScript target. The build results establish route separation and reduced initial entry size, not a Lighthouse or Core Web Vitals improvement.

## Resource review

- Inter Variable is imported once. The build emits language-subset font files; browser-level request count and font transfer on a real page were not measured.
- The approved favicon/mark is an SVG (710 bytes). `campussync-logo.png` is 1,066,897 bytes and has no source references in `apps/web/src`; it was not removed or recompressed so original artwork remains available. The landing's institutional photos are listed as permission-unconfirmed in `asset-permission-register.md`; no new derivative or caching rule was added for those files.
- Below-the-fold gallery images already use lazy loading and explicit dimensions. Hero slides are eager because they are initial viewport content.
- A source search did not find a frontend Socket.IO/WebSocket client. No real-time connection optimization was necessary or measured.
- Query defaults are TanStack Query `staleTime: 30_000` and `retry: false`. No API latency, request deduplication, duplicate-request rate, browser memory, or network payload was measured in a representative authenticated workflow.

## Database review

The Prisma schema has indexes for common hostel, phase, reservation, and operational lookups, including student/event/status and bed/date/status booking indexes. The existing inventory benchmark in `inventory-performance.md` reports measurements on a separate 30,000-bed synthetic fixture; those historical values are not new Milestone 9G measurements. No query plan or load measurement was run here because `.env` resolves to the non-QA `/campussync` database. No migration was added.

## Not measured

Lighthouse, LCP/INP/CLS, route request counts, API p50/p95/p99, database query plans/latency, connection usage, throughput, concurrency, and memory were not measured. No supported concurrent-user capacity is claimed.
