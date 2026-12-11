# Dependency Remediation Report — Milestone 12C.2

## Changes

- Root `vitest` upgraded from 3.2.7 to 4.1.12, removing the two critical test-tool advisories and related mocker/tinypool findings.
- Scoped npm overrides update `ws` used by `engine.io-client` to 8.23.1, `unzipper` under ExcelJS to 0.12.5, and ExcelJS's `uuid` to 11.1.1. These changes preserve the application's direct Socket.IO 4.8.4, ExcelJS 4.4.0 and Prisma 6.19.3 APIs.
- `package-lock.json` was refreshed using npm; `npm ls` for affected paths succeeds.

## Verification

After the lockfile changes, `npm test` passed 74 tests across 17 files; `npm run lint` passed; `npm run typecheck` passed; `npm run build` passed. Disposable PostgreSQL integration run `480bfcaed0a3` passed auth 9/9, inventory 9/9 (including actual XLSX import/export paths), immersion 13/13 and real-time outbox 1/1; cleanup was verified. The npm registry installation emitted a warning that lifecycle scripts for Prisma, esbuild and related packages were blocked by the local npm install-scripts policy. Existing generated Prisma client and binaries were present; generation wrapper confirmed its current schema fingerprint. The warning is recorded because this was not a clean lifecycle-script install.

## Unresolved

Fresh full and production-omit audits each report 5 high and 5 moderate findings. Zod 4, Prisma 7 and changes to ExcelJS's archive stack are major/compatibility-sensitive. No forced major upgrade or audit suppression was used. DEP-01 remains open pending focused compatibility remediation and qualified review of remaining reachable paths.
