# CI Failure Diagnostics

## Expected dependency-audit failure

The dependency/secret workflow is separate from source CI. The existing audit report records 0 critical, 5 high, and 5 moderate dependency nodes; `npm audit` is expected to fail until compatible fixes and applicability review are completed. Do not add blanket ignores to make it green. Keep DEP-01 open.

## Local Prisma generation limitation

`npm run db:generate` exited 0 but reported that the current schema fingerprint was already generated, so the repository wrapper skipped invoking Prisma. A direct generation attempt with a fake loopback CI-only `DATABASE_URL` exited 1:

```text
EPERM: operation not permitted, rename
node_modules/.prisma/client/query_engine-windows.dll.node.tmp…
to node_modules/.prisma/client/query_engine-windows.dll.node
```

At inspection there were 15 `node.exe` processes, four with a command line matching the workspace path; none was conclusively identified as the DLL lock owner, and no handle-inspection utility was available. No process was stopped. This is a local Windows runtime limitation; the hosted workflow must verify generation on a fresh Linux runner.

## Local resource limitation

The host had 7.34 GiB visible RAM and approximately 0.67 GiB free at inspection. `npm ci`, full root lint/typecheck, and production build were not run locally. Existing `node_modules` was preserved. The root unit suite did run successfully. No Docker or staging service was started.

## Hosted run unavailable

No authenticated `gh` CLI session was available, and the task explicitly does not authorize pushing source. Consequently there is no GitHub Actions run URL, ID, runner specification, or hosted result to report.
