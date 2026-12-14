# Milestone 12C.2 — Authorization & Dependency Security Remediation

## Overall assessment

**B. PARTIAL — ONE OR MORE REQUIRED SECURITY CONDITIONS REMAIN UNVERIFIED.**

AUTHZ-01 remains open because the required broad resource, institute, administrator, socket and staff-revocation matrix has not been fully executed. DEP-01 remains open because fresh npm audits still report high and moderate advisories, including production-used Zod and ExcelJS paths and Prisma configuration findings. No confirmed authorization exploit was established by the bounded cases run here.

## Baseline

- Revision: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`; worktree already contained unrelated uncommitted Milestone 12C.1/12B changes.
- Node v24.17.0; npm 12.2.1; Prisma/Client 6.19.3; QA PostgreSQL 16.16.
- SIM-01 prerequisite verified: disposable run `480bfcaed0a3`, exact DB/role identity and preflight passed, 29 migrations, cleanup verified. Persistent manual QA DB remained a separate target.
- Runtime integration: auth 9/9; inventory 9/9; immersion 13/13; real-time outbox 1/1.
- Dependency audit baseline: 2 critical / 10 high / 7 moderate full tree; 0 critical / 10 high / 6 moderate with `--omit=dev`.

## Authorization inventory and results

The source-derived route inventory contains 202 literal registrations plus loop/array-generated route families. Route middleware and key resource boundaries are summarized in the updated `API_SECURITY_MATRIX.md`; this is not a complete dynamic per-endpoint authorization catalog. Runtime evidence covers wrong-role login/dashboard/route access, assigned-hostel inventory visibility, out-of-scope staff resource rejection, cross-student booking/pass read protection, and foreign pass issuance/cancellation rejection. Rejected booking changes were checked in PostgreSQL. Details are in `RESOURCE_AUTHORIZATION_TEST_REPORT.md` and `STAFF_PERMISSION_SECURITY_TESTS.md`.

Not executed: second-institute probes, restricted-admin mutation tests, private attachment/report identifier substitution, broad resource ID matrix, live staff assignment revocation, and authenticated socket join attempts. `SOCKET_AUTHORIZATION_TESTS.md` records no such execution. AUTHZ-01 remains OPEN.

## Dependency updates and outcomes

The lockfile updates Vitest to 4.1.12 and scopes compatible `ws` 8.23.1, `unzipper` 0.12.5 and `uuid` 11.1.1 updates under their affected dependency paths. The fresh full and production-omit audits both report 0 critical, 5 high and 5 moderate findings (exit 1). Remaining high paths include Zod 3.25.76 and Prisma 6.19.3 configuration dependencies; ExcelJS 4.4.0 and archive-generation transitives have moderate findings. No `--force` major upgrade or advisory suppression was applied. DEP-01 remains OPEN.

Quality verification after dependency changes: unit tests 74/74, auth/inventory/immersion/realtime integration 32/32, root typecheck, lint and build all exit 0. Npm warned lifecycle scripts for Prisma/esbuild packages were blocked by local install-scripts policy; current generated Prisma client remained available and the root build passed.

## Changed files

- `package.json`, `package-lock.json`: Vitest and scoped transitive package updates.
- `tests/immersion.integration.test.ts`: cross-student booking/pass read and mutation assertions plus post-rejection DB state check.
- `docs/API_SECURITY_MATRIX.md`, `docs/RELEASE_BLOCKERS.md`, and the Milestone 12C.2 test/audit reports listed in this milestone.

No main database reset, main DB mutation, real external delivery, deployment, or production infrastructure work was performed. Other release blockers, including RTA-01, OPS-01/02, TX-01, OFF-01, A11Y-01, PUSH-01, PERF-01 and LOAD-01 remain governed by their own evidence and were not closed here.
