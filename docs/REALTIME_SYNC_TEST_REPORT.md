# Real-time sync test report

## Environment

- Windows local development environment; Vite web client on `localhost:5173`, API on `localhost:3001`.
- Local PostgreSQL database `campussync` at loopback. No reset was run. Two additive Prisma migrations were applied for the outbox schema and aggregate metadata.
- Chromium driven by Playwright in headless browser mode. Three independent authenticated contexts used synthetic Student, Administrator, and assigned Staff accounts.
- This is browser emulation, not a physical-device test. Production reverse proxy and multi-instance Redis deployment were not available.

## Source trace and root cause

- Before this change the repository had no Socket.IO implementation in either frontend or API.
- `POST /api/immersion/student/phases/:phaseId/bookings/confirm` performed its write through `inventoryWrite` and PostgreSQL transaction handling.
- `confirmPhaseBooking` persisted reservation/pass/history/notification/audit data but did not persist or emit a synchronization event.
- Admin reservation list/statistic and dashboard queries use distinct TanStack Query keys and had no event listener to invalidate them.
- `apps/web/public/sw.js` excludes `/api/`; private API response caching was not the cause.

## Verification results

| Check | Result | Evidence |
| --- | --- | --- |
| Additive Prisma migrations | PASS | Both migrations applied to existing local database; no reset. |
| Type checking | PASS | `npm run typecheck` exit 0 (API, seed, and web TypeScript checks). |
| Lint | PASS | `npm run lint` exit 0. |
| Unit/regression tests | PASS | `npm test`: 11 files, 57 tests passed. |
| Production build | PASS | `npm run build` exit 0; Vite transformed 2,261 modules. Largest initial JS chunk is 768.40 kB minified / 240.33 kB gzip (build warning). |
| PostgreSQL rollback/outbox test | PASS | `npm run test:realtime`: 1 actual PostgreSQL integration test passed. Deliberately rolled back confirmation left the hold intact and created no confirmation outbox event. |
| Authenticated live booking propagation | PASS | Admin booking screen and separate admin dashboard were open before student confirmation. Both updated without reload. |
| Staff scoped event | PASS | Assigned staff context received the reservation event for its authorized hostel. |
| Student inventory refresh | PASS | Student availability refetched following confirmation. The backend remains authoritative for final booking validation. |
| Category/phase subscriber isolation | PARTIAL | Scope derivation is server-side and category-aware for student inventory rooms; adversarial cross-category and cross-phase socket tests were not run. |
| Disconnect/reconnect, backend restart, expiry, duplicates/out-of-order, account switch | NOT RUN | Runtime failure matrix remains outstanding. |
| Last-bed concurrency / full PostgreSQL race test | NOT RUN | No concurrency test was run in this change. |
| Production reverse proxy / multi-instance Redis | NOT RUN | Local single API process tested; Redis adapter is optional and deployment configuration is not verified. |

## Multi-browser measurements

One live synthetic booking was confirmed and then cancelled after verification. Measured from the successful confirmation request to the visible query result:

- Admin reservation list: 864 ms (count 0 → 1; booking reference appeared without reload).
- Admin dashboard in another already-open tab: 932 ms (confirmed count 0 → 1; without reload).
- Student availability request refreshed and the selected accommodation displayed as confirmed.
- Assigned staff subscription received the scoped event.
- Test reservation was cancelled after the test; no test booking was left active.

These are one local run's observations, not a production latency guarantee.

## Limitations

The event publisher coverage currently includes hold creation, reservation confirmation, and reservation cancellation. Other event contracts are documented, but publishers for attendance, eligibility, waitlist, room changes/swaps, check-in/out, maintenance, announcements, key custody, and the remaining domains are not complete. The milestone-wide event matrix, adversarial socket tests, physical-device tests, production proxy, and multi-instance behavior remain unverified.
