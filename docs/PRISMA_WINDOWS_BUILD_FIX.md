# Prisma Windows Build / EPERM Findings

## Evidence

The reported Windows Prisma query-engine DLL `EPERM` was not reproducible in the final root verification sequence. With the development API no longer listening, `npm run typecheck` passed (including Prisma generation and both workspaces), and `npm run build` passed (API TypeScript build and Vite production build). `npm run qa:generate` also generated Prisma Client successfully.

Earlier inspection suggested a running API development process may retain `query_engine-windows.dll.node`; however, no handle-owner PID was captured and no controlled reproduction with a deliberately running QA API was performed. This is a likely process-lifecycle cause, not a proven root cause.

## Repeatable safe sequence

1. Stop only the known API/dev process started for this workspace (Ctrl+C in its owned terminal).
2. Run `npm run db:generate` or `npm run qa:generate`.
3. Run `npm run typecheck`.
4. Run `npm run build`.
5. Start API services after code generation/build completes.

Do not terminate unrelated Node processes, delete the PostgreSQL volume, or run Prisma reset to resolve a Windows DLL lock. If EPERM returns, capture the exact DLL path and inspect the owning process before stopping it. Do not claim a specific process as root cause without handle evidence.
