# Bundle analysis after Milestone 11I.1

Date: 9 December 2026. Production build: `npm run build -w @campussync/web`. Analyzer command: `npm run analyze -w @campussync/web`; interactive treemap output is `apps/web/dist/bundle-analysis.html`.

| Chunk | Raw | Gzip | Loading role |
|---|---:|---:|---|
| `index-DVPzpaZu.js` | 470.97 kB | 148.03 kB | Shared application entry/runtime |
| `esm-BP7BZpca.js` | 334.64 kB | 99.92 kB | QR scanning dependency, lazy |
| `use-reduced-motion-ejcUJOZQ.js` | 140.87 kB | 48.07 kB | Shared motion dependency |
| `admin-MT1tKN_z.js` | 135.71 kB | 31.00 kB | Administration feature |
| `routes-DSj3dPl9.js` | 77.37 kB | 20.36 kB | Route feature bundle |
| `dashboard-DxaO4Ti6.js` | 66.08 kB | 16.02 kB | Dashboard feature |
| `public-ZSwuhWpa.js` | 63.48 kB | 16.11 kB | Public/auth route chunk |
| `portals-B96qQrnr.js` | 57.15 kB | 14.31 kB | Portal module |
| `student-accommodation-C38vRx0v.js` | 32.38 kB | 8.24 kB | Lazy accommodation discovery/review |
| CSS | 91.18 kB | 16.33 kB | Shared styles |

Entry reduction from observed baseline: 297.43 kB raw and 92.30 kB gzip (38.4% of baseline gzip). The initial browser route on `/login` transferred 236,900 bytes of JavaScript including transfer overhead; encoded JS bodies totaled 236,600 bytes. The scanner and admin chunks were not requested on login. This is a measured preview route, not a Lighthouse or Core Web Vitals result.

`portals` decreased from 87.74 to 57.15 kB raw as accommodation moved to a separately loaded 32.38 kB feature chunk. This is a boundary/load-path improvement, not a net deletion of all feature code.
