# Service Worker Audit

Source inspected: `apps/web/public/sw.js`.

| Area | Observed policy |
| --- | --- |
| Precache | `/offline.html`, approved mark SVG and web manifest only |
| Runtime cache | Same-origin hashed `/assets/*`, mark SVG and manifest; cache-first after a successful basic response |
| API | `/api/*` is bypassed; authenticated API responses are not cached |
| Navigation | Network-first; falls back to cached `/offline.html` on network failure |
| Versioning | Shell cache name `campussync-shell-v1`; old `campussync-shell-*` caches removed on activation |
| Private local storage | Service worker has no offline pass or staff queue storage logic |
| Update | `skipWaiting` only after `APPLY_CAMPUSSYNC_UPDATE`; this task adds no automatic update prompt |
| Background sync | No Background Sync event handler |

The offline page states that live bookings, passes and staff operations cannot be verified offline. The gate operation queue is in app IndexedDB, separate from Cache Storage. No browser network interception test, worker update test, physical device test or private API cache probe was executed here; the no-API-cache statement is based on source inspection.
