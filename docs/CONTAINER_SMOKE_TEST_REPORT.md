# Container smoke test report (12D.1)

## Current result — 12D.1B recheck

**Root gates are restored; container runtime remains unverified.** No image was built and no staging service was started. At the final inspection Windows reported 7,698,792 KiB total / 632,760 KiB free RAM (~0.60 GiB); Docker memory was 3,756,810,240 bytes and 12 CPUs. `E:` had 59,569,819,648 bytes free (~55.5 GiB). The only running container was the pre-existing `campussync-db-1` development database (about 49.5 MiB at inspection). It was not changed. Other pre-existing exited QA/application containers and volumes were not removed.

The Prisma error was traced to the exact Windows DLL loaded by CampusSync API PID 4304 and its watch parent PID 8216. Those two API processes were stopped; then `npm run db:generate` succeeded. Root typecheck, lint, unit tests and build subsequently passed (commands and outcomes below). The API image build, web image build, migration, health/worker, role, browser, booking and recovery checks remain NOT RUN. The specific root-cause and reports are in `PRISMA_WINDOWS_BUILD_FIX.md` and `CONTAINER_BUILD_REPORT.md`.

## Commands and results

- `npm run db:generate` — exit 0; Prisma Client v6.19.3 generated.
- `npm run typecheck` — exit 0; API and web workspace checks completed.
- `npm run lint` — exit 0; 0 errors, 4 existing max-lines warnings.
- `npm test` — exit 0; 17 files, 74 tests passed.
- `npm run build` — exit 0; API TypeScript compilation and Vite production build completed (2,268 modules transformed).
- `docker compose --env-file .env.staging.example -f docker-compose.staging.yml config --format json` — exit 0; resolves a run-specific project/network/volume name.
- `docker compose --env-file .env.production.example -f docker-compose.production.yml config --quiet` — exit 0.
- `git diff --check` — exit 0; Git printed only working-tree line-ending warnings.
- `docker scout version` — Docker Scout CLI v1.28.0 available; scan not run because images were not built. Trivy/Grype were not found.

Web build output contains `sw.js`, `offline.html`, `manifest.webmanifest` and icons. This verifies build artifacts exist, not runtime content type, registration, control or offline operation.

## Runtime checks required later

Because host memory remains under 1 GiB free and AUTHZ-01 / DEP-01 remain open, do not start the full stack or staging application workflow here. Use `CONTAINER_BUILD_REPORT.md` for the isolated Linux build procedure. Only after the staging exposure gate and explicit authorization allow it, perform role/migration, health, worker lease and synthetic workflow checks using a fresh `STAGING_RUN_ID`; preserve the existing dev and QA resources. Keep external delivery disabled.
