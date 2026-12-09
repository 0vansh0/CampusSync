# Student support workflow (Milestone 7 foundation)

## Delivered

- A student can create a support request and review only requests owned by their authenticated student profile.
- Requests may be linked to a confirmed booking owned by that student. The server derives its event, phase and hostel rather than trusting those values from the request.
- Student replies are public conversation messages. Internal notes are omitted from student responses.
- Staff ticket queries are limited to tickets assigned to that staff profile, its assigned hostel, and non-confidential cases. Administrators can review all tickets.
- Staff can reply and transition tickets. Only administrators can reassign staff or change confidentiality. Assignment validates the hostel scope.
- Ticket status changes create a history record and an AuditLog entry in the same transaction. Replying updates first-response time.
- Students may reopen a resolved or closed request within 14 days with a reason.
- JSON payload size and ticket creation/reply/reopen rate are bounded.

## Lifecycle

`OPEN → ASSIGNED → IN_PROGRESS → WAITING_FOR_STUDENT → IN_PROGRESS`, with escalation, resolution, closure and constrained reopening transitions. The transition allow-list lives in `apps/api/src/modules/support-rules.ts`. Invalid transitions return 409. Student reopening is further limited to 14 days.

## Endpoints

All endpoints require an authenticated session and JSON mutation requests.

| Method | Endpoint | Access | Behavior |
| --- | --- | --- | --- |
| GET | `/api/support/student/tickets?page=&limit=` | Student | Own paginated requests |
| POST | `/api/support/student/tickets` | Student | Create request; optional owned confirmed `bookingId` |
| GET | `/api/support/student/tickets/:id` | Owner | Request and public conversation |
| POST | `/api/support/student/tickets/:id/messages` | Owner | Add public reply |
| POST | `/api/support/student/tickets/:id/reopen` | Owner | Reopen within 14 days with reason |
| GET | `/api/support/admin/tickets` | Admin | Paginated/filterable queue |
| GET | `/api/support/staff/tickets` | Staff | Assigned, hostel-scoped, non-confidential queue |
| GET | `/api/support/{admin,staff}/tickets/:id` | Admin / scoped staff | Ticket conversation and permitted history |
| POST | `/api/support/{admin,staff}/tickets/:id/messages` | Admin / assigned staff | Public reply or internal note |
| PATCH | `/api/support/{admin,staff}/tickets/:id` | Admin / assigned staff | Transition status with mandatory note; admin-only assignment/confidentiality |
| GET | `/api/support/admin/command-centre` | Admin | Live operational counts, optionally scoped by phase/hostel |
| GET | `/api/support/admin/phases/:id/closure-check` | Admin | Read-only phase closure blockers and warnings |

List filters include `status`, `hostelId`, `phaseId`, `q`, `page`, and `limit`. Max page size is 100.

## Limits and remaining work

This is not a full case-management/SLA product. Department routing, response/resolution SLA timers, auto-escalation jobs, attachments, student feedback, satisfaction surveys, office assignment, specialist access scopes, ticket deduplication, scheduled notices, and real-time queue updates are not implemented. Staff can see assigned tickets only; there is no unassigned queue workflow. Notification delivery is not wired to support changes. The UI supports student ticket creation/replies and staff/admin queues, replies, and status transitions; assignment and confidential-case administration are currently API-only. Verify current local privacy requirements before any deployment.

The database migration must be applied with `npm run db:migrate`. No migration was applied as part of this code change.
