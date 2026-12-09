# Historical architecture notes — superseded

> This document preserves implementation notes from earlier milestones. It is not the current product policy or a release certification. For the current source boundaries, QA isolation, known gaps, and verified caveats, use [the publication architecture](ARCHITECTURE.md). In particular, the historical roommate-group sections describe schema/routes still present in source; they must not be taken as approval to offer collective group booking.

# CampusSync architecture

CampusSync is an independent student-developed prototype for immersion accommodation coordination. It is not an authorized IIT Patna platform. All seed and QA data must be synthetic.

## Runtime shape

```mermaid
flowchart TB
  subgraph Browser
    Student[Student portal]
    Admin[Administration portal]
    Staff[Staff portal]
    Query[TanStack Query and feature state]
    SW[Static shell and restricted offline support]
  end
  Student --> Query
  Admin --> Query
  Staff --> Query
  Query -->|HTTP| API[Express API]
  Student <-->|Socket.IO events| API
  Admin <-->|Socket.IO events| API
  Staff <-->|Socket.IO events| API
  API --> Auth[Authentication and permission checks]
  API --> Domain[Academic, inventory, reservation, and operations modules]
  Domain --> Prisma[Prisma]
  Prisma --> PG[(PostgreSQL)]
  Domain --> Outbox[Transactional outbox]
  Outbox --> API
```

## Source boundaries

- `apps/web`: Vite/React application, public pages, student/admin/staff routes, feature modules, shared UI, and service-worker assets.
- `apps/api`: Express API, authentication and authorization middleware, domain services, workers, Prisma schema, and migrations.
- `packages/shared`: shared response and role types.
- `packages/validation`: shared request validation schemas.
- `tests`: Vitest unit and database integration tests; Playwright/axe browser tests live under `tests/a11y`.
- `scripts`: guarded QA orchestration and source-only package generation.

## Data and security boundaries

PostgreSQL is authoritative for identity, academic eligibility, hostel hierarchy, inventory claims, reservations, physical occupancy, staff operations, notifications, and audit records. Frontend state is not authorization and does not establish live inventory. The API must recheck permissions and consequential business rules.

Prisma migrations are versioned under `apps/api/prisma/migrations`. QA uses the isolated `campussync_qa` database, separate Compose project/volume, dedicated user and ports. The QA command wrapper verifies a fixed local identity before database mutation. Never point it to an institutional or primary database.

Booking claims use database constraints and transactional service logic. Domain event/outbox records are persisted as part of authoritative writes where implemented; realtime messages are a refresh signal and not the source of truth. Socket subscriptions must remain permission-scoped.

## Current implementation caveats

- Source contains historical `RoommateGroup` models and routes. Their compatibility with the current individual-booking policy must be resolved before external demonstrations.
- Offline pass vault and complete revocation synchronization are documented as incomplete. Offline state cannot authorize booking, admission, departure, or key custody.
- Cross-portal event behavior and operational workflows require current authenticated QA evidence; presence of a route or module is not proof of end-to-end correctness.
- Compose images in the landing UI reference IIT Patna sourced images. Reuse permission is unconfirmed; the image binaries are excluded from publication until resolved.
- Older documents may describe earlier architecture. Prefer current code, current tests, and the latest audit reports; update stale milestone documents before making release claims.

See [API docs](api.md), [database notes](database.md), [QA isolation](QA_DATABASE_ISOLATION.md), and [release blockers](FRONTEND_RELEASE_BLOCKERS.md).
