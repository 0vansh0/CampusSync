# Frontend performance report — Milestone 11I.1

## Environment and method

Measured on the local Windows workspace using Vite production output and a headless Chromium production-preview navigation to `http://127.0.0.1:4173/login`. Browser `encodedBodySize` and `transferSize` came from PerformanceResourceTiming. No physical mobile device, Lighthouse run, controlled network throttle, or production hosting environment was available.

## Results

- Entry JavaScript: 768.40 kB raw / 240.33 kB gzip before; 470.97 kB raw / 148.03 kB gzip after.
- Entry Brotli before: 206.11 kB. Final production preview encoded entry body: 148,032 bytes.
- CSS: 91.18 kB / 16.33 kB gzip.
- Login route JavaScript transfer: 236,900 bytes including 300-byte-per-request transfer overhead; encoded bodies: 236,600 bytes.
- Login loaded public/auth, shared query/mutation, shared workspace/header and motion code. QR scanner (`esm-BP7BZpca.js`) and admin module were not fetched.
- Service worker precache includes the offline fallback, approved logo mark and manifest; hashed static assets use runtime caching. `/api/` requests bypass service-worker cache.
- Existing font files include Inter variable subsets: Latin 48.26 kB, Latin-ext 85.07 kB, with other locale subsets. Public image assets inspected totaled approximately 2.06 MB; intro assets approximately 440 kB.

## Optimization work

Authenticated workspace and public/login routes were split at the router, Socket.IO is imported only after session authentication, and student hostel discovery/booking review was extracted behind route-level lazy loading. The scanner remains lazy. No indiscriminate query-cache changes or business-logic optimizations were made.

## Outstanding opportunities

Entry remains 470.97 kB raw and contains substantial shared runtime/UI/localization/motion dependencies. `use-reduced-motion` shared chunk is 140.87 kB raw. The analyzer treemap should guide a separate measured optimization pass; more splitting without route profiling could increase request fragmentation. No dependency was removed in this checkpoint.
