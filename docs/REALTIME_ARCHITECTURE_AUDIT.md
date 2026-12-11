# Realtime Architecture Audit — Milestone 12A

## Source architecture

The source describes transactionally persisted `RealtimeOutbox` rows, a dispatcher using PostgreSQL row locking, an authenticated Socket.IO server, server-derived rooms, minimal event metadata and client-side TanStack Query invalidation/refetch. Event payloads are refresh signals, not authoritative booking data. `REALTIME_REDIS_URL` is available for multi-instance fanout; no production Redis or reverse proxy configuration was verified.

## Executed evidence

`npm run qa:test:realtime`: **PASS 1/1**, rollback removes the associated outbox event. This does not prove committed event emission, authorization, browser listeners, query-key correctness, propagation time, reconnect recovery or cross-instance delivery. The prior multi-context scenario is still not run and no latency measurement exists.

## Risk and status

`RTA-01` remains a P1 release evidence blocker for full simulation: keep admin reservation/dashboard and staff arrival queue open, perform a synthetic student booking, assert committed DB rows, observe all three clients without refresh, test a second student, disconnect/reconnect, and record commit-to-render timing. No full-page reload workaround or fake live indicator is accepted as evidence.

Production deployments with multiple API instances need a configured shared Socket.IO adapter and proxy WebSocket upgrade support; both are unverified. Cross-portal sync is **BLOCKED** pending independent authenticated browser contexts.
