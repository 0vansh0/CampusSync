# Container build report — 12D.1B

## Result

**Image builds not attempted.** At the final resource check Windows had 7,698,792 KiB RAM total and 632,760 KiB free (~0.60 GiB). Docker Desktop was configured with 3,756,810,240 bytes and 12 CPUs. `E:` had 59,569,819,648 bytes free (~55.5 GiB), so disk space was not the limiting factor. Docker had one active container, the existing `campussync-db-1` development database (about 49.5 MiB observed); seven other containers were exited. No containers, images, volumes or build cache were removed.

The image builds require Linux-target dependencies and `npm ci`; with less than 1 GiB host memory free, starting sequential builds risked host pressure and interruption of the existing dev environment. No API/web image ID, image size, Linux Prisma engine, Nginx runtime identity, SBOM or image vulnerability result exists. Docker Scout CLI v1.28.0 is installed; Trivy and Grype were not found. No scanner ran because no new images were built.

## Root checks completed on Windows

| Command | Result |
|---|---|
| `npm run db:generate` | Exit 0; Prisma Client 6.19.3 generated after stopping the identified API DLL holder |
| `npm run typecheck` | Exit 0; API and web workspace typechecks reached and completed |
| `npm run lint` | Exit 0; 0 errors, 4 existing max-lines warnings |
| `npm test` | Exit 0; 17 files, 74 tests passed |
| `npm run build` | Exit 0; API TypeScript compilation and Vite production build completed; Vite reported 2,268 modules transformed |

Production web build output contains `sw.js` (3,573 bytes), `offline.html` (4,353 bytes), `manifest.webmanifest` (427 bytes), and icons. This verifies generated files exist only; the Nginx image content-type, browser control and offline behavior were not runtime-tested here.

## Portable Linux build procedure

Run from an isolated Linux x86_64 Docker host with at least 4 GiB free Docker memory and 10 GiB free disk as a conservative build prerequisite; keep the build sequential. These are local smoke-build assumptions, not production sizing. Export the exact dirty worktree as a source snapshot, excluding `.env*`, `.secrets`, `node_modules`, local databases, QA artifacts and private data. Verify its recorded manifest/checksums before building. From the snapshot root:

```sh
docker build --pull -f apps/api/Dockerfile -t campussync-api:12d1b .
docker image inspect campussync-api:12d1b --format '{{.Id}} {{.Size}} {{.Config.User}}'
docker build --pull -f apps/web/Dockerfile -t campussync-web:12d1b .
docker image inspect campussync-web:12d1b --format '{{.Id}} {{.Size}} {{.Config.User}}'
docker scout cves local://campussync-api:12d1b
docker scout cves local://campussync-web:12d1b
```

Record exit codes and exact image IDs/sizes. Do not run `up` as part of image-build validation. Starting services and staging application workflows remain separately gated by `STAGING_READINESS_DECISION.md` and security-owner authorization. This procedure was not executed in this milestone.

For a later authorized isolated synthetic staging runtime, copy `.env.staging.example` to `.env.staging`, replace `STAGING_RUN_ID` with a fresh run ID, create all run-specific secret files and a localhost TLS certificate, then validate and start only after explicit staging-gate approval:

```sh
docker compose --env-file .env.staging -f docker-compose.staging.yml config --quiet
# Only after staging exposure approval and a fresh resource check:
docker compose --env-file .env.staging -f docker-compose.staging.yml up --wait --build -d
docker compose --env-file .env.staging -f docker-compose.staging.yml ps
docker compose --env-file .env.staging -f docker-compose.staging.yml down
```

Never append `-v`; never reuse `STAGING_RUN_ID`; do not start this workflow while AUTHZ-01 / DEP-01 keep the staging gate conditional. Record database identity, migration/role checks, container health and cleanup before retiring a run.
