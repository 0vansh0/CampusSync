# Prisma Windows generation recovery — 12D.1B

## Finding

On the failing attempt, Windows reported `EPERM` renaming `E:\CampusSync\node_modules\.prisma\client\query_engine-windows.dll.node.tmp11444` to `query_engine-windows.dll.node`. Process inspection found PID **4304**, the CampusSync API child launched as `node --env-file-if-exists=../../.env --import tsx src/server.ts` from the API workspace. Its loaded module list included the exact locked file `E:\CampusSync\node_modules\.prisma\client\query_engine-windows.dll.node`. PID **8216** was its `node --watch src/server.ts` parent and would respawn the API. This is direct evidence of a local development API file lock; no antivirus cause was established.

The API `.env` connection was redacted in evidence and identified only as the local development database `127.0.0.1:5432/campussync`. The running `campussync-db-1` container was not stopped, reset or modified.

## Recovery performed

Stopped only the identified API watcher (8216) and API child (4304), then ran:

```powershell
npm run db:generate
npm run typecheck
npm run lint
npm test
npm run build
```

Prisma Client generation then succeeded (v6.19.3). Root typecheck and build completed all workspace steps with exit 0. Lint exited 0 (four pre-existing max-lines warnings); unit tests passed 17 files / 74 tests. No dependency reinstall or lockfile deletion was needed. No database mutation was part of generation or these root gates.

## Reproduction prevention

Before `npm run db:generate`, stop the repository API dev process (the watcher and its child) or avoid running it while regenerating Prisma Client. Confirm the exact file handle/process rather than terminating all Node.js processes. If EPERM recurs without an owning process, investigate Windows Defender/antivirus or indexing logs for that specific path; no such investigation was indicated by this incident.
