# Milestone AI.1 Audit

## Assessment

**PARTIAL — secure read-only assistant foundation implemented; real AI, authorized administrator scope, and authenticated runtime verification remain incomplete.**

The repository was inspected before implementation. The described concept-preview chatbot was not present in the current source tree. A single assistant surface was added to the authenticated workspace rather than creating a second competing UI.

The repository HEAD observed for this work was `f259c5a15e43e825905cb096b03111136446806e`. The working tree was already broadly modified before this milestone; this audit does not attribute the repository's entire dirty state to AI.1.

## Implemented

- Authenticated `/api/assistant/status` and `/api/assistant/respond` routes.
- Server-derived role/mode, strict request/response schemas, 1,200-character question limit, and 20 requests/minute route limit.
- Fixed role-filtered read-only tools for student profile, booking, Digital Pass status, eligible accommodation, assigned arrivals, room readiness, turnover dates, and policy search interface.
- Canonical existing eligibility, availability, pass metadata, and staff-hostel services reused where available.
- Student queries scope to the current identity; staff queries are assignment-scoped and permissions are re-read per request.
- Admin analytics fail closed because this checkout's authorization model does not attach a verified institute scope to admin accounts.
- Provider readiness is honestly `NOT_CONFIGURED`; no outbound AI calls or credential configuration exist.
- Conversation state stays transient in the browser, capped at 20 entries, and is not sent as history or persisted server-side.
- English, Hindi, and Hinglish interface labels; mobile full-screen panel; suggested prompts; expand/minimize/close/clear; focus-visible controls; loading/error states; source/freshness labels and safe workflow links.
- The assistant has no mutation tools. Pass status never includes QR credentials or authorizes physical admission.

## Changed files for this milestone

- `apps/api/src/app.ts`
- `apps/api/src/modules/assistant/provider.ts`
- `apps/api/src/modules/assistant/knowledge.ts`
- `apps/api/src/modules/assistant/usage.ts`
- `apps/api/src/modules/assistant/tools.ts`
- `apps/api/src/modules/assistant/schemas.ts`
- `apps/api/src/modules/assistant/service.ts`
- `apps/api/src/modules/assistant/router.ts`
- `apps/web/src/services/assistant.ts`
- `apps/web/src/features/assistant/AssistantDock.tsx`
- `apps/web/src/layouts/workspace.tsx`
- `tests/assistant.test.ts`
- `package.json` (adds the focused test to the root test command)

The working tree already contained many unrelated changes from prior milestones; this list identifies files changed for AI.1 and does not claim they are the only dirty files.

## Executed checks

| Command | Result |
| --- | --- |
| `npx vitest run tests/assistant.test.ts` | PASS: 1 file, 5 tests. An initial run exposed a syntax issue and then one overly broad test phrase; both were corrected and the final run passed. |
| `npm test` | PASS: 18 files, 79 tests, including the new assistant safety suite. |
| `npx eslint apps/api/src/modules/assistant apps/web/src/features/assistant apps/web/src/services/assistant.ts apps/web/src/layouts/workspace.tsx tests/assistant.test.ts` | PASS: exit 0. |
| `npx tsc --noEmit -p apps/api/tsconfig.json` | PASS: exit 0. |
| `npx tsc --noEmit -p apps/web/tsconfig.json` | PASS: exit 0. |

No full unit suite, database/API integration, authenticated browser, accessibility, Docker, provider, or staging test was run. No new database, external service, or infrastructure was started.

## Remaining gaps

- No AI provider is configured, integrated, or called. Responses are deterministic live-data summaries, not generated AI.
- Administrator analytics remain unavailable until institute scoping is represented and authorized server-side.
- No searchable policy corpus exists.
- No persistent conversation history, retention settings, or deletion endpoint exists; current conversations are intentionally ephemeral.
- No actual database-backed test verified account ownership, institute isolation, revoked staff assignment, or absence of unauthorized mutations.
- No full browser accessibility or responsive interaction test was run.
- Current tool intents are simple deterministic English/Hindi keyword rules; this is not natural-language understanding or prompt-injection-resistant LLM orchestration.
- Staff turnover tasks are not filtered by hostel because the current `TurnoverTask` model has a `roomId` scalar without a Prisma room relation. The assistant reports phase dates only and does not claim hostel task counts.

## Blocker handling

No existing CampusSync release blocker was closed or reclassified by this milestone. AUTHZ-01 remains open. The assistant implementation is an additive prototype foundation and does not constitute release approval or staging authorization.
