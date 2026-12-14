# Milestone 12D.1B audit

**B. PARTIAL — BUILDS OR CONFIGURATION VERIFIED BUT REQUIRED RUNTIME EVIDENCE INCOMPLETE.** The Windows Prisma generation issue is resolved and source-level root checks now complete. Docker image and service runtime verification remain unexecuted due host memory constraints and the still-conditional staging exposure gate.

## Source and environment baseline

- Git HEAD: `f259c5a`; the working tree is dirty from earlier milestones. HEAD alone does not identify the tested content. See [`12D_1B_WORKTREE_MANIFEST.md`](12D_1B_WORKTREE_MANIFEST.md).
- Node `v24.17.0`; npm `12.2.1`; Docker Engine `29.9.3`; Docker Scout CLI `v1.28.0`.
- `package-lock.json` SHA-256: `D49BEFD4354381674ACAA3366D621C1CEDC7E19C6D3E0D209771E85A0BD00093`.
- Exact Dockerfile/Compose hashes and latest Prisma migration are recorded in the source manifest.
- Latest host resource reading after checks: 7,698,792 KiB total / 632,760 KiB free RAM; Docker configured for 3,756,810,240 bytes / 12 CPUs; E: free space ~55.5 GiB.
- Docker had one active pre-existing container, `campussync-db-1`, ~49.5 MiB. It was not changed. Exited QA/application containers, images, volumes and build cache were not removed.

## Prisma failure diagnosis and recovery

The failing EPERM attempted to rename the Prisma engine DLL in `E:\CampusSync\node_modules\.prisma\client`. PID 4304 was the repository's API process and had that exact DLL loaded; PID 8216 was its watch parent. Only those two CampusSync API processes were stopped. Prisma generation then succeeded. No antivirus evidence was found and no broad process termination, dependency reinstall or lockfile change was performed. See [`PRISMA_WINDOWS_BUILD_FIX.md`](../PRISMA_WINDOWS_BUILD_FIX.md).

## Actual checks

| Check | Outcome |
|---|---|
| `npm run db:generate` | Exit 0; Prisma Client v6.19.3 generated |
| `npm run typecheck` | Exit 0; API and web workspace checks completed |
| `npm run lint` | Exit 0; 0 errors, 4 existing max-lines warnings |
| `npm test` | Exit 0; 17 files / 74 tests passed |
| `npm run build` | Exit 0; API compile and web Vite production build succeeded; 2,268 modules transformed |
| Staging Compose config | Exit 0; unique run ID resolves project, network and volume identities |
| Production Compose config | Exit 0 |

The web dist contains the worker script, offline HTML, manifest and icons. This is generated-artifact presence only; it does not verify Nginx serving, content type, browser scope or offline control.

## Container/runtime results

- API image: **NOT BUILT**; no image ID or size.
- Web image: **NOT BUILT**; no image ID or size.
- PostgreSQL staging DB/bootstrap/app/migrator roles: **NOT STARTED / NOT VERIFIED**.
- Worker health, lease acquisition, competing worker, lease renewal/replacement, stale worker, job retry and graceful shutdown: **NOT RUN**.
- API health/readiness under dependency failures: **NOT RUN**.
- Containerized booking, realtime browser, Service Worker and private attachment checks: **NOT RUN**.
- Image scan/SBOM: **NOT RUN**. Docker Scout exists but there is no new image to scan; Trivy/Grype were not installed.

The final host headroom was ~0.60 GiB against a ~3.5 GiB Docker memory allocation. Image build is therefore deferred to an isolated Linux host; the build procedure is documented in [`CONTAINER_BUILD_REPORT.md`](../CONTAINER_BUILD_REPORT.md). The full service stack was not started. AUTHZ-01 and DEP-01 remain open and the 12C.8 staging application-exposure gate remains conditional. No main or persistent QA database was targeted.

## Database and worker integrity status

Role design was reviewed statically; no login/privilege checks or migration execution were performed. See [`DATABASE_ROLE_VERIFICATION.md`](../DATABASE_ROLE_VERIFICATION.md). Worker lease recovery is not runtime evidence; no fencing or exactly-once guarantee is claimed. See [`WORKER_LEASE_RECOVERY_TESTS.md`](../WORKER_LEASE_RECOVERY_TESTS.md). CONTAINER-01 remains OPEN. No unrelated blocker is closed.

## Isolated Linux source/build procedure

To preserve the exact dirty tree for an isolated Linux build, first capture `git status --porcelain=v1` and hashes as listed in the source manifest. From PowerShell, create a source-only tar outside the repository using tracked and non-ignored files (do not include `.git`, ignored secret files or dependencies):

```powershell
$files = git ls-files --cached --others --exclude-standard
[System.IO.File]::WriteAllLines("$env:TEMP\campussync-12d1b-files.txt", $files, [System.Text.UTF8Encoding]::new($false))
tar.exe -czf "$env:TEMP\campussync-12d1b-source.tar.gz" -T "$env:TEMP\campussync-12d1b-files.txt"
```

Review the file list for local/private material before transferring. Extract on a private Linux x86_64 host with at least 4 GiB free Docker memory and 10 GiB free disk. Verify the source manifest/hash values, then run the API and web `docker build` commands in `CONTAINER_BUILD_REPORT.md` **sequentially**. Do not start Compose services until the separate staging exposure gate and run authorization allow it. These resource figures are conservative local build assumptions, not production capacity recommendations.
