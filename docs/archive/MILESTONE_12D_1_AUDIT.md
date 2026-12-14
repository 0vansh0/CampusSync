# Milestone 12D.1 audit

**Assessment: B. PARTIAL — INFRASTRUCTURE PREPARED BUT REQUIRED RUNTIME EVIDENCE REMAINS INCOMPLETE.**

## Gate and baseline

The 12C.8 decision allows controlled isolated staging infrastructure preparation only. It explicitly does not clear application exposure; AUTHZ-01 and DEP-01 remain open, and public launch, real records and institutional pilot are not authorized. Audited source HEAD: `f259c5a`; the working tree was already substantially dirty before this milestone, so this commit alone does not identify the full source baseline. The 12C.8 report recorded limited RAM and did not run its root gates.

At 12D.1 inspection, Windows reported 7,698,792 KiB total and 702,528 KiB free RAM; Docker reported 3,756,810,240 bytes and 12 CPUs. Node v24.17.0, npm 12.2.1, Docker 29.9.3. `npm test` passed 17 files / 74 tests; `npm run lint` exited 0 with four existing large-file warnings. `npm run typecheck` and `npm run build` both stopped before TypeScript/workspace tasks at Prisma generation with Windows `EPERM` renaming the query-engine DLL. Neither image build nor container startup was attempted. Both Compose files pass `docker compose config --quiet`, scoped ESLint on modified API files exits 0, and `git diff --check` exits 0 with line-ending warnings.

## Implemented, not runtime verified

- Added multi-stage API and web Dockerfiles and build-context exclusions.
- Added isolated staging and inactive production-oriented Compose templates, distinct named volumes, private networks, loopback-only web ports, configurable resource caps and health checks.
- Added file-mounted environment secrets and separate PostgreSQL bootstrap, application and migration roles; one-shot deployment migration uses `prisma migrate deploy`.
- Added `WorkerHeartbeat` schema/migration and a singleton PostgreSQL worker lease. External production mode assigns immersion scheduled jobs and communication outbox processing to the worker; development retains embedded loops to preserve `npm run dev`.
- Kept realtime outbox publication in the API because Socket.IO is process-local.
- Added API liveness/readiness and worker liveness/readiness endpoints plus graceful signal handling.

No runtime heartbeat, lease exclusion/recovery, DB migration, image size, image secret scan, browser smoke, booking propagation or worker restart result is claimed. See `CONTAINER_SMOKE_TEST_REPORT.md`.

## Changed files

Infrastructure/source: `.dockerignore`, `.env.staging.example`, `.env.production.example`, `.gitignore`, `apps/api/Dockerfile`, `apps/api/prisma/container-init/Dockerfile`, `apps/api/prisma/container-init/create-roles.sh`, `apps/api/prisma/migrations/20261211120000_background_worker_heartbeat/migration.sql`, `apps/api/prisma/schema.prisma`, `apps/api/src/app.ts`, `apps/api/src/config/env.ts`, `apps/api/src/modules/workspace.ts`, `apps/api/src/server.ts`, `apps/api/src/worker.ts`, `apps/web/Dockerfile`, `apps/web/nginx/default.conf`, `apps/web/nginx/staging.conf`, `docker-compose.staging.yml`, `docker-compose.production.yml`, `scripts/container-migrate.sh`.

Documentation: `PRODUCTION_ARCHITECTURE.md`, `CONTAINER_DEPLOYMENT_GUIDE.md`, `WORKER_ARCHITECTURE.md`, `WORKER_HEALTH_AND_RECOVERY.md`, `ENVIRONMENT_CONFIGURATION.md`, `CONTAINER_SECURITY_AUDIT.md`, `CONTAINER_SMOKE_TEST_REPORT.md`, `MILESTONE_12D_1_AUDIT.md`, and `RELEASE_BLOCKERS.md`.

## Remaining conditions

Runtime build/start/migration/health, worker restart/lease recovery, regression suites and containerized synthetic booking/realtime smoke remain unverified. The available memory is insufficient to justify starting the multi-container stack now. Container security scan and image digest pinning remain incomplete. No pre-existing release blocker is closed. Staging exposure remains conditional; public deployment remains unauthorized.

## 12D.1B follow-up — 2026-12-11

Windows EPERM root cause was isolated to the running API child (PID 4304), which loaded the exact locked Prisma query-engine DLL; its watch parent was PID 8216. Stopping only those API processes allowed Prisma Client generation to succeed. Root typecheck, lint, tests and production build then passed. Details and actual command outcomes are in `PRISMA_WINDOWS_BUILD_FIX.md` and `CONTAINER_SMOKE_TEST_REPORT.md`.

Container builds and startup were still not attempted: the latest resource sample was ~0.88 GiB free RAM, Docker's configured memory was ~3.5 GiB, and the current Docker daemon also held the existing development database container. No existing container, image, volume or build cache was removed. Staging Compose now derives project, network and named-volume identities from a required unique `STAGING_RUN_ID`; the generated config resolves these names correctly. This is configuration validation, not database isolation runtime evidence.

Current assessment remains **B. PARTIAL — BUILDS OR CONFIGURATION VERIFIED BUT REQUIRED RUNTIME EVIDENCE INCOMPLETE.** Root application builds are verified; Docker images, migration, database roles, service health, lease takeover, stale-worker safety and synthetic browser workflows are not. AUTHZ-01 and DEP-01 remain open; staging application exposure remains conditional. See `MILESTONE_12D_1B_AUDIT.md`.
