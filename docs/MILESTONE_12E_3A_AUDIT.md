# Milestone 12E.3A — Student AI Assistant Foundation Audit

## Assessment

**B — PARTIAL.** Authenticated student conversation routes, ownership-scoped persistence, read-only canonical tool integration, and preserved dock integration are implemented. Unit tests, API/web workspace typechecks, API TypeScript build, lint, and Prisma schema validation passed. Runtime migration, database-backed authorization, browser, and frontend production asset build verification remain incomplete.

## Baseline and scope

- Repository: `E:\CampusSync`; branch `main`; observed HEAD `f259c5a15e43e825905cb096b03111136446806e`.
- The working tree was already substantially dirty before this milestone. This work preserves that state and does not claim the HEAD identifies the dirty source. Its changed-file list is below.
- Existing single `AssistantDock`, `/api/assistant/respond`, deterministic service, tool registry, explicit `NOT_CONFIGURED` provider state, and canonical booking/pass/phase/inventory services were reused. Admin/staff response flow remains on the previous endpoint; this milestone adds student persistence only.
- `approvedKnowledgeSource.search()` currently returns an empty list. The assistant reports no approved policy source; it does not treat repository documentation as institutional policy.
- No external provider is configured or connected. The interface continues to say AI generation is unavailable and results are deterministic live-data guidance.

## Implemented

- Added `AssistantConversation` and `AssistantMessage` models and migration `20261212100000_assistant_conversations` with user/institute ownership relations and cascading cleanup.
- Added authenticated student routes: `GET /api/assistant/conversations/latest`, `POST /api/assistant/conversations`, `POST /api/assistant/conversations/:id/messages`, and `DELETE /api/assistant/conversations/:id`.
- Derive user from existing authenticated session and institute through the user's linked StudentProfile → Batch → Programme. No client role, account, institute, or tool selection is accepted. Conversation lookups include authenticated user and current institute; unauthorized IDs return a generic not-found response.
- Added per-authenticated-user 20/min rate limiting to assistant routes, a maximum of ten conversations per user/institute, at most 40 history messages returned, strict bounded message/locale schemas, and allowlisted navigation routes.
- Added a deterministic adapter boundary and typed strict student tool invocation. Student phase/schedule reads use `studentPhases`; booking, pass, profile and compatible availability use existing canonical handlers/services. Digital Pass status output excludes QR credentials; no write tools exist.
- Added a deterministic resolver guard that routes instruction-override, privilege-escalation, data-exfiltration, and SQL-execution wording to the safe fallback before keyword intent matching. This is defense for the current fixed resolver, not a claim of general LLM prompt-injection resistance.
- The existing dock remains the only chat UI. Student history loads from the owned latest conversation; Clear conversation deletes it. Close/minimize only hides the dock. Existing admin/staff interactions continue to use `/assistant/respond`.
- Obvious bearer/password/token/secret/QR credential patterns are redacted in text before persistence. This is defense-in-depth, not a substitute for an approved retention policy.

## Modified and created files for this milestone

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261212100000_assistant_conversations/migration.sql` (new)
- `apps/api/src/modules/assistant/conversations.ts` (new)
- `apps/api/src/modules/assistant/router.ts`
- `apps/api/src/modules/assistant/schemas.ts`
- `apps/api/src/modules/assistant/service.ts`
- `apps/api/src/modules/assistant/tools.ts`
- `apps/web/src/services/assistant.ts`
- `apps/web/src/features/assistant/AssistantDock.tsx`
- `tests/assistant-conversations.test.ts` (new)
- `tests/assistant.test.ts` (existing test included by package script)
- `package.json`
- `docs/AI_ASSISTANT_ARCHITECTURE.md`
- `docs/AI_TOOL_REGISTRY.md`
- `docs/AI_SECURITY_AND_PRIVACY.md`
- `docs/AI_STUDENT_ASSISTANT_API.md` (new)
- `docs/MILESTONE_12E_3A_AUDIT.md` (new)
- `docs/RELEASE_BLOCKERS.md`

These are the task-scoped files; unrelated pre-existing changes remain in the working tree.

## Verification evidence

| Command | Exit | Result |
| --- | ---: | --- |
| `npm exec vitest run tests/assistant.test.ts tests/assistant-conversations.test.ts` | 0 | 2 files, 13 tests passed. Coverage includes role tool allowlists, denial, strict client input, account/institute-derived ownership, foreign conversation deletion denial, instruction-override safe fallback, no eligible inventory, booking/pass ownership selectors, and QR-token non-disclosure. |
| `npm test` | 0 | 20 files, 93 tests passed. |
| `npm run typecheck -w @campussync/api` | 0 | API source and seed TypeScript checks passed against currently generated Prisma types. |
| `npm run typecheck -w @campussync/web` | 0 | Frontend TypeScript check passed. |
| `npm exec eslint -- apps/api/src/modules/assistant apps/web/src/features/assistant/AssistantDock.tsx apps/web/src/services/assistant.ts tests/assistant.test.ts tests/assistant-conversations.test.ts` | 0 | Scoped lint passed. |
| `npm run lint` | 0 | Root lint passed with four pre-existing max-lines warnings in dashboard.tsx, admin.tsx, portals.tsx and student-accommodation.tsx. |
| `npm run build -w @campussync/api` | 0 | API TypeScript production compile passed. |
| `npx prisma validate --schema apps/api/prisma/schema.prisma` | 0 | Schema validated. |
| `npm run db:generate` | 1 | Failed before completion: Windows `EPERM` renaming `query_engine-windows.dll.node.tmp20036` to `query_engine-windows.dll.node`. Process inspection identified a running CampusSync API (`node --env-file-if-exists=../../.env --import tsx src/server.ts`, PID 12936) and additional active dev server processes. They were left running to avoid interrupting the user's app. |

An initial focused injection test found that the word “rules” could select policy search; a resolver guard was added and the adversarial test now verifies fallback. Root production build was not run because it invokes blocked Prisma generation first. Web production asset build and authenticated browser/API integration tests were not run; host RAM was approximately 0.62 GiB free at the latest check. No database was migrated or mutated. No migration test against disposable PostgreSQL was possible in this execution. No screenshots or UI runtime observations were captured.

## Security and persistence limitations

- Unit tests are helper/service tests with mocked database delegates, not PostgreSQL-backed route tests; they do not establish production authorization behavior.
- Migration is prepared but unapplied and unverified. Database constraint/index behavior and deletion cascade were validated only by Prisma schema inspection/validation.
- The schema stores text and JSON reply data in the app database. No explicit institutional retention interval, automatic purge, or assistant-specific encryption configuration was added. Release owner/privacy review should approve retention before wider use.
- No verified corpus is configured, so policy search cannot provide sourced institutional policy excerpts.
- The deterministic resolver supports fixed intents and short English/Hindi matches; it is not general conversational understanding. Prompt-injection resistance against a connected model or malicious retrieved documents is untested because there is no model/corpus.
- The “available beds” answer is a summary of canonical eligible-phase compatibility/availability results, not a hold or booking confirmation. Inventory authority remains the booking workflow.

## Blockers

No unrelated release blocker is closed or changed by this milestone. AUTHZ-01, DEP-01, CONTAINER-01, DR-01 and all other prior blockers retain their existing status in `RELEASE_BLOCKERS.md`. Assistant runtime verification remains incomplete for this feature; it does not itself reclassify those blockers.

## Next verification

With the API stopped in a maintenance-safe state or with an approved Linux CI runner, run Prisma generation, root typecheck/build, apply the migration only to a fresh authorized disposable database, and test routes with two synthetic student identities and separate institutes. Then run authenticated browser flows to verify restored history, clear/delete, no cross-account flash, English/Hindi responses, source freshness and allowlisted navigation. Do not point these tests at `campussync` or persistent `campussync_qa`.

## Milestone 12E.3A.1 verification update — 2026-12-12

**Assessment for this verification pass: C — BLOCKED for closure evidence.** The historical 12E.3A grade and findings above are preserved. This pass did not produce database-backed authorization or authenticated browser evidence, so 12E.3A remains open for a targeted verification pass.

- Initial HEAD remained `f259c5a15e43e825905cb096b03111136446806e` on `main`. The worktree was already substantially dirty (49 modified tracked files and many untracked milestone files); no pre-existing source changes were overwritten. `.env`, `.env.qa`, and `.qa-runs/` were ignored; their contents were not inspected.
- Host inspection found approximately 0.39 GiB free RAM, 0.65 GiB free on C:, and 55.44 GiB free on E:. Docker was available with about 3.50 GiB daemon memory. Existing loopback services were present: API PID 11376 on 3001, Vite PID 25384 on 5173, and development PostgreSQL container `campussync-db-1` on 5432. No services were stopped and no new containers were started.
- The currently running API process (PID 11376, `node --env-file-if-exists=../../.env --import tsx src/server.ts`) had `query_engine-windows.dll.node` loaded. The prior `EPERM` rename failure is therefore consistent with the active API holding the engine. No process was stopped. The schema SHA-256 did not match `.qa-prisma-schema.sha256`; generated client entry existed, but was stale for the current schema fingerprint. `npm run db:generate` was **not retried** because doing so would replace the loaded engine while the API was active. Exact lock ownership beyond the loaded module was not inspected because no handle utility was available.
- The QA runner source uses a fresh `campussync_test_<runId>` database/role, loopback port, per-run Compose project and ownership-checked cleanup. However, the runner performs database startup, Prisma generation, migrations and seeding; it was not launched under the measured memory pressure or while local services were active. No migration, QA database mutation, or cleanup occurred.
- No commands that execute tests, typechecks, builds, database operations or browser automation were run in this pass. Previously recorded unit tests are mocked/unit coverage, not PostgreSQL-backed route evidence. No browser screenshots or observations were created. Existing docs state policy search returns no approved-corpus results, and the provider remains `NOT_CONFIGURED`; neither was changed.
- Final HEAD and application source are unchanged by this pass. The only changes for this pass are this dated evidence section and corresponding updates to the assistant architecture/API/tool/security reports and release-blocker register. Existing blocker decisions remain unchanged.

| Required evidence | 12E.3A.1 result |
| --- | --- |
| Prisma Client generation | NOT RUN — active API PID 11376 has the Prisma query engine loaded; schema fingerprint differs from generated marker. |
| Disposable database migration | NOT RUN — no run-owned DB was created; do not infer migration success. |
| PostgreSQL-backed positive/negative authorization matrix | NOT RUN — no real database-backed HTTP integration test was executed. |
| Student assistant browser journey and screenshots | NOT RUN — no isolated QA API/database or browser run was started. |
| Focused assistant/unit tests, lint, typecheck, API/web build | NOT RUN during this pass. Historical 12E.3A results remain as recorded above. |
| Development DB mutation / process stop | NONE. |

## Milestone 12E.3A.3 test preparation update — 2026-12-12

Dedicated PostgreSQL-backed assistant API test code and a Playwright student assistant spec were added, with `assistant` and `assistant-e2e` wired into the existing run-owned QA runner and commands `qa:run:assistant` / `qa:run:assistant-e2e`. The combined selector reuses one disposable database for the API booking fixture and browser assertions. This is test preparation only: no tests, Prisma generation, migration, browser, build, or cleanup command ran. The host remained under the resource floor and no Linux/hosted runner was authorized in this pass. The files' compile/runtime correctness remains unverified; 12E.3A database authorization and browser verification stay open. See `MILESTONE_12E_3A_3_TEST_COVERAGE.md` for scenario scope and exact limitations.
