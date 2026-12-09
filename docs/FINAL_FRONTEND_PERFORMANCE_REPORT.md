# Final Frontend Performance Report — 11I.7

## Build artifact sizes

Measured from `npm run build -w @campussync/web` (Vite 7.3.8, 2,266 modules transformed):

| Asset | Raw | Gzip reported by Vite |
|---|---:|---:|
| Entry `index-BZrivMy3.js` | 482.98 kB | 150.92 kB |
| Largest `esm-DOkP0Beh.js` | 334.64 kB | 99.92 kB |
| CSS `index-D1V5gKV5.css` | 91.87 kB | 16.45 kB |
| Inter variable font assets | 10.25–85.07 kB each | Not listed by this build output |

Other notable chunks: `admin-C9IoSZAd.js` 135.84 kB / 31.07 kB gzip; `dashboard-DEzyb32u.js` 69.67 / 16.84; `public-CU0qeUbl.js` 63.48 / 16.11; `portals-D4_WjsC5.js` 59.68 / 15.23; `academic-BPQFxpcI.js` 48.98 / 13.27. Route splitting is present. The source bundle still has an emitted ~335 kB raw vendor/module chunk.

The production build output does not establish actual route initial transfer for authenticated paths. No Brotli calculation, Lighthouse score, LCP, CLS, INP, API latency, database query timing, or real-user metrics were collected in this turn. The previous 723.15 kB chunk is not compared here because an equivalent before artifact/config was not retained in this audit.

## Commands

- Web build and TypeScript: `npm run build -w @campussync/web` — PASS.
- API compilation: `npm run build -w @campussync/api` — PASS.
- Root `npm run build`: attempted; Prisma query-engine DLL rename returned Windows `EPERM` on the later attempt. This is an environment/file-lock limitation; workspace builds passed.
- No route workload/performance test was run because the backend and isolated test dataset were unavailable.
