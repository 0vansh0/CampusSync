# Background worker architecture (12D.1)

## Ownership

| Responsibility | Process | Coordination |
|---|---|---|
| Reservation validation, holds and inventory transaction | API request | Existing synchronous PostgreSQL transactions and constraints |
| Realtime outbox publication to Socket.IO | API | Process-local Socket.IO instance; existing durable outbox records |
| Due immersion scheduled jobs (including logic owned by `dispatchJobs`) | Worker in external mode; API in embedded development mode | Singleton PostgreSQL lease plus existing `inventoryWrite` transaction lock and job idempotency |
| Communication delivery outbox | Worker in external mode; API in embedded development mode | PostgreSQL `FOR UPDATE SKIP LOCKED`, bounded retries; unconfigured external providers remain suppressed |

Production configuration rejects embedded background processing. The existing `npm run dev` workflow keeps the embedded loops, avoiding a local workflow regression. Starting API and worker in production therefore does not intentionally start both scheduler owners.

## Coordination and delivery semantics

`WorkerHeartbeat` contains one `background` lease row. A worker claims an expired lease, renews it every 10 seconds with a 45 second lease, and relinquishes it on graceful shutdown. A duplicate process exits rather than running a second scheduler. A crashed worker becomes replaceable after its lease expires. Job side effects remain governed by each existing job transaction and idempotency rules; delivery is not exactly-once.

The worker does not emit Socket.IO events. The API remains the realtime publisher so a committed event is not marked as delivered by an unrelated in-memory socket server. This design is single API instance and single active background worker; horizontal delivery is unverified.

## Code references

- `apps/api/src/worker.ts`
- `apps/api/src/server.ts`
- `apps/api/src/modules/immersion/service.ts`
- `apps/api/src/modules/communication/dispatcher.ts`
- `apps/api/prisma/schema.prisma` (`WorkerHeartbeat`)
- `apps/api/prisma/migrations/20261211120000_background_worker_heartbeat/migration.sql`
