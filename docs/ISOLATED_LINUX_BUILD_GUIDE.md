# Isolated Linux build and private staging guide — 12D.2

This procedure is for a later authorized Linux build host/CI runner. It stops before public deployment. It has not been executed as part of 12D.2.

## A. Source-only validation

Use a reviewed portable source snapshot. Inspect tracked **and untracked** manifests; exclude `.env*` with real values, `.secrets`, `node_modules`, private student files, DB dumps, QA traces/screenshots, backups, and `.git` when unnecessary. Verify the snapshot contents and checksum before transfer; do not upload externally without explicit authorization.

```sh
node --version
npm --version
npm ci
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run build
```

## B. Image builds (no services started)

```sh
docker build --pull=false -f apps/api/Dockerfile -t campussync-api:<reviewed-tag> .
docker build --pull=false -f apps/web/Dockerfile -t campussync-web:<reviewed-tag> .
```

Record source manifest/checksum, builder version, base image digests, image IDs and sizes. Inspect image layers and generate SBOM/scan with an available approved scanner. Pin reviewed base images by digest before a release build. The commands above do not mean the scans have passed.

## C. Private synthetic runtime

Only after written authorization and AUTHZ-01/DEP-01 gate review: create a unique `STAGING_RUN_ID`, isolated secret files, local trusted test certificate, and unique Compose project/volumes. Parse configuration before starting services:

```sh
docker compose --env-file .env.staging -f docker-compose.staging.yml config --quiet
docker compose --env-file .env.staging -f docker-compose.staging.yml build --no-cache
```

Then follow the separately reviewed startup, migration, role-verification, network, worker, synthetic browser and cleanup plan. Never run `down -v` unless the project and all volume names are positively verified as this run's disposable resources. Preserve test evidence before cleanup.

## D. Public deployment

Not included in this procedure. Requires separate release authorization, domain/TLS/secret-manager/network review, production change control, verified backups/recovery, institutional approval, and closure of applicable blockers. Do not run deployment commands from this guide.
