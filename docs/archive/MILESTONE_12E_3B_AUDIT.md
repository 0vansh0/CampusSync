# Milestone 12E.3B — Administrator Copilot & Live Operational Analytics

## Assessment

**C — BLOCKED for live Administrator Copilot analytics.** The existing assistant remains fail-closed for admin data, and this milestone does not add real operational analytics or admin-owned persisted conversations. The repository does not provide an authenticated administrator-to-institute scope. Existing admin APIs authorize the ADMIN role but do not establish that scope; using their global/event-ID queries from the Copilot would create a cross-institute disclosure path. I added a clear unavailable state in the existing dock and regression coverage proving the existing admin tool placeholders do not query the database.

## Audit findings

- Repository path `E:\CampusSync`, branch `main`, HEAD `f259c5a15e43e825905cb096b03111136446806e`; working tree already contained extensive changes from earlier milestones. No branch reset, stash, or cleanup was performed.
- 12E.3A is **B — PARTIAL**, per `MILESTONE_12E_3A_AUDIT.md`: student conversation/schema/tool code exists, but the migration was not applied, database-backed authorization and browser tests were not run, Prisma generation hit Windows DLL EPERM, and web production asset build was skipped under low memory.
- The single existing `AssistantDock` remains the UI. It already chooses `Administrator Copilot` for ADMIN; `/api/assistant/respond` is authenticated and routes to role-filtered deterministic tools. The external provider stays `NOT_CONFIGURED`.
- `Identity` is built from `User` fields `id,name,email,role,isDemo`; it has no institute ID or admin permission scope. The schema has no admin-institute assignment model.
- Existing `/api/admin/overview` is role-authenticated, but query selection accepts an `eventId` and queries managed immersions without checking the authenticated admin's institute. It is not reused as copilot authority. Existing support/inventory admin routes also accept institute selectors in places without a verified admin-to-institute ownership relation.
- The 12E.3A conversation helper explicitly allows STUDENT only and derives institute from StudentProfile → Batch → Programme. That relation does not exist for ADMIN; relaxing this check or trusting a client institute ID would violate ownership requirements.
- Current admin tools (`getImmersionSummary`, `getInventorySummary`, `getPendingApprovals`) are placeholders that return an authorization-policy message before any DB access. They do not calculate analytics.
- Available actual records include events/phases, phase eligibility/registration, released phase-bed allocations, bookings/holds, physical admissions, waitlist entries/offers, arrival slots/delays, turnover plans/tasks, checkout and readiness. However, none can safely be exposed to ADMIN without first resolving its institute scope.

## Safe changes in this milestone

- Updated the existing dock's ADMIN status line to `Institute scope unavailable · analytics disabled` (with Hindi and Hinglish equivalents).
- Added the requested “Assistant summaries may be incomplete. Verify records before acting.” notice in English/Hindi/Hinglish.
- Added a unit regression test that invokes an admin analytics placeholder with a DB proxy that throws on any access, confirms the explicit scope-unavailable response, and confirms Student/Staff calls to admin tools are rejected.
- Updated assistant architecture, tool registry, role matrix, and release blocker documentation to accurately record the limitation.

No database models/migrations, admin permissions, analytics queries, drafts, outbound communications, dashboard changes, booking logic, or provider integration were introduced. No notifications were sent.

## Files changed for 12E.3B

- `apps/web/src/features/assistant/AssistantDock.tsx`
- `tests/assistant.test.ts`
- `docs/AI_ASSISTANT_ARCHITECTURE.md`
- `docs/AI_TOOL_REGISTRY.md`
- `docs/AI_ROLE_PERMISSION_MATRIX.md`
- `docs/MILESTONE_12E_3B_AUDIT.md`
- `docs/RELEASE_BLOCKERS.md`

The checkout remains substantially dirty from earlier work; this list only identifies the 12E.3B scope.

## Verification

The checks below were run for this scoped change only. No database or authenticated browser runtime is claimed.

| Command | Result |
| --- | --- |
| `npm exec vitest run tests/assistant.test.ts` | Exit 0 — 1 file, 6 tests passed. Includes fail-closed admin no-DB-access and role-denial assertion. |
| `npm run typecheck -w @campussync/web` | Exit 0. |
| `npm exec eslint -- apps/web/src/features/assistant/AssistantDock.tsx tests/assistant.test.ts` | Exit 0. |
| `npm test` | Exit 0 — 20 files, 94 tests passed. |
| `npm run lint` | Exit 0 — zero errors; same four existing max-lines warnings in dashboard/admin/portals/student-accommodation. |
| `npm run build -w @campussync/web` | Exit 0 — TypeScript and Vite production asset build passed; 2,270 modules transformed. This is a local build, not browser runtime verification. A final admin-specific intro copy refinement was made afterward; that final text change passed web typecheck and scoped lint but the production build was not repeated under 0.62 GiB free RAM. |
| `git diff --check` | Exit 0; Git emitted line-ending conversion warnings for the pre-existing dirty worktree. |

No synthetic PostgreSQL authorization tests, analytics calculation tests, authenticated browser test, API build rerun, database migration, or live metric comparison has run for 12E.3B. The API production source was unchanged. The existing `npm run db:generate` Windows DLL lock issue from 3A remains; this milestone introduced no migration.

## Required foundation before continuing

1. Define an approved institute membership/assignment model and its administration lifecycle; do not infer scope from event creator or from client-selected event/institute IDs.
2. Add server-side authorization that resolves an admin's current institute assignments from authenticated identity and checks every queried event/phase/hostel against that scope.
3. Review/fix existing admin endpoints that currently accept unscoped or caller-selected institute/event IDs before reusing their services.
4. Add isolated PostgreSQL-backed tests for authorized institute access, cross-institute denial, rejected-query side effects, and assignment revocation; then apply/test the conversation migration separately for any admin-specific storage design.
5. Only after that foundation exists, implement bounded analytics from authoritative records with documented denominators and query-count/resource bounds. Keep all mutation and delivery actions out of scope.

## Blockers

AUTHZ-01 remains **OPEN**. No release blocker is closed or changed. The live analytics and admin conversation paths are **not implemented**; the UI communicates their current unavailability. See `RELEASE_BLOCKERS.md`, `AI_ROLE_PERMISSION_MATRIX.md`, and `MILESTONE_12E_3A_AUDIT.md`.
