# Student Assistant API (12E.3A)

All routes are mounted at `/api/assistant` and pass through the existing `auth.authenticate` middleware. Student conversation routes additionally require `auth.authorize('STUDENT')`. No frontend-supplied account, institute, role, tool, or query filters are accepted.

| Method and path | Behavior |
| --- | --- |
| `GET /conversations/latest` | Returns the authenticated student's latest conversation in their currently linked institute, including at most 40 ordered messages. |
| `POST /conversations` | Requires `{}` and creates an owned conversation. Creation is limited to ten conversations per user/institute. |
| `POST /conversations/:conversationId/messages` | Accepts strict `{message, locale}` (`message` 1–1,200 characters; locale `en`, `hi`, or `hinglish`); returns the grounded read-only reply and persists the user/assistant messages. |
| `DELETE /conversations/:conversationId` | Deletes only the conversation owned by the current user and institute; messages cascade-delete. |

Create, message, and delete are limited to 20 requests per authenticated account per minute. A missing/foreign conversation uses the same not-found response to avoid confirming its existence. Generic API error handling hides database and stack details.

## Tool behavior

The server uses a fixed deterministic intent resolver, a typed tool registry and a strict empty-arguments invocation schema. Current student capabilities are own profile, own booking, own phase/schedule, own Digital Pass status, eligible compatible bed totals, and policy search. The latter currently has no approved corpus and returns an unavailable-source answer. Current booking, phase, pass, and inventory reads reuse the existing canonical services. The provider remains `NOT_CONFIGURED`; no prompt or student data is sent externally.

Replies carry a source label and observation timestamp. Navigation actions are restricted to existing allowlisted routes. A pass reply contains only status and a warning that it is not an admission credential; QR tokens are not returned.

## Persistence and privacy

`AssistantConversation` stores `userId`, `instituteId`, timestamps; `AssistantMessage` stores a role, bounded text and optional validated reply JSON. Deleting a user/institute cascades its conversations. Obvious bearer/password/token/secret/QR credential patterns are redacted in text before persistence. The application does not log prompts or results. The UI loads only the authenticated account's latest server-owned conversation; closing the panel does not delete it, while Clear conversation does.

This does not define an approved institutional retention period or automatic expiry job. Those require data-governance approval. Migration and live ownership behavior must be verified on an authorized disposable PostgreSQL database before treating persistence as runtime-verified. No migration has been deployed by this milestone.

## Local checks

After Prisma generation is available, run `npm run db:generate`, then `npm run typecheck`, `npm run lint`, and `npm test`. Focused assistant tests: `npm exec vitest run tests/assistant.test.ts tests/assistant-conversations.test.ts`. Do not point migration commands at `campussync` or persistent `campussync_qa`.

## 12E.3A.1 verification status — 2026-12-12

No new runtime verification was executed. The API PID 11376 had the Prisma query-engine DLL loaded while the schema fingerprint differed from the generated-client marker. The process was left running and Prisma generation was not retried. No disposable database was started or migrated, so the route behavior described above remains supported by unit-level evidence only; database-backed ownership, institute isolation, unauthenticated rejection, and actual HTTP status assertions remain unverified. See `archive/MILESTONE_12E_3A_AUDIT.md` for the measured environment and exact limits.
