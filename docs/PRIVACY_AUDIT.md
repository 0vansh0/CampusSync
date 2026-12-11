# Privacy Audit — Milestone 12A Update

## Information inventory

| Data | Purpose | Locations observed | Access class / unresolved issue |
|---|---|---|---|
| Name, institute email, roll number | Identity, enrollment, operational lookup | User/StudentProfile, API and UI | Student self; authorized academic/admin and scoped staff; direct BOLA tests incomplete |
| Programme, batch, semester, verification, eligibility | Academic validation and phase assignment | StudentProfile, academic/eligibility models | Student and authorized academic/admin; retention policy not approved |
| Accommodation category, phase, hostel/room/bed, reservation | Eligibility and stay | Student profile, booking/claim/pass models | Student owner, authorized accommodation/admin/staff; strict backend policy present, full adversarial test missing |
| Arrival slot/delay, physical presence, checkout, keys | On-site operations | arrival/admission/checkout/key custody models | Assigned staff and administrators; physical access tests missing |
| Roommate invitation/preferences/connections/reports | Student coordination and safety | roommate models, token hashes | Consent/compatibility rules in source; complete privacy probes missing |
| Support issue text, attachments, maintenance notes | Resolve accommodation issues | ticket/message/attachment/task models and private storage | Owner, assigned staff/admin; attachment IDOR and content tests incomplete |
| Notifications/feedback/communications | Service updates and evaluation | notification/communication/feedback models | Recipient and authorized admin; suppression/retention/privacy review outstanding |
| Staff identity/assignment/audit | Operational accountability | staff/assignment/audit models | authorized admin/supervisor; detailed retention controls not verified |

## Observed controls

API responses are `no-store`; service worker bypasses API paths. Refresh tokens and pass credentials are persisted as hashes/digests. Student notifications are recipient-scoped in source. Offline pass storage is minimal and owner/institute/booking-scoped, but browser-origin readable. Support attachment downloads use an API route rather than intended public URLs, though authorization has not been adversarially tested here.

## Gaps and required approvals

No approved purpose/retention schedule, student notice/consent package, institutional data-processing arrangement, deletion/subject request workflow, backup expiry policy, breach response owner, or processor register was provided. Arrival-delay free text and support attachments can contain sensitive material; minimize and govern retention. Preferences in browser storage and saved offline passes require shared-device disclosure. Synthetic QA must remain non-delivering externally.

No legal compliance or anonymity claim is made. A qualified institutional privacy/legal review is required before real personal information is processed.
