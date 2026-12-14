# Milestone 12E.3A.2 — Isolated QA Environment Readiness & Execution Plan

**Date:** 2026-12-12  
**Assessment:** **B — PARTIAL.** An Ubuntu 24.04 GitHub Actions execution path is configured, but its private runtime authorization, source snapshot, and assistant-specific test coverage are not verified. No workflow was triggered and no infrastructure was provisioned.

## 1. Scope and safety

This is a read-only environment assessment. It did not start or stop services, run tests, build images, run Prisma generation, connect to a database, trigger Actions, or alter application source. The only created file is this plan. No environment file or secret value was read.

## 2. Repository baseline

- HEAD: `f259c5a15e43e825905cb096b03111136446806e`
- Branch: `main`
- Package manager: npm workspaces, `package-lock.json` lockfile version 3.
- The worktree is substantially dirty: 49 modified tracked files plus numerous untracked files. The student assistant implementation and its migration are in this local worktree; the current commit alone does not identify that source state. No changes were cleaned, stashed, reset, or overwritten.
- Requested report path was confirmed absent before creation.
- Local runtime observed: Node `v24.17.0`, npm `12.2.1`. Repository engine requirement is Node `>=22.12`; CI and Dockerfiles pin Node `24.22.3` and npm `12.2.1`.
- Locked dependency versions: Prisma and `@prisma/client` `6.19.3`; Playwright `1.65.2`.
- QA PostgreSQL image in `docker-compose.qa-run.yml`: `postgres:16-alpine`. The repository's backup workflow uses `postgres:16.16-alpine`.

## 3. Current environment measurements

Read-only inspection on this Windows host found:

| Resource/service | Observed |
| --- | --- |
| Host RAM | 7.34 GiB visible; approximately 0.26 GiB free |
| C: free space | Approximately 0.46 GiB |
| E: free space | Approximately 55.44 GiB |
| Docker Engine | Available; server `29.9.3`; daemon memory approximately 3.50 GiB |
| Existing API | PID 13176, loopback port 3001; its loaded modules include `query_engine-windows.dll.node` |
| Existing Vite process | PID 25384, loopback port 5173; another Vite PID 9576 was also present |
| Existing development PostgreSQL | Container `campussync-db-1`, healthy, bound to `127.0.0.1:5432` |

The current host is unsuitable for additional disposable Docker and browser workloads. No service was stopped. The current API DLL module observation supports the previously reported Windows lock mechanism: while the API process has loaded Prisma's query engine, regeneration may fail when Windows tries to replace that DLL. No external handle tool was available to establish an OS-level exclusive lock beyond the loaded-module observation.

## 4. Environment options

| Option | Evidence and limits | Decision |
| --- | --- | --- |
| A. Dedicated Linux machine/VM | No authorized Linux machine or VM was identified in this read-only inspection. A suitable target needs Ubuntu 24.04 (or compatible Linux), at least 4 GiB free RAM and 10 GiB free disk before the run, Docker Engine plus Compose v2, and private repository/source access. | Suitable fallback only after the owner identifies and authorizes it. Nothing was provisioned. |
| B. Existing hosted CI | Workflows target `ubuntu-24.04`. `disposable-integration.yml` runs the disposable QA runner on manual dispatch, push, or PR. `private-browser-runtime.yml` is manual-only and gated by `private-synthetic-runtime` plus a boolean authorization input. Workflow definitions do not prove repository visibility, protected-environment approval configuration, runner availability, or that the current dirty source is present remotely. No workflow was triggered. | **Recommended candidate**, after authorized source transfer and environment approval. Current readiness is unverified. |
| C. Current Windows host | Only 0.26 GiB RAM and 0.46 GiB C: free; API PID 13176 still has the Prisma DLL loaded; development PostgreSQL and web services are active. | Not suitable now. Reconsider only after the owner independently frees resources and authorizes a maintenance-safe API shutdown. |

### Recommendation

Use the repository's Ubuntu 24.04 hosted runner only after the release owner authorizes the exact private source snapshot and confirms the `private-synthetic-runtime` environment's approval controls. If that environment is unavailable, use an existing owner-authorized Linux host meeting the minimum resource floor. Do not use the current Windows environment for the QA run. This recommendation does not authorize source upload, workflow dispatch, or a staging deployment.

## 5. Existing QA runner architecture and coverage gaps

The current `scripts/qa-run.mjs` and `docker-compose.qa-run.yml` provide:

- A random 12-hex run ID; database and role `campussync_test_<id>`; Compose project `campussync-test-<id>`; generated credentials; free ports from reserved loopback ranges; and a run-specific attachment directory.
- A PostgreSQL service bound to `127.0.0.1` using a dedicated project volume. The runner runs a database identity preflight, deploys committed Prisma migrations, seeds base/immersion/run fixtures, records baseline and final census, disables external delivery, and writes sanitized run artifacts under ignored `.qa-runs/<id>`.
- Cleanup that checks the manifest and run identity, verifies project-labeled volumes/containers, runs Compose down with volumes only for that run's project, verifies no labeled containers/volumes remain, and bounds attachment deletion to `var/qa-runs/<id>`. The `clean` path validates the run ID, manifest, database, role, project, host port, and owner-process state before cleanup. No cleanup command was executed in this milestone.
- Failure handling attempts run-owned cleanup and records a result; interrupted cleanup is documented to preserve the manifest and run env file for an ownership-checked `npm run qa:run:clean -- --id <run-id>` recovery. Never use broad `docker compose down -v` or Docker prune commands.

The runner currently maps `integration` to auth, inventory, immersion and realtime integration test files. It does **not** map a student-assistant PostgreSQL route test. Its `e2e` selector runs the existing Playwright test directory, but repository inspection found no assistant conversation/browser spec. Thus existing suites do not fulfill the 12E.3A.1 assistant authorization and browser requirements. A later authorized verification pass will need narrowly scoped test-only assistant API coverage and an assistant browser spec, then a runner selector or an existing safe invocation that includes those tests. This is test coverage work, not a new assistant capability.

The existing seeded account matrix describes synthetic students and role accounts, but it does not provide durable dedicated student A/student B and cross-institute identity fixtures. Verify the runner-generated fixtures and institute relationships before relying on them for the assistant matrix; do not infer institute separation from two student accounts alone.

## 6. Version and resource prerequisites

### Verified repository pins

- Ubuntu runner: `ubuntu-24.04`.
- Node.js: `24.22.3`.
- npm: `12.2.1`.
- PostgreSQL: `16-alpine` in the disposable Compose runner.
- Prisma / Prisma Client: `6.19.3`.
- Playwright: `1.65.2`.
- Playwright Chromium must be installed for the matching locked Playwright version (with OS dependencies on a dedicated Linux host).
- Docker Compose v2 is required by the runner. The workflow uses the host's Docker service; it does not require nested DinD in the reviewed job.

### Resource floor for this bounded run

Planning minimum, not a measured capacity guarantee: 4 GiB free RAM and 10 GiB free disk before starting. Leave headroom for Docker, PostgreSQL, one API, one web preview, and one browser worker. Use one browser worker (already configured) and a small 8-student synthetic fixture. Do not run load tests, full-stack staging, or other heavy jobs concurrently. If these minimums are not met, stop before creating the run.

## 7. Preparation instructions — hosted Linux candidate

These are instructions for a separately authorized execution; they were not run here.

1. Obtain owner approval for a reviewed private source snapshot containing the dirty 12E.3A implementation and tests. A checkout of HEAD alone is insufficient. Review the transfer manifest for secrets, local records, ignored environment files, `.qa-runs`, test traces, browser storage, backups, private attachments, and institutional assets. Do not send the source to a third party without explicit authorization.
2. Confirm repository privacy, access control, and the `private-synthetic-runtime` GitHub Environment approval policy. The workflow source alone does not prove these settings. Keep workflow permissions at read-only; do not add secrets for this test.
3. On the approved Linux workflow, check out only the reviewed snapshot with checkout credential persistence disabled, use Node 24.22.3 and npm 12.2.1, then run `npm ci`. Do not transfer `.env` or `.env.qa`.
4. Verify Docker/Compose availability and runner resource capacity. The runner generates run-only QA credentials itself; external delivery remains disabled.
5. First run the bounded API/integration selection with a small fixture. Preserve the run ID, baseline/final census, result, and cleanup records. Do not upload `compose.env`, full logs, screenshots, traces, browser profiles, or databases as artifacts.
6. After assistant-specific DB/API tests exist, run those against the same isolated run environment; only then run a dedicated assistant Playwright test against the production preview and disposable API. Review screenshots for personal or secret data before retaining them.
7. Verify cleanup status and artifacts before accepting the run as complete. On any cleanup failure, retain the run manifest and use only its ownership-checked cleanup procedure after confirming no owning QA process remains.

The current manual private browser workflow runs `realtime-browser`, not the assistant browser journey. The disposable integration workflow runs the generic integration and operations suites. Neither existing workflow alone demonstrates assistant verification.

## 8. Preparation instructions — dedicated Linux fallback

Only on an already authorized Linux machine; commands below are setup guidance and were not executed. Use the owner's approved package source and security policy rather than adding repositories blindly.

```sh
# Verify the OS and available resources before installing or running anything.
cat /etc/os-release
free -h
df -h .
docker version
docker compose version
node --version
npm --version

# Select the repository-compatible tool versions with the approved Node manager.
nvm install 24.22.3
nvm use 24.22.3
npm install --global npm@12.2.1

# From the reviewed private source snapshot, do not copy local environment files.
npm ci
DATABASE_URL='postgresql://ci_user:ci_only_not_a_secret@127.0.0.1:5432/campussync_ci?schema=public' npm run db:generate

# Confirm the QA runner's configuration without starting services by reviewing
# scripts/qa-run.mjs and docker-compose.qa-run.yml. Run only after approval.
npm run qa:run -- --suite integration --students 8
```

For browser prerequisites, install Chromium matching the lockfile version using `npx playwright install --with-deps chromium` only on the authorized Linux host. The QA runner's browser suite also builds the web preview, starts run-owned API/web processes, and executes browser tests; the assistant-specific Playwright test does not yet exist.

The QA runner creates its own disposable DB and environment file. Do not supply development `DATABASE_URL`, `.env`, or `.env.qa`. If any external provider or delivery variable is inherited in the host shell, clear it and verify `QA_EXTERNAL_DELIVERY=false` before invoking the runner. Do not echo the environment.

## 9. Prisma DLL unlock procedure — Windows fallback

Do not stop PID 13176 or the API on the user's behalf. When the owner chooses a maintenance window:

1. Save work in the application and ask the owner to stop it through its normal terminal/process supervisor (for example, Ctrl+C in the terminal that launched `npm run dev`). Do not use `Stop-Process` against a guessed Node PID.
2. Verify the API listener has exited: `Get-NetTCPConnection -State Listen -LocalPort 3001` should return no listener. Identify the former API PID from its command line `--import tsx src/server.ts`; do not terminate unrelated Node processes.
3. Verify that PID no longer appears in `Get-CimInstance Win32_Process`, and that `Get-Process -Id <api-pid> -Module` (or Sysinternals Handle, if installed and authorized) no longer shows `query_engine-windows.dll.node`. If still loaded, stop and investigate the exact process; do not rename/delete the DLL manually.
4. Recheck RAM and disk. In the project root run `npm run db:generate`; it uses `scripts/prisma-generate.mjs` and only updates its fingerprint marker after successful generation. Do not run `npm ci` or delete `node_modules` as a first response.
5. Restart the application using the same owner's normal development command (`npm run dev`) and confirm API/web health. This plan does not run these commands.

On Linux, the Windows DLL lock does not apply, but generation still requires the reviewed lockfile-installed dependencies and sufficient free resources.

## 10. Exact next execution sequence for 12E.3A.1

1. Owner approves the execution target, private source transfer, and (for hosted runtime) the GitHub Environment gate. Confirm at least 4 GiB free RAM and 10 GiB free disk; capture OS/runner, Node, npm, Docker, and Compose versions.
2. Transfer/check out only the approved source snapshot; record HEAD plus dirty-tree manifest and checksum. Confirm no `.env`, `.env.qa`, personal records, private files, or unrelated QA artifacts are present.
3. Run `npm ci`, then `npm run db:generate` on Linux. Record exact exit codes. Validate the Prisma schema and inspect migration `20261212100000_assistant_conversations/migration.sql` against the schema before any DB run.
4. Add/review the missing narrowly scoped assistant API integration coverage and browser spec, without changing assistant behavior. Test two separate synthetic students and, if testing institute isolation, fixtures that demonstrably belong to distinct institutes.
5. Run the existing isolated QA lifecycle with a small population, e.g. `npm run qa:run -- --suite integration --students 8`; note that this does not currently include assistant tests. Add the assistant suite to the runner only as a test-harness change, or use a separately reviewed bounded invocation that retains the same run-owned environment and identity guard.
6. Before migration, verify printed run ID and `campussync_test_<id>` identity from the runner manifest/preflight; confirm it is not `campussync` or `campussync_qa`. Apply migrations only through the QA runner's guarded `prisma migrate deploy` step; verify `_prisma_migrations` includes the assistant migration.
7. Run positive and negative assistant route assertions, recording HTTP status and safe response fields. Verify QR/pass credentials are absent. Run the dedicated assistant Playwright test with one worker; verify conversation history and second-student isolation after refresh.
8. Capture sanitized screenshots only for useful UI states. Never retain the browser profile, storage state, cookies, trace containing private values, or run environment file.
9. Reconcile database census and assistant conversation/message ownership; verify no cross-owner rows, then verify the runner's run-owned container/volume/attachment/env cleanup result. Do not use broad Docker cleanup.
10. Report exact commands, IDs, versions, counts, failures, artifacts, and whether cleanup was verified. Keep 12E.3A open unless both database-backed authorization and the browser flow pass. Do not infer release blocker closure from this assistant test.

## 11. Authorization and readiness gaps

- No Linux host was identified or provisioned.
- GitHub Actions workflows were inspected but not dispatched. Repository privacy, access permissions, protected environment reviewers, and runner availability were not verified.
- The current working tree is dirty and includes uncommitted assistant files; no external transfer is authorized by this plan.
- No dedicated assistant API integration test or assistant browser spec exists in the inspected suite.
- Current Windows API remains active and loads the Prisma engine. No process was stopped.
- Current Windows RAM/disk are below the planning floor. No QA database, migration, seed, test, build, or screenshot was created.
- 12E.3A database authorization and browser verification remain open; no release blocker is closed.

## 12. Completion decision

**Grade B — PARTIAL.** The repository has a concrete Linux-hosted QA candidate and a run-owned isolation lifecycle, with reproducible preparation steps. The candidate's authorization and availability, source transfer, assistant-specific tests, and suitable current execution environment remain unresolved. This report does not claim a QA run or close Milestone 12E.3A.

## Milestone 12E.3A.3 coverage update — 2026-12-12

Dedicated test code has now been prepared in `tests/assistant.integration.test.ts` and `tests/a11y/student-assistant.spec.ts`. `scripts/qa-run.mjs` exposes `assistant` and `assistant-e2e` selectors, with `assistant-e2e` running API integration first and the browser spec second in the same disposable run. New npm commands are `npm run qa:run:assistant -- --students 8` and `npm run qa:run:assistant-e2e -- --students 8`. The runner injects run-scoped database/auth values, sets `QA_EXTERNAL_DELIVERY=false`, and cleans only its verified project. These commands were not run; the current Windows host remains below the resource floor. No browser or DB results are implied. See `MILESTONE_12E_3A_3_TEST_COVERAGE.md`.

## 12E.3A.4B — Institute B fixture and private source manifest

The assistant QA selector now enables an opt-in, deterministic Institute B synthetic fixture through `QA_ASSISTANT_CROSS_INSTITUTE`; other QA suites leave it disabled. `QA_FIXTURE_VERSION` is `12e3a4b-v1`, while the ownership-checked cleanup still recognizes earlier `12c1-v1` manifests. The new fixture includes Student C with a valid institute-linked profile, and synthetic Institute B hostel/bed, event/phase, confirmed booking and pass records. Database-backed API and isolated-context browser assertions use Student C to test cross-institute conversation and resource isolation. The tests remain unexecuted.

The 12E.3A.4B file-level source inventory and per-file SHA-256 values are in `docs/MILESTONE_12E_3A_4B_SNAPSHOT_MANIFEST.md`. It is review metadata only: no archive or transfer was made. The current WSL instance has about 2.6 GiB available RAM and no Docker Engine, so it does not meet the documented runner floor. An owner-controlled suitable Linux runner and explicit private source-transfer authorization remain prerequisites.
