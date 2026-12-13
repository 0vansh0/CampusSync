# Assistant Security and Privacy

## Implemented controls

- Existing session authentication is required for both status and response routes.
- Role and account are derived from the verified session, not request data.
- Tool execution independently checks the authenticated role before database access.
- Student reads are bound to the authenticated user's own profile/booking/pass records.
- Staff reads re-check current assignments and permissions.
- Admin analytics fail closed without an explicit institute scope.
- Inputs are strict, bounded to 1,200 characters, and limited to `message` and `locale`.
- The response schema is strict, bounded, read-only, and rejects unexpected credential fields.
- The route has a 20-request-per-minute limit.
- External model calls are disabled; no credentials or provider client are configured.
- No raw QR pass tokens, access tokens, or authentication credentials are sent to any model.
- Student conversations are persisted with `userId` and current `instituteId` ownership; every latest-history, write, and delete query includes both selectors. Student-only route middleware and helper-level role checks are applied.
- Message text and assistant result fields are bounded; obvious bearer/password/token/secret/QR credential patterns are redacted before message text persistence. Tool replies contain no QR credential.
- Conversation creation is capped at ten per user/institute, history retrieval at forty messages, and write/create/delete operations at twenty per authenticated account per minute.
- The dock restores only the authenticated account's server-owned latest conversation. Clear conversation deletes the owned DB record; closing/minimizing hides the panel without changing the stored conversation.
- User prompts and grounded responses are now private data at rest in the application database. Deployment-specific database encryption and retention/automatic expiry are not implemented by this change and require policy review. Users can explicitly delete a conversation.
- There is no file upload path, arbitrary SQL, shell tool, or assistant mutation tool.

## Limits and threat model notes

This is not an LLM prompt-injection defense implementation because no LLM is connected. Text is used only by a fixed rule-based resolver, and the resulting tool remains constrained by the server's role allowlist and handler scope. An approved knowledge retrieval system must treat documents as untrusted and enforce source authorization before any future model integration.

The local deterministic resolver does not process retrieved content as instructions. The approved policy source is empty and no provider is connected; therefore adversarial retrieved-document behavior against a model was not tested. If a corpus or provider is later introduced, retrieved text must stay untrusted and be validated/authorized independently.

Unit tests cover account-derived selectors, wrong-role tool rejection, conversation ownership denial, strict input rejection, pass-token non-disclosure, missing eligible inventory, and prompt-injection text not enabling arbitrary tool execution. No actual authenticated multi-account, cross-institute PostgreSQL, revoked-assignment, malicious retrieved-document, migration, or browser session test was run. Existing AUTHZ-01 is not closed.

## 12E.3A.1 verification status — 2026-12-12

No new security test was executed in this pass. Cross-account conversation, booking, and pass isolation; client identity/role/institute override rejection; staff/admin tool denial; deletion behavior; request rate limiting; and unauthorized HTTP status behavior remain unverified against PostgreSQL-backed authenticated routes. No secret or QR payload was inspected. The existing development API remains running; no database was migrated or mutated. AUTHZ-01 remains OPEN. Historical unit-test evidence and the limitation that mocked tests do not establish database authorization remain intact.
