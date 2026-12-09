# Feature completeness matrix

Status reflects this audit’s evidence, not prior milestone labels. **Implemented and verified** is reserved for behavior actually exercised in this audit; static code inspection is identified explicitly.

| Feature | Status | Evidence / gap |
|---|---|---|
| Public schedule projection | Implemented but not verified | Source and prior 8A local endpoint evidence reviewed; no current browser/API request. |
| Authentication password hashing and generic errors | Implemented but not verified | Source review; no live database login this audit. |
| Session restore / refresh rotation / logout | Implemented but not verified | Source review; no current DB workflow. |
| Password recovery | Not implemented | No recovery/reset API or flow found. |
| Production demo-user rejection | Implemented but not verified | Source guard in auth; no production API execution. |
| Development clock | Implemented and verified (bundle isolation) | Frontend now mounts only in DEV; rebuilt bundle lacks route string. Backend route is environment gated in source. |
| Student/admin/staff authorization | Implemented but not verified | Role middleware and selected resource checks inspected; direct API testing omitted. |
| Individual booking and hold engine | Implemented but not verified | Service code and PostgreSQL range constraints inspected; no DB write/concurrency test. |
| Roommate invitations | Implemented but not verified | Token hashing, eligibility and ownership checks inspected; no invite scenario run. |
| Waitlist / protected inventory | Implemented but not verified | Source/schema inspected; offer and reserve bypass tests omitted. |
| Digital pass and QR verification | Implemented but not verified | Hash-based random token and active reservation checks inspected; no QR attack cases run. |
| Staff check-in | Implemented but not verified | Assigned counter, phase, hostel and permission checks inspected; no physical admission test. |
| Checkout / key custody / turnover | Implemented but not verified | Service source and constraints inspected; no physical workflow test. |
| Support cases | Partially implemented | Ticket foundation exists; assignment/SLA/notification coverage incomplete in 9H audit. |
| In-app student notifications | Partially implemented | Existing recipient scope and student controls; admin/staff feed and complete event coverage absent. |
| Background reminders | Partially implemented | Durable job polling exists; reminder coverage/retries and multiworker guarantees are incomplete/unverified. |
| Announcements | Partially implemented | Event/batch, draft/published/scheduled/archive states exist; preview, expiry and broader targeting absent. |
| Feedback | Not implemented | No structured feedback workflow/schema found. |
| Localization | Deferred | No verified English/Hindi resource system. |
| Push/email/WhatsApp | Deferred | No provider delivery infrastructure verified; WhatsApp appropriately deferred. |
| PWA static shell | Implemented but not verified | Worker source limits caching to static assets and bypasses APIs; no browser offline/update test. |
| Offline pass and staff operation recovery | Not implemented | Prior 9G audit states offline pass/drafts/reconciliation are absent. |
| Demo credentials in production bundle | Implemented and verified (narrow scan) | Rebuilt asset scan found no known password/email pattern. |
| Campus photo permission | Blocked | Permission register states written reuse permission is unconfirmed. |
| Production deployment | Blocked | No target infrastructure to inspect or test. |

## Intentionally removed / preserved

- Dark mode and appearance switching: intentionally removed by product direction; no reintroduction observed.
- Collective group booking: unsupported legacy endpoints return 410; individual booking remains the ordinary flow. Historical group records are retained by schema.
- Development fixtures and test controls remain development-only by design; seeded synthetic data is not treated as production data.
