# Milestone 12E.2 audit — Monitoring & Observability

## Assessment

**B — PARTIAL.** Privacy-conscious local instrumentation, protected diagnostics and regression tests are implemented. Unit, lint and typecheck gates passed. The production build and live API/PostgreSQL/worker/Socket.IO monitoring were not verified. No monitoring vendor, log sink or alert delivery is configured.

## Implementation

- Added JSON logger, request ID / AsyncLocalStorage correlation, safe HTTP completion/error logs and request ID response header.
- Added bounded route/status/duration, process CPU/RSS/heap/event-loop, Prisma query/error, assistant outcome, worker-cycle and realtime/outbox metrics.
- Added admin-only `GET /api/ops/observability` with rate limiting, no-store response, bounded aggregate DB query, connection/lock/deadlock counts, heartbeat/backlog metrics and configurable diagnostic warnings.
- Kept public liveness dependency independent and readiness response generic/bounded. Worker health remains on its internal health server.
- Added configurable log-level/alert thresholds and bounded Docker log rotation in staging/production Compose templates; service port boundaries were not expanded.
- Assistant remains rule-based/live-data guide; AI provider status is `NOT_CONFIGURED`. No prompt or provider claims/metrics were invented.
- Added six tests covering redaction/log injection, request-ID creation/propagation, route-template labels, cardinality caps, assistant/realtime/job metrics, unauthenticated diagnostics denial and liveness/readiness separation.

## Verification evidence

Source revision before these changes: `f259c5a15e43e825905cb096b03111136446806e`; the worktree was already substantially dirty. The tested source state includes this milestone's edits and is not identified by `HEAD` alone.

| Command | Result |
|---|---|
| `npx vitest run tests/observability.test.ts --maxWorkers=1 --pool=threads` | PASS — 1 file, 6 tests. Earlier attempt with unsupported `--minWorkers=1` exited 1; first test execution found and fixed a route-series overflow (1 failed, 4 passed). Final focused rerun passed 6/6. |
| `npm run lint` | PASS — exit 0; four existing max-lines warnings in dashboard/admin/portals/student-accommodation files. |
| `npm run typecheck` | PASS — exit 0; Prisma generation skipped because schema fingerprint was current; API and web TypeScript checks reached completion. |
| `npm test -- --maxWorkers=1 --pool=threads` | PASS — 19 files, 85 tests. |
| `npm run build` | NOT RUN — host had 0.57 GiB free RAM at the final pre-build check; no adequate remote Linux runner was available. |
| Live PostgreSQL/API/worker/realtime test | NOT RUN — no disposable runtime started. |
| `docker compose --env-file .env.staging.example -f docker-compose.staging.yml config --quiet` | PASS — exit 0; configuration rendering only, no services started. |
| `docker compose --env-file .env.production.example -f docker-compose.production.yml config --quiet` | PASS — exit 0; configuration rendering only, no services started. |
| `git diff --check` | PASS — exit 0; Git emitted pre-existing LF/CRLF working-copy notices. |

The host check showed 7.34 GiB total and 0.57 GiB free before the build decision (later resource check showed 0.59 GiB free). No database, Docker stack, external provider, or persistent service was used. CI was not triggered remotely.

## Files changed for this milestone

API instrumentation: `apps/api/src/modules/observability/logger.ts`, `apps/api/src/modules/observability/metrics.ts`, `apps/api/src/middleware/observability.ts`, `apps/api/src/middleware/errors.ts`, `apps/api/src/middleware/request-profiler.ts`, `apps/api/src/app.ts`, `apps/api/src/server.ts`, `apps/api/src/worker.ts`, `apps/api/src/modules/realtime/server.ts`, `apps/api/src/modules/assistant/router.ts`, and `apps/api/src/config/env.ts`. Tests: `tests/observability.test.ts` and the root `package.json` test command. Runtime config: `.env.staging.example`, `.env.production.example`, `docker-compose.staging.yml`, and `docker-compose.production.yml`. Documentation: the nine supporting reports listed below plus `docs/RELEASE_BLOCKERS.md`. The worktree already contained numerous unrelated uncommitted changes before this milestone; no unrelated changes were reset or discarded.

## Remaining limitations

Metrics are process-local, bounded, and reset on restart. Prisma pool acquisition wait is not exposed. Percentiles require 20 observations. Realtime publish counters do not confirm client receipt. Client reconnect attempts are not observable server-side. No durable alert history, external alert delivery, monitoring vendor, retention sink, or production SLO exists. Worker lease correctness, admin-route access in deployed proxy topology, database permissions and runtime health remain unverified.

AUTHZ-01, DEP-01, LOAD-01, CONTAINER-01, DR-01 and all unrelated release blockers remain as previously registered. No release blocker was closed.
