# Milestone 11H.2 audit

## Finding

The administrator's stale view was caused by a missing synchronization path, not by a stale service-worker API cache. Reservation confirmation committed successfully, but there was no Socket.IO server/client and no transactional event to notify already-open administrator queries. The service worker explicitly excludes `/api/` requests.

## Implemented

- Added an additive PostgreSQL transactional realtime outbox. Booking hold creation, confirmation, and cancellation enqueue small scope-bearing events in the same transaction as the operation.
- Added one authenticated Socket.IO server on the existing HTTP server. Connections validate the signed access token and current refresh session; server code derives user, institute-admin, eligible phase/category, and assigned hostel/counter rooms from database records. Clients cannot choose rooms.
- Added outbox dispatch with retry and optional Redis adapter (`REALTIME_REDIS_URL`) for deployments with multiple API instances.
- Added a shared authenticated web socket provider, event deduplication, targeted query invalidation, active-query reconciliation after reconnect, operational fallback polling when disconnected, and a status indicator in admin/staff layouts.
- Added typed event contracts and architecture, event registry, and authorization documentation.
- No database reset or destructive data operation was performed.

## Verified results

- Type checking: PASS (`npm run typecheck`).
- Lint: PASS (`npm run lint`).
- Unit/regression suite: PASS (`npm test`, 57 tests across 11 files).
- PostgreSQL rollback integration: PASS (`npm run test:realtime`, 1 test); rolled-back confirmation produced no confirmation outbox event.
- Production build: PASS (`npm run build`). The build warns that the largest initial JavaScript chunk is 768.40 kB minified (240.33 kB gzip).
- Live browser propagation: PASS in three independent authenticated synthetic contexts. Already-open admin reservation list updated in 864 ms and a separate admin dashboard updated in 932 ms. Assigned staff received its scoped event, student availability refreshed, and all views updated without reload. The temporary booking was cancelled after verification.

Detailed evidence is in [REALTIME_SYNC_TEST_REPORT.md](../REALTIME_SYNC_TEST_REPORT.md).

## Requirement status

| Requirement | Status |
| --- | --- |
| Booking confirmation is transactionally recorded for real-time publication | IMPLEMENTED AND VERIFIED |
| No confirmation event after transaction rollback | IMPLEMENTED AND VERIFIED |
| Admin reservation list and dashboard update without reload | IMPLEMENTED AND VERIFIED |
| Student availability refresh after a booking | IMPLEMENTED AND VERIFIED |
| Authorized assigned staff receives relevant reservation event | IMPLEMENTED AND VERIFIED |
| Server-side socket authentication and derived room authorization | IMPLEMENTED; adversarial authorization matrix not fully verified |
| Category-aware student inventory event scope | IMPLEMENTED; cross-category attack tests not run |
| Reconnect recovery and bounded fallback | IMPLEMENTED; runtime failure matrix not verified |
| All requested domain event publishers | PARTIALLY IMPLEMENTED (hold creation, reservation confirmation, reservation cancellation only) |
| Last-bed concurrency and broad booking regression under race | NOT VERIFIED in this milestone run |
| Production proxy and multi-instance Redis behavior | NOT VERIFIED |
| Overall milestone | PARTIALLY IMPLEMENTED; original admin booking synchronization defect is fixed and live-verified |

## Remaining work / limitations

Publishers and end-to-end refresh paths for attendance, eligibility, waitlist, room change/swap, pass revocation, physical operations, maintenance, announcements, key custody, and other listed domain events remain incomplete. Disconnect/restart, duplicate/out-of-order, expired auth, account switching, cross-institute/category/phase authorization, last-bed race, service-worker isolation, and production infrastructure tests remain outstanding. The current admin role model grants institute-wide access; socket scope mirrors that existing backend authorization model.
