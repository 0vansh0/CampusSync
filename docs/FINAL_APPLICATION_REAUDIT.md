# Final application re-audit — Milestone 12C.8

**Date:** 2026-12-11. **Overall staging decision:** ready for controlled isolated staging infrastructure preparation only; public release is not authorized.

## Baseline

- Git `HEAD`: `f259c5a15e43e825905cb096b03111136446806e` (`f259c5a`). The working tree was dirty before this audit; revision alone does not identify the current source. See `git status --short` and the per-milestone reports for historical edits. This audit changed `apps/web/src/features/auth/landing.tsx`, `apps/web/src/features/auth/public.tsx`, `apps/web/src/features/immersion/student-accommodation.tsx`, `archive/README.md`, `docs/asset-permission-register.md`, and `docs/INSTITUTIONAL_ASSET_PERMISSIONS.md`, and added the 12C.8 audit/register documents. Other working-tree modifications are from earlier milestone work and must not be attributed to 12C.8.
- Lockfile: root `package-lock.json`, lockfile version 3; no dependency or lockfile change was made in 12C.8.
- Prisma schema: `apps/api/prisma/schema.prisma`; 29 migration directories, latest `20261208110000_realtime_outbox_aggregate` (PostgreSQL). No migration was applied in this audit.
- Recent QA evidence is from prior run-owned disposable environments; no new DB-backed run was started in 12C.8. Main `campussync` container was observed healthy; persistent `campussync_qa` remained stopped. Neither was used for mutations.
- Runtime versions recorded in 12C.7: Node 24.17.0, npm 12.2.1, Prisma 6.19.3, PostgreSQL 16.16. Hardware observed: Ryzen 5 5600H, 6 cores/12 logical, 7.34 GiB host RAM; Docker allocation 3.50 GiB and 12 CPUs.
- During resource checks free RAM varied from approximately 0.09 GiB to 0.52 GiB. This remained too constrained for a fixture-heavy QA run plus build without risking host pressure. Prior 12C.7 root gate results are historical evidence, not a 12C.8 rerun.

### Dirty source manifest at audit completion

The following source/config paths appeared modified or untracked in the shared checkout. The worktree contained changes from prior milestone work before 12C.8; this list is a checkout manifest, not an attribution statement.

- Modified: `apps/api/prisma/qa-run-fixtures.ts`; `apps/api/src/app.ts`; `apps/api/src/modules/auth.ts`; `apps/api/src/modules/workspace.ts`; `apps/api/src/server.ts`; `apps/web/src/components/ui/button.tsx`; `apps/web/src/features/auth/landing.tsx`; `apps/web/src/features/auth/public.tsx`; `apps/web/src/features/immersion/student-accommodation.tsx`; `apps/web/src/layouts/workspace.tsx`; `apps/web/src/main.tsx`; `apps/web/src/routes/app.tsx`; `apps/web/src/styles.css`; `eslint.config.mjs`; `package.json`; `playwright.config.ts`; `scripts/qa-run.mjs`; `tests/a11y/realtime-booking.spec.ts`.
- Untracked source/config: `apps/api/src/middleware/request-profiler.ts`; `apps/web/src/components/ui/RouteErrorBoundary.tsx`; `tests/a11y/offline-pass-lifecycle.spec.ts`; `tests/a11y/student-mobile-navigation.spec.ts`; `tests/performance/qa-mixed-load.mjs`; `tests/performance/qa-read-benchmark.mjs`.
- 12C.8 source correction in this dirty tree: the three frontend files in the list above. Documentation touched/added for the 12C.8 audit includes this report, the blocker/closure matrices, staging plan/decision, asset permission registers, `archive/README.md` and `RELEASE_BLOCKERS.md`.

## Evidence carried forward

The strongest recent application evidence is the 12C.7 disposable set: `86b84507bcd4` mixed booking smoke (10 sessions, 4 actual successful bookings, zero unexpected HTTP failures); `9a429921abd0` bounded read test (at 50 in-flight, profile/dashboard p95 250.7/404.2 ms); `12ec2b19510c` 32 integration tests; `b3e22ba86dad` three operational integration tests; `ea3c1c7a998c` one real-time browser smoke. Run artifacts and cleanups are documented in `archive/MILESTONE_12C_7_AUDIT.md`, `LOAD_TEST_REPORT.md` and `FINAL_LOAD_TEST_RECONCILIATION.md`. These do not establish sustained capacity or close the listed blockers.

12C.5B prior browser runs demonstrated offline navigation/refresh and expiry display for an issued synthetic pass. 12C.4 verified a narrow supervisor API recovery case, admission race and individual key/checkout operations. They do not establish full lifecycle closure.

## Fresh review and bounded correction

Fresh full-tree and `--omit=dev` npm audits both exited nonzero with **0 critical, 5 high, 5 moderate**. Findings include production Zod/ExcelJS paths and Prisma tooling; no dependencies were changed because proposed fixes include major-version changes and the affected behavior/compatibility has not been validated. See `DEPENDENCY_SECURITY_AUDIT.md` and `SECURITY_CLOSURE_MATRIX.md`. DEP-01 remains open.

The asset register showed six permission-unconfirmed institutional photos referenced by public landing, login and accommodation views, plus an unapproved IITP logo in the ignored review archive. `landing.tsx`, `public.tsx` and `student-accommodation.tsx` now use synthetic CSS illustration panels; landing copy explicitly identifies the independent prototype and synthetic/unverified facilities. Original photos were hash-verified against existing ignored review copies before removing their public copies; no original was lost. Source search shows no remaining `/images/landing/` reference in `apps/web/src` or `apps/web/public`. Build/archive verification was not possible at the observed memory level, so ASSET-01 remains partial pending output scan and rights evidence.

No confirmed new P0/P1 application defect was reproduced in 12C.8. No critical runtime scenario was newly executed. This is an audit/containment correction, not blocker closure.

## Current blocker disposition

See `FINAL_RELEASE_BLOCKER_REGISTER.md`. SIM-01 remains resolved. AUTHZ-01, DEP-01, RTA-01, OPS-01, OPS-02, TX-01, OFF-01, A11Y-01, PERF-01 and LOAD-01 remain open/partial. PUSH-01 is not configured and requires explicit release-owner scope approval if deferred. ASSET-01 is partial pending final package scan and permission record.

## Test and quality-gate status for this audit

| Check | 12C.8 result |
|---|---|
| Fresh full-tree `npm audit --json` | Executed; exit 1; 0 critical / 5 high / 5 moderate. |
| Fresh `npm audit --omit=dev --json` | Executed; exit 1; same counts; production applicability requires package-path analysis. |
| `npm test`, lint, typecheck, production build | Not rerun; free RAM varied from ~0.09 to 0.52 GiB. Prior 12C.7 gate results remain documented separately. |
| Authz / integration / physical / real-time / offline / axe browser suites | Not rerun in 12C.8; no claim of new passes. |
| Disposable DB identity / baseline / final census / cleanup | No new run was created; prior per-run evidence is retained and cited. |
| Landing asset build/archive scan | Not rerun under current resource limit; ASSET-01 remains partial. |

## Decisions

1. Controlled isolated staging infrastructure preparation: **ready**, with no paid provisioning performed.
2. Broad synthetic staging exposure: **conditional**, after security and dependency review and strict private-network/egress containment.
3. Real student records: **not ready**.
4. Public production: **not ready and not authorized**.
5. Institutional pilot: **not ready and not authorized**.

No main or persistent QA database was reset or mutated; no external message was sent; no deployment occurred.
