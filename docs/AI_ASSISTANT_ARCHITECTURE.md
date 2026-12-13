# CampusSync Assistant Architecture

## Current phase

Milestone 12E.3A extends the existing `AssistantDock` mounted by the authenticated `Workspace`; it does not add a competing chat surface. The assistant remains a deterministic live-data guide. No AI provider is configured or called.

## Request flow

```mermaid
flowchart LR
  UI[AssistantDock] -->|Bearer session + question| API[Student conversation API]
  API --> AUTH[Existing session authentication]
  AUTH --> LIMIT[20 requests per minute]
  LIMIT --> SCHEMA[Strict bounded input schema]
  SCHEMA --> INTENT[Fixed intent resolver]
  INTENT --> REG[Role-filtered tool registry]
  REG --> DOMAIN[Canonical CampusSync read services / scoped Prisma reads]
  DOMAIN --> VALID[Strict read-only response schema]
  VALID -->|Persist owner-scoped message and reply| DB[(PostgreSQL)]
  VALID --> UI
  PROVIDER[Provider: NOT_CONFIGURED; no outbound calls] -. disabled .-> API
```

The authenticated session supplies the effective user and role. Student conversation routes require the STUDENT role. The request body cannot select a role, tool, account, institute, or conversation. Conversation ownership is checked against the current session user and institute on every write/delete; latest-history reads are scoped to the same pair. Student tool calls are selected server-side from a fixed registry and validated against a strict empty-argument schema. Tool handlers use canonical services and derive student identity from the authenticated user. Provider calls are disabled. Unsupported intents return a safe guide response rather than using a language model. There is currently no authenticated admin-to-institute assignment, so admin analytics and admin-owned conversation persistence must fail closed.

## Boundaries

- Read-only: no booking, eligibility, admission, key, checkout, inventory, permission, or communication mutations are exposed.
- Student records are selected through the authenticated user's own student profile.
- Staff records are limited by current assignment records, checked on each request.
- Administrator analytics fail closed because the current authorization model does not provide a verified institute scope for the administrator account.
- Policy search uses an interface with an empty approved corpus; it reports that no policy source is configured.
- Student messages and validated replies are stored in `AssistantConversation` and `AssistantMessage`, with cascading ownership relations to `User` and `Institute`. The dock loads only the current user's latest conversation; Clear conversation invokes the owner-checked delete endpoint. Creation is capped at ten conversations per user/institute and history retrieval at forty message records. Automatic retention/expiry and runtime migration verification remain outstanding.
- Usage tracking retains only in-memory request totals by role; it does not retain account identifiers, messages, or tool results.
- Closing/minimizing the dock only hides it; clearing deletes the server conversation. A user/role key remounts the dock after account changes; server ownership checks are the security boundary.
- Navigation actions are validated against a fixed route allowlist.
- The searchable policy interface currently returns no documents; policy answers say they could not be verified. Local project documentation is not treated as approved institutional policy.

## Runtime status

The deterministic adapter and canonical service integration have unit coverage. 12E.3B's admin analytics remain disabled because the scope prerequisite is absent. No migration was applied and no database-backed assistant API test, authenticated browser test, external provider request, deployment, or staging run was executed for 12E.3A/3B. See the milestone audits.

## 12E.3A.1 verification status — 2026-12-12

This verification pass did not change the architecture or application source. PostgreSQL-backed conversation persistence, deployed migration behavior, and browser restoration/cross-account isolation remain unverified. The local API held the Prisma engine DLL, so generation was not attempted; no real AI provider or approved policy corpus is configured. Preserve the historical 12E.3A assessment as B — PARTIAL and do not treat this pass as closure evidence.
