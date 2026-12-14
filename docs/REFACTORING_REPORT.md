# Milestone 8B refactoring report

**Date:** 5 December 2026 (Asia/Kolkata). This is an incremental checkpoint, not completion of the full Milestone 8B scope.

## Baseline architecture assessment

The application already had React Router role guards, an authenticated workspace, a centralized API/session client, TanStack Query, Zustand authentication state, and a small shared UI library. The clearest measured duplication was the page-title resolver independently implemented in the top navigation header and authenticated workspace. The largest maintenance risks remain the combined immersion admin, portal, and dashboard modules.

## File measurements

Counts use repository file bytes and `rg -c '^'` for source lines. Before values came from the pre-edit baseline. New files have no before value.

| File | Before bytes / lines | After bytes / lines | Change |
|---|---:|---:|---:|
| `features/immersion/admin.tsx` | 106,203 / 680 | 101,125 / 641 | Removed unused legacy overview: −5,078 bytes / −39 lines |
| `features/immersion/portals.tsx` | 97,219 / 656 | 97,219 / 656 | No split yet |
| `features/dashboard.tsx` | 74,947 / 551 | 74,947 / 551 | No split yet |
| `components/navigation/TopMenuHeader.tsx` | 26,289 / 307 | 21,355 / 229 | Navigation/title data moved to shared metadata |
| `layouts/workspace.tsx` | 3,931 / 61 | 3,037 / 51 | Duplicate title logic removed |
| `routes/metadata.ts` | — | 7,076 / 113 | Added shared title/navigation metadata |

Largest remaining frontend files in this measured set are `admin.tsx` (641 lines), `portals.tsx` (656 lines), and `dashboard.tsx` (551 lines). They still mix multiple screens and should be split in separate, tested steps. Current top-level component/function counts from the baseline scan were approximately 50 in `admin.tsx`, 27 in `portals.tsx`, and 31 in `dashboard.tsx`; these are function/type declarations, not a formal AST component count.

## Changes made

- Added shared navigation groups and a single page-title resolver in `src/routes/metadata.ts`.
- Updated `TopMenuHeader` and `Workspace` to use the shared metadata.
- Removed the unreferenced `AdminOverviewLegacy` implementation; active `AdminOverview` continues to render the existing Bento implementation.
- Replaced an unsafe `any` in phase-rule label formatting with guarded `unknown` handling.
- Added route metadata unit coverage.
- No booking policy, database schema, API contract, authentication flow, or reservation transaction was changed.

No generic UI component was extracted in this checkpoint; the existing shared UI surfaces already cover common primitives. No feature API/query module, form migration, domain status registry, or new lazy boundary was added.

## Before-and-after bundle

Baseline web build: 2,194 modules; initial JS 680.63 kB, route chunk 640.77 kB, landing 40.52 kB, CSS 80.56 kB. After this checkpoint: 2,195 modules; initial JS 681.38 kB, route chunk 640.97 kB, landing 40.52 kB, CSS 80.49 kB. The metadata module is included in the initial code, so this refactor did not improve the initial payload; the build still warns that chunks exceed 500 kB. Gzip initial JS after: 207.57 kB.

## Verification results

- `npm test`: passed, 7 files / 32 tests (including 3 new metadata tests).
- `npm run typecheck -w @campussync/web`: passed.
- `npm run build -w @campussync/web`: passed; large-chunk warning remains.
- Baseline `npm run build -w @campussync/api`: passed; API was unchanged in this checkpoint.
- `npm run lint`: baseline had 11 errors. After removing dead admin code and fixing its unsafe cast, repository lint reports 8 remaining errors in untouched files; the files changed in this checkpoint pass targeted ESLint.
- Baseline `npm run test:integration`: 7/8 passed; one seeded-inventory assertion expected 1,000 students while the configured database contained 1,300. Inventory and immersion integration suites require a database name ending `_qa` or `_test`; configured database was `campussync`, so those write-capable suites were not run against it.
- Browser regression scenarios, PostgreSQL concurrency scenarios, and operational workflow end-to-end checks were not run in this checkpoint.

## Remaining scope and risks

Student, admin, and staff page decomposition is not implemented. API/query architecture, status presentation, shared form patterns, real-time lifecycle, bundle optimization, and backend modularity review remain unimplemented. The login and routes chunks are still large, and no reduced initial payload is demonstrated. See `archive/MILESTONE_8B_AUDIT.md` for requirement classifications.
