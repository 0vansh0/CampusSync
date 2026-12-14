# Milestone 11B audit — communication system

## Scope verified

Inspected current notification/announcement Prisma models, notification creation paths, student notification APIs, announcement scheduling, the immersion scheduler, API configuration, and prior notification and Milestone 9H documentation.

## Findings and changes

| Area | Prior state | Current change | Status |
|---|---|---|---|
| In-app notifications | Recipient-scoped table, unique event/user/key, read/unread APIs | Preserved; read acknowledgement now updates per-channel delivery tracking atomically | Implemented; source/build verified |
| Event durability | Domain notices are inserted in existing domain transactions; there was no channel delivery ledger | PostgreSQL insert trigger creates channel delivery records atomically with each notification; historical notices backfilled | Implemented and migration applied locally |
| Delivery tracking | No provider-level status model | Added provider ID, queued/sent/delivered/read/failed/suppressed states, attempt metadata and indexes | Implemented; local migration applied |
| Preferences and consent | No server-side preference/consent model | Added account-scoped preference endpoint; external opt-in requires verified contact and consent; opt-out suppresses queued deliveries | Implemented in source/schema; contact verification remains absent |
| Queue processing | Scheduled jobs did not include external delivery processing | Added `SKIP LOCKED` delivery claims, provider injection point, bounded retry and explicit suppression when no provider is registered | Implemented in source; no provider integration test |
| Email/SMS/WhatsApp live delivery | No providers, credentials, or contact verification workflow were present | No live provider is enabled and no external delivery success is claimed | Not implemented / blocked on configuration and approval |
| Announcements | Existing event/batch targeting and scheduled publication | Preserved without widening audiences | Existing implementation retained |

## Root cause and limits

The application had only an in-app notification store; there were no external provider adapters, delivery ledger, server-side channel preferences, or verified contact consent fields. The environment configuration contains no external communication provider setup. There is also no contact verification flow. Consequently, external channels are deliberately fail-closed and cannot deliver yet.

## Changed files

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261207120000_communication_delivery_foundation/migration.sql`
- `apps/api/prisma/migrations/20261207130000_backfill_notification_delivery/migration.sql`
- `apps/api/src/modules/communication/dispatcher.ts`
- `apps/api/src/modules/immersion/router.ts`
- `apps/api/src/modules/workspace.ts`
- `apps/api/src/server.ts`
- `docs/COMMUNICATION_DELIVERY.md`
- `docs/MILESTONE_11B_AUDIT.md`

## Verification evidence

- Repository source inspection: completed.
- Prisma schema validation: passed.
- Prisma client generation: first attempt returned Windows `EPERM` while renaming the query-engine DLL because API processes were running; the generated client subsequently contained the added models and API TypeScript checks passed.
- API typecheck: `npm run typecheck -w @campussync/api` exited 0.
- API production build: `npm run build -w @campussync/api` exited 0.
- Database identity: local Docker Compose PostgreSQL database `campussync`, PostgreSQL 16.16, `NODE_ENV=development`, bound through the repository's local `campussync-db-1` service.
- Prisma migrations: both additive migrations applied; `prisma migrate status` reported schema up to date.
- No database reset or record deletion was run.
- Provider sandbox, delivery webhooks, browser preference UX, accessibility, and external delivery tests: not verified; no provider credentials or verification workflow are configured.

## Release decision

The in-app path remains the only verified usable channel. The added delivery foundation is not production-ready for real messaging until provider adapters, verified contact workflows, channel consent UX, approved templates, signed delivery webhook handling, and end-to-end tests are completed. Do not describe email, SMS, or WhatsApp as active.
