# Real-time architecture

## Data flow

1. The student confirmation handler calls `confirmPhaseBooking` inside the existing `inventoryWrite` PostgreSQL transaction.
2. After the booking, pass, history and notification records are written, `enqueueBookingEvent` reads the committed-scope metadata and inserts a minimal `RealtimeOutbox` row in that same transaction.
3. A transaction rollback also rolls back the outbox row. The API outbox worker claims committed rows with `FOR UPDATE SKIP LOCKED`, emits a small `domain:event` signal and marks the row published. Failed dispatches get bounded exponential retry scheduling.
4. Socket.IO authenticates with the same signed access token and active `RefreshSession` used by REST. Server code derives rooms from the user's role and database records.
5. The browser invalidates targeted TanStack Query entries and fetches the authoritative API representation. No booking record is treated as authoritative client-side socket data.

## Root cause

The repository had no Socket.IO server or client. The phase booking confirmation transaction did not create any domain event, and the administrator reservation and overview queries had no live invalidation subscriber. Thus a committed reservation had no path to an already-open administrator page; the page only changed when its query was otherwise refreshed. The service worker already excludes `/api/`, so private API caching was not the cause.

## Delivery and recovery

Outbox rows are durable and transactionally coupled to the booking state. Delivery is at-least-once: a process can emit and fail before recording `publishedAt`, so browser consumers deduplicate by outbox ID. When the socket reconnects, the client invalidates its active session-scoped queries to recover missed events. When realtime is unavailable, relevant booking, dashboard and phase availability queries poll every 20 seconds and refresh on window focus.

## Milestone 12C.3 audit update

The source trace confirms the booking/outbox transaction and the `domain:event` → targeted TanStack invalidation → protected API refetch design. The client has targeted administrator, student, and staff query prefixes. The service worker excludes `/api/` responses from caching. A staff expected-arrival endpoint and corresponding staff query invalidation were added for this milestone; it derives results from confirmed reservations scoped to active verification-capable counter assignments (hostel and phase), and separates expected arrivals from physical admissions.

Runtime qualification: disposable browser run `79e26dedfbca` passed the core booking flow. An already-open admin reservation view and metric, assigned staff arrival queue, and another eligible student's bed availability updated without refresh. The unrelated authenticated student received zero domain events. One timing proxy sample is recorded separately. Earlier browser failures were harness setup/selector issues and are retained in the browser report.

RTA-01 remains open because duplicate/out-of-order events, reconnect recovery, worker/API interruption recovery, broad scoped authorization cases, room changes/swaps, and a meaningful latency distribution were not executed. This single-instance QA run does not establish multi-instance readiness or exactly-once delivery.

The API polls the outbox every 350 ms. This is a local low-volume implementation; production polling should be tuned against database load or moved to a dedicated worker when operational scale requires it.

## Multi-instance deployment

One API instance works without external infrastructure. If API instances are scaled horizontally, configure `REALTIME_REDIS_URL` for the official Socket.IO Redis adapter so room emissions reach sockets connected to other instances. All instances may run the dispatcher safely because database row locks coordinate claims. Reverse proxies must forward `/socket.io/` WebSocket upgrades and retain the same-origin session/API routing. Neither Redis nor reverse-proxy production configuration has been verified in this workspace.

## Scope

Reservation confirmation, cancellation and hold creation currently publish realtime events. Other domain event names are part of the typed registry, but require their owning workflows to add an outbox write before being considered live. They are not represented as implemented here.
