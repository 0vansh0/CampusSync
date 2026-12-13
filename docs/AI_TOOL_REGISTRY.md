# Assistant Tool Registry

The registry lives in `apps/api/src/modules/assistant/tools.ts`. It is a fixed TypeScript list of role-scoped tools, not a database query language or model-provided function registry. Student conversations accept only a bounded question and locale; the server resolves a tool and validates a typed invocation with an empty strict argument object. The client cannot supply account IDs, roles, filters, or tool parameters.

| Tool | Canonical source | Returned information |
| --- | --- | --- |
| `getMyProfile` | Own `StudentProfile` relation | Verification/academic state, accommodation category, programme/batch/semester summary. |
| `getMyPhase` | Existing `studentPhases` service | Own eligible published immersion phase, schedule, registration and open/closed status. |
| `getMyBooking` | Own `StudentBooking` rows | At most five recent/current records; no expired holds. |
| `getMyDigitalPassStatus` | Existing `passMetadata` service | Latest status only; no QR token or credential. |
| `getEligibleAccommodation` | Existing `studentPhases` and `phaseAvailability` services | Eligible phases and compatible available-bed totals. |
| `getAssignedArrivals` | Current counter assignments and confirmed bookings | Aggregate count for assigned phase/hostel pairs; not physical admission count. |
| `getRoomReadiness` | Current readiness assignments and `RoomReadiness` | Status aggregates for assigned phase/hostel pairs. |
| `getTurnoverSchedule` | Current assignment and `TurnoverPlan` | Phase schedule only; no hostel-specific task detail is claimed. |
| Admin summaries | No query | Fail-closed notice until institute scope exists. |
| `searchApprovedPolicies` | `ApprovedKnowledgeSource` interface | No results until an approved corpus is configured. |

Student conversation endpoints persist owner-scoped messages. `GET /api/assistant/conversations/latest` is scoped by authenticated `userId` and current institute; `POST /api/assistant/conversations` creates a conversation; `POST /api/assistant/conversations/:id/messages` appends one user question and its response; `DELETE /api/assistant/conversations/:id` deletes the owned conversation and cascaded messages. Create/message/delete routes are limited to 20 requests per authenticated user per minute. Creation is capped at ten conversations per user/institute. Database-backed ownership tests remain pending until an authorized disposable PostgreSQL runner is available. Admin conversations are not available because admin institute scope has not been established.

Every result includes a source label and observation timestamp. The result schema is strict, limits field sizes, requires `readOnly: true`, and reports provider readiness honestly. Student conversations persist; assistant operational tools have no write capability. Admin summary tool identifiers remain fail-closed placeholders and do not query records.

## 12E.3A.1 verification status — 2026-12-12

No tool was executed against a live disposable database in this pass. Existing tool unit tests remain mocked evidence only. Actual student ownership, institute isolation, role denial, inventory response, and Digital Pass response behavior through authenticated HTTP routes are still pending isolated PostgreSQL-backed verification. The approved policy corpus remains unavailable, and no citation or policy deadline was newly asserted.
