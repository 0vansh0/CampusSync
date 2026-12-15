# CampusSync production deployment runbook

**Status:** operational draft. This document is not deployment authorization. Public production, real institutional data, and the pilot remain blocked by the current release register. Do not execute the production Compose commands until the release owner has approved the target, source revision, images, secrets, rollback plan, and maintenance window.

## 1. Required environment and secrets

Use a private deployment host with Docker Engine/Compose, capacity sized from the approved load profile, a restricted operator account, and an externally managed HTTPS reverse proxy/domain. Copy `.env.production.example` to the ignored `.env.production`; never commit either the populated file or secret files. Set `APP_ORIGIN` to the exact HTTPS application origin. Replace the example database and role names with the approved values.

Required file-backed secret paths in `.env.production`:

- `POSTGRES_BOOTSTRAP_PASSWORD_FILE`
- `APP_DB_PASSWORD_FILE`
- `MIGRATOR_DB_PASSWORD_FILE`
- `DATABASE_URL_FILE` (app role)
- `DATABASE_MIGRATOR_URL_FILE` (migration role)
- `ACCESS_TOKEN_SECRET_FILE` (at least 32 characters of cryptographically random material)

The URL files must target the Compose database service and configured database using the corresponding restricted role. Do not put passwords in shell arguments, commit the secret files, reuse credentials between roles/environments, or use the demo seed in production. Configure `PRODUCTION_WEB_BIND`, `PRODUCTION_WEB_PORT`, database/resource limits, `LOG_LEVEL`, and `OBSERVABILITY_*` thresholds for the approved host. Choose and review an immutable `IMAGE_TAG`/image reference before deployment; the template's `review-required` default is intentionally not a release image.

Optional outbound email/SMS/WhatsApp/push and LLM credentials are not required to start the core services and must remain disabled until their providers, consent behavior, privacy terms, and delivery tests are separately approved.

## 2. Preflight and database migration

1. Confirm the host, DNS, TLS termination, firewall, outbound egress policy, backup destination, and source/image provenance are approved. Keep the web bind loopback-only behind the separately managed reverse proxy unless the approved topology explicitly requires otherwise.
2. Verify every secret file exists and is access-restricted without printing file contents. Validate configuration without starting services:

   ```sh
   docker compose --env-file .env.production -f docker-compose.production.yml config --quiet
   ```

3. The PostgreSQL entrypoint creates separate bootstrap, app, and migrator roles. The one-shot `migrate` service runs `prisma migrate deploy` using `DATABASE_MIGRATOR_URL_FILE`; it does not seed or reset data. Review pending migrations and recovery point before applying them.

   ```sh
   docker compose --env-file .env.production -f docker-compose.production.yml up -d db
   docker compose --env-file .env.production -f docker-compose.production.yml up -d migrate
   docker compose --env-file .env.production -f docker-compose.production.yml ps
   ```

   Confirm `db` is healthy and `migrate` exited successfully before starting application services.

4. **Initial admin/institute bootstrap is not implemented as a production-safe command.** `npm run db:seed` creates synthetic demo data and is not a production bootstrap. Do not run it against production. Obtain an approved, audited administrator/institute provisioning procedure before go-live; this remains a deployment blocker.

## 3. Start API, worker, and web

Only after the prior release and bootstrap gates pass, start the independent worker, API, and web service:

```sh
docker compose --env-file .env.production -f docker-compose.production.yml up -d worker api web
docker compose --env-file .env.production -f docker-compose.production.yml ps
```

The production template sets `NODE_ENV=production`, requires external worker mode, and makes API readiness depend on a healthy worker. The API and worker use the app database URL; only the migration service receives the migrator URL. Verify that no bootstrap credential is mounted in API or worker. The external reverse proxy must preserve the configured origin and forward HTTPS safely; do not broaden CORS or disable TLS verification to make checks pass.

## 4. Health checks and operations

From an authorized host/network path, verify:

```sh
curl --fail --silent --show-error https://YOUR_APPROVED_HOST/api/health/live
curl --fail --silent --show-error https://YOUR_APPROVED_HOST/api/health/ready
```

Also verify the Compose health state for `db`, `worker`, `api`, and `web`, plus worker heartbeat/lease and outbox/job health through the restricted operational interface. A successful liveness response does not prove database or worker readiness. Do not expose internal metrics or worker health ports publicly.

## 5. DR-01 backups

Schedule the guarded backup workflow on an approved private operator host using the exact production database identity, dedicated least-privilege backup role, protected `PGPASSFILE`, approved off-host destination, reviewed age recipient, signing key, and quiesced attachment directory. Follow [`DATABASE_BACKUP_GUIDE.md`](DATABASE_BACKUP_GUIDE.md) and [`DATABASE_RESTORE_GUIDE.md`](DATABASE_RESTORE_GUIDE.md); do not copy example keys or placeholder recipient values. Run a separately approved restore/reconciliation drill into a new recovery database on the retention schedule. Record archive/signature verification, attachment consistency, reconciliation, RPO, and RTO. Logical dumps do not establish PITR.

**Current evidence:** this repository's `docs/drills/backup-restore-drill-01.md` says **NOT RUN**. DR-01 remains open; no production backup schedule or restore capability is claimed as operational.

## Deployment gate

As of this runbook revision, production image build/inspection and runtime, worker lease/recovery, full authorization, dependency remediation, transaction/load, and DR-01 evidence are incomplete. This document records intended operator steps only and grants no staging or production approval.
