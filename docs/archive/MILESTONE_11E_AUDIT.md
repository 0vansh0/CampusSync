# Milestone 11E audit (visible requirements only)

## Environment and evidence

- Target: local `campussync` PostgreSQL database on loopback, running in the repository's `postgres:16-alpine` Docker service. No production database was used.
- An additive Prisma migration was applied; no reset or record deletion was performed.
- Typechecks, unit tests and builds are listed with their actual outcomes in the completion response for this change. Lint currently reports existing errors in unrelated files; see the verified command output summarized there.
- No browser end-to-end run, physical device test, production deployment test or real external provider test was performed.
- The pasted request was truncated during section 9. Only requirements visible through that point were assessed. No unseen requirements are marked complete.

## Requirement status

| Requirement visible in received text | Status | Evidence / limitation |
| --- | --- | --- |
| Audit and extend existing support, maintenance, housekeeping, inspection, key and department architecture | IMPLEMENTED BUT NOT VERIFIED | Existing support ticket and staff scope were extended; source review performed. Full integration workflows not browser-tested. |
| Unified student/accommodation/issue/task/department/attachment/history relationship | IMPLEMENTED BUT NOT VERIFIED | Additive schema and transactional ticket/task/history creation. |
| Keep public conversation separate from internal maintenance notes | IMPLEMENTED BUT NOT VERIFIED | Existing `internal` message visibility is preserved and scoped ticket routes filter it for students. |
| Student accommodation issue report in existing Help area | IMPLEMENTED BUT NOT VERIFIED | Existing support UI extended; no new primary nav item. |
| Configurable categories | IMPLEMENTED BUT NOT VERIFIED | Categories and active department routing are configurable within the defined supported category set. |
| Server-derived room and booking identity; authorized common-area reports | IMPLEMENTED BUT NOT VERIFIED | API resolves the signed-in student's own confirmed stay and validates institute-scoped common-area hostel selection. |
| Historical location snapshot after accommodation changes | IMPLEMENTED BUT NOT VERIFIED | Ticket stores location snapshot fields. |
| Form fields, accessible validation, duplicate-submit protection, network-error retention | IMPLEMENTED BUT NOT VERIFIED | UI/API implementation reviewed and typechecked; browser/network-interruption test not run. |
| Requested versus operational priority; emergency disclaimer | IMPLEMENTED BUT NOT VERIFIED | Separate requested priority and staff/admin-set operational priority. |
| Multiple optional photo attachments and validation | IMPLEMENTED AND VERIFIED | Unit tests cover limits, decoding, metadata removal, MIME mismatch, corrupt image and opaque private storage. Browser camera capture not physically tested. |
| Secure private attachment storage and authorized retrieval | IMPLEMENTED BUT NOT VERIFIED | API scopes retrieval to ticket authorization and stores outside public root; integration authorization test not run. |
| Department assignment, staff task handling, resolution tracking, administrative analytics | PARTIALLY IMPLEMENTED | Department configuration, assignment, task state, audit/history, overdue and sampled mean resolution reporting added. SLA policies/automation and live queue refresh were not part of visible evidence. |
| Requirements after the start of section 9 | BLOCKED | They were not included in the received request text. |

## Database change

Migration `20261207170000_private_support_attachments` adds the additive maintenance department, task and private attachment structures and support ticket location/priority fields. It was applied to the verified local database. No database reset was run. Production migration safety and backup/restore were not tested.

## Security and operations notes

Attachment content is decoded and re-encoded, metadata is stripped, filenames are opaque, and authenticated file reads reuse ticket authorization. Production must mount private persistent storage and define retention/deletion and backup policies. Do not serve the attachment directory as static content. There is no implemented orphan-file cleanup in this change.

## Files changed

- `apps/api/prisma/schema.prisma`
- `apps/api/prisma/migrations/20261207170000_private_support_attachments/migration.sql`
- `apps/api/src/modules/support.ts`
- `apps/api/src/modules/support-attachments.ts`
- `apps/web/src/features/support.tsx`
- `apps/web/src/features/support/maintenance.tsx`
- `tests/support-attachments.test.ts`
- `package.json`, `package-lock.json`
- `.env.example`, `.gitignore`
- `docs/MAINTENANCE_ISSUE_REPORTING.md`, `docs/MILESTONE_11E_AUDIT.md`

