# Existing Chatbot Audit

## Finding

The user described a “CampusSync Assistant” concept preview. A repository search of the current source tree found no assistant/chatbot components, assistant route, chatbot service, response handler, or chatbot styles before the AI.1 changes. The described concept preview was not present in this checkout, so there was no existing chatbot functionality to preserve or connect to an AI provider.

The current UI is implemented in `apps/web/src/features/assistant/AssistantDock.tsx` and mounted in `apps/web/src/layouts/workspace.tsx`. The API is mounted at `/api/assistant` by `apps/api/src/app.ts`, with route and service code under `apps/api/src/modules/assistant/`.

## Response provenance

The new assistant does not call an AI provider. It uses deterministic intent matching and approved, fixed read tools. Student booking/profile/pass/availability responses read the authenticated student's own records or canonical eligibility/availability services. Staff summaries re-check current assignment scopes. Administrator summaries fail closed because institute scope cannot be established from the current account model. Policy search reports unavailable because no approved corpus is configured.

## Authorization

The existing authentication middleware verifies the signed access token and current refresh-session record, then attaches the current server-side user identity. The assistant does not accept a role from the browser. Each registered tool has an allowed-role list; `executeAssistantTool` checks that list before calling a handler. Handlers scope student queries to `user.id` and staff queries to currently active assignments.

## Limits

No actual authenticated API/database workflow or browser interaction was run in this phase. Static inspection and focused unit tests do not establish runtime isolation across accounts, institutes, or revoked staff assignments. Those require the disposable PostgreSQL/browser harness and remain unverified here.
