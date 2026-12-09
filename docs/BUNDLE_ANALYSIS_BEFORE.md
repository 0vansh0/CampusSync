# Bundle analysis before Milestone 11I.1

Environment: Windows workspace `E:\CampusSync`, Vite production build, 9 December 2026. Baseline was built before route/module changes using the repository production build. Gzip is Vite's reported compressed size; Brotli was measured locally for the entry file.

| Output | Raw | Gzip |
|---|---:|---:|
| `index-B16iZoC7.js` entry | 768.40 kB | 240.33 kB |
| CSS | 91.18 kB | 16.33 kB |
| QR/scanner `esm-REpsuBBH.js` | 334.64 kB | 99.92 kB |
| `admin-*.js` | 135.52 kB | 30.89 kB |
| `portals-*.js` | 87.74 kB | 20.75 kB |
| `dashboard-*.js` | 65.85 kB | 15.92 kB |
| `routes-*.js` | 76.92 kB | 20.23 kB |

Entry Brotli size measured with local Brotli implementation: 206.11 kB.

The Vite visualizer tree showed React/React DOM, React Router, TanStack Query, Zustand, i18next resources, Motion, Socket.IO client and shared UI dependencies in common loading paths. The scanner was already a separate chunk through its dynamic import. PDF and XLSX processing are server-side in the inspected frontend flow; no large client PDF/XLSX dependency was identified in the initial route bundle. No chart library was observed as a dominant shared dependency; charts use local components.

The baseline entry exceeded Vite's default 500 kB warning threshold. Existing route splitting did not isolate the authenticated shared workspace and student accommodation booking/review experience sufficiently. This measured baseline differs from the previously mentioned 723.15 kB figure; this report uses the reproducible build output observed in this workspace.
