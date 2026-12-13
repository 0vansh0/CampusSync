# Lighthouse and frontend performance — 12C.6B

## Root production build evidence

Root `npm run build` passed on 2026-12-11. The largest entry `index-hqQNMa0s.js` is 492.13 kB raw / 154.20 kB gzip. CSS is 91.79 / 16.26 kB gzip. The largest secondary shared chunk is `esm-D97lX5P_.js` at 334.64 / 99.92 kB gzip. Route chunks include admin 135.84 / 31.07 kB gzip, dashboard 69.62 / 16.82 kB gzip, public 63.44 / 16.10 kB gzip, portals 65.05 / 16.80 kB gzip, and student accommodation 38.72 / 9.55 kB gzip. These are build artifact sizes, not route transfer sizes. Vite emits lazy route chunks; an authenticated route transfer capture was not performed.

## Current pass

No Lighthouse CLI audit, production preview transfer capture, LCP/CLS/INP measurement or real-user metrics were executed. No 90+ score or performance improvement is claimed. PDF loading remains feature-lazy per existing architecture. A route-level transfer budget should be set after capturing preview network traces for authenticated routes.

The first disposable browser build (run `757b940884bb`) emitted a 735.87 kB entry. Inspection showed the QA environment sets `NODE_ENV=development`; the prebuild inherited that value, enabling development-only frontend branches. The runner now overrides only the build subprocess to `NODE_ENV=production`, leaving API and fixture processes unchanged. The repeat browser build in run `15ff52f1c536` emitted the same 492.13 kB entry as the root production build, and all four selected browser tests passed. This is a test-build correction, not an application optimization or before/after performance claim.
