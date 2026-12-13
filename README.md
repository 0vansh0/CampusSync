<p align="center">
  <img src="apps/web/public/campussync-logo.png" alt="CampusSync" width="420" />
</p>

<p align="center"><strong>Campus immersion accommodation coordination prototype</strong></p>

CampusSync is an independent, student-developed prototype for coordinating campus immersion stays and hostel operations. It is not an officially authorized IIT Patna platform, does not imply institutional endorsement, and must use synthetic data unless an institution separately approves a deployment and data-processing arrangement.

> **Status:** prototype. Some frontend and backend workflows exist, but authenticated end-to-end verification, operational acceptance, privacy approval, asset permissions, and production infrastructure are not complete. Do not use this repository to manage live accommodation or real student records.

## Problem and proposed solution

Immersion programmes need a coordinated way to connect academic eligibility, released accommodation, individual reservations, arrival operations, and issue resolution. CampusSync prototypes role-scoped student, administrator, and staff workflows over a shared API and PostgreSQL model. It is intended for evaluation with isolated synthetic fixtures, not as a substitute for institutional systems or policies.

## Capabilities represented in the repository

- **Student portal:** academic and phase information, accommodation discovery, individual bed holds and reservations, arrival details, roommate coordination, support, and pass views.
- **Administrator portal:** academic and immersion setup, hostel inventory, release configuration, student and reservation operations, reporting, maintenance, and communication workspaces.
- **Staff portal:** assignment-scoped arrival, pass verification, admission, key custody, checkout, housekeeping, inspection, and maintenance workflows.
- **Accommodation eligibility:** server-side academic and hostel-category checks are present in the API. Hostel classifications and inventory must be verified by an authorized institution before use.
- **Reservations:** individual student booking uses database-backed claims and PostgreSQL constraints. The source also contains historical `RoommateGroup`/group-proposal models and routes; their status must be reconciled with the current individual-booking policy before any public demonstration. This README does not advertise collective booking.
- **Coordination and operations:** roommate invitations, waitlist, room changes/swaps, maintenance, turnover, and support modules are represented in source; see the audit documents for verification gaps.
- **Realtime and PWA:** Socket.IO, service-worker, and offline-operation foundations exist. Cross-portal delivery, private cache safety, and offline-pass behavior are not claimed complete without current test evidence.

The source seed and screenshots contain synthetic examples. Names, dates, rooms, hostel categories, and counts are not verified institutional records.

## Technology

- React, TypeScript, Vite, Tailwind CSS, TanStack Query, React Router, Zustand, and Socket.IO client
- Node.js / Express, TypeScript, Prisma ORM, PostgreSQL, and Socket.IO
- Vitest, Playwright, and axe-core
- Docker Compose for local PostgreSQL and an isolated QA PostgreSQL service

## Architecture

```mermaid
flowchart LR
  Browser[React student / admin / staff portals] -->|HTTP + Socket.IO| API[Express API]
  API --> Auth[Authentication and authorization]
  API --> Domain[Academic, inventory, booking, operations]
  Domain --> Prisma[Prisma data access]
  Prisma --> DB[(PostgreSQL)]
  Domain --> Outbox[Transactional event outbox]
  Outbox --> Realtime[Authorized realtime delivery]
  Browser --> PWA[Static shell and restricted offline storage]
```

PostgreSQL is the authoritative record store. Reservation claims, history, and relevant outbox events are written through backend transactions; UI availability is informational. See [architecture](docs/ARCHITECTURE.md), [database notes](docs/database.md), and [API reference](docs/api.md).

## Database overview

The Prisma schema models identity, institutes, academic programmes and phases, hostel hierarchy, rooms/beds, reservations and holds, arrival/pass records, physical occupancy, key custody, support/maintenance, communications, audit history, and real-time outbox events. Migrations are in `apps/api/prisma/migrations`. Use migrations against a database explicitly created for local development or QA; never point test commands at institutional data.

## Repository layout

```text
apps/api/       Express API, Prisma schema/migrations, workers and domain modules
apps/web/       React portals, routes, shared UI and public assets
packages/       Shared types and validation
scripts/        QA safety, source packaging and developer utilities
tests/          Unit, integration and browser tests
docs/           Architecture, operations, security and milestone audits
.github/        CI workflows
```

## Local development

Requirements: Node.js `>=22.12`, npm, Docker Desktop / Docker Compose, and Git. On Windows, use PowerShell. Commands below use only local synthetic data.

1. Copy `.env.example` to `.env` and replace the clearly marked local placeholders with unique random values. Keep `.env` private. `DATABASE_URL` must match the local Compose database values.

   ```powershell
   Copy-Item .env.example .env
   ```

2. Install packages, start PostgreSQL, generate Prisma Client, apply migrations, and optionally load synthetic fixtures:

   ```sh
   npm ci
   docker compose up -d --wait db
   npm run db:generate
   npm run db:migrate
   # Optional: only in a disposable local development database
   npm run db:seed
   npm run dev
   ```

3. Open the local web app at `http://localhost:5173`. The local API health route is `http://127.0.0.1:3001/api/health`.

Compose intentionally has no built-in database password. It fails until `.env` provides `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`, and `POSTGRES_PORT`. Do not use the local setup for real students. See [local development guide](docs/LOCAL_DEVELOPMENT.md) and [authentication troubleshooting](docs/authentication-troubleshooting.md).

## Isolated QA environment

QA uses a separate Compose project, database name/role/volume, API and web ports, and generated credentials. It does not use the root `campussync` database. Start with:

```sh
npm ci
npm run qa:init
npm run qa:start
npm run qa:status
npm run qa:generate
npm run qa:migrate
npm run qa:seed
```

Run `npm run qa:stop` to stop only the QA database container while retaining its volume. Do not use `docker compose down -v`. Setup and safety details: [QA environment](docs/QA_ENVIRONMENT_SETUP.md) and [database isolation](docs/QA_DATABASE_ISOLATION.md).

## Checks and tests

```sh
npm run typecheck
npm run lint
npm test
npm run build
npm run qa:test:integration
npm run qa:test:inventory
npm run qa:test:immersion
npm run qa:test:realtime
npm run qa:test:e2e
npm run qa:test:a11y
```

Database-backed and authenticated browser tests require the isolated QA setup. Review [the latest QA results](docs/QA_INTEGRATION_TEST_RESULTS.md) and [release blockers](docs/FRONTEND_RELEASE_BLOCKERS.md); a command's existence is not evidence that its tests currently pass.

## Known limitations and roadmap

- This is not production-ready or institutionally approved. No hosting, operational acceptance, incident response, or institution-approved data policy is supplied here.
- IIT Patna-sourced campus/hostel photographs and institutional mark have unconfirmed redistribution permission and are retained only in an ignored local review archive. Landing, login and accommodation image references now use synthetic CSS illustrations; verify the production build and source archive before publication. See [asset permissions](docs/asset-permission-register.md).
- Offline Digital Pass vault/revocation and some push/reconciliation work remain incomplete according to the milestone audit.
- Real email, SMS, and WhatsApp credentials/providers are not included. External delivery must remain disabled in development/CI unless an authorized sandbox is configured.
- Cross-portal real-time and physical operations need verified end-to-end tests in isolated QA; see current audit documents.
- Historical group-reservation code is present in the schema/API and requires a policy-alignment decision before any external demo.

Roadmap is verification-led: resolve current release blockers, reconcile legacy group workflows with individual booking policy, confirm asset rights and privacy requirements, then obtain institutional operational approval before considering deployment. Milestone numbering does not imply completion.

## Developer and project information

CampusSync is an independent student-developed prototype. The current checkout does not identify a verified public maintainer contact or contribution license. Do not infer IIT Patna ownership or endorsement. See [contribution guidance](CONTRIBUTING.md), [security reporting](SECURITY.md), and [changelog](CHANGELOG.md).

No open-source license is included. Ownership and third-party asset rights must be reviewed before selecting or applying a license; absent a license, default copyright restrictions apply.
