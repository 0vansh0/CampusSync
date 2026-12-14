# Rollback runbook

This is an application-image rollback procedure for an isolated staging Compose project. Do not run it against an unverified project or use `down -v`.

## 1. Verify the target and previous images

```sh
docker compose --env-file .env.staging -p "$STAGING_PROJECT" ps
docker image inspect "campussync-api:$LAST_GOOD_TAG" "campussync-web:$LAST_GOOD_TAG" --format '{{.Id}} {{.Size}}'
```

Confirm the run ID, database identity, previous image digests, migration state, and incident approval. Preserve current logs and DB reconciliation evidence.

## 2. Roll back application containers

Set `IMAGE_TAG` in the private `.env.staging` to the reviewed, locally available last-known-good tag, then recreate only application services:

```sh
docker compose --env-file .env.staging -p "$STAGING_PROJECT" up -d --no-deps api worker web
docker compose --env-file .env.staging -p "$STAGING_PROJECT" ps
curl --fail --silent --show-error --cacert "$STAGING_CA" https://localhost:8443/api/health/ready
```

Check worker heartbeat/lease, Socket.IO reconnect behavior, and committed bookings. Keep the database and volumes running.

## 3. Database migration recovery

CampusSync uses `prisma migrate deploy`; there is no automatic schema-down workflow. Prefer rolling the application back only when the deployed migration is backward-compatible. Inspect the exact migration SQL and `npx prisma migrate status` against the authorized target before any migration action.

Never apply guessed reverse SQL or `prisma migrate reset`. `prisma migrate resolve --rolled-back <migration>` is allowed only after the migration owner verifies that its SQL did not commit and records the evidence; it changes migration metadata and does not reverse data/schema changes. If the migration committed incompatibly, keep writes fenced and use a reviewed forward fix or restore to a **new isolated database** under the disaster-recovery process. Do not replace the active database automatically.
