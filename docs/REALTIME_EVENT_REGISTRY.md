# Real-time event registry

Socket event name: `domain:event`. Payload: `{ id, type, eventId, phaseId, hostelId, occurredAt }`. It contains identifiers and a timestamp only; clients refetch protected APIs.

| Domain event | Publisher | Scope | State |
| --- | --- | --- | --- |
| `reservation.confirmed` | Phase booking confirmation (including waitlist confirmation through the same service) | Institute admins, eligible same-category phase inventory, assigned hostel staff, owning student | Implemented |
| `reservation.cancelled` | Student cancellation service | Same scoped rooms | Implemented |
| `hold.created` | Individual phase and legacy hold services | Same scoped rooms | Implemented |
| `inventory.updated` | — | Institute/phase/category/hostel | Contract reserved; no standalone publisher yet |
| `attendance.updated` | — | Student, institute admins, eligible phase | Contract reserved; no publisher yet |
| `eligibility.updated` | — | Student and institute admins | Contract reserved; no publisher yet |
| `booking.window.updated` | — | Institute admins and eligible phase | Contract reserved; no publisher yet |
| `waitlist.updated` | — | Owning student and institute admins | Contract reserved; no publisher yet |
| `room.change.completed`, `room.swap.completed` | — | Affected students and institute admins | Contract reserved; no publisher yet |
| `pass.revoked`, `checkin.completed`, `checkout.completed`, `key.custody.updated` | — | Owning student, authorized institute admins and assigned staff | Contract reserved; no publisher yet |
| `maintenance.created`, `maintenance.updated` | — | Ticket owner, assigned staff and authorized administrators | Contract reserved; no publisher yet |
| `announcement.published`, `notification.created`, `feedback.submitted` | — | Existing resource-authorized recipients | Contract reserved; no publisher yet |

The server derives institute, category, phase and hostel rooms from authenticated database state and does not accept client-supplied room names. Event notices do not include student identity, booking references, room or bed numbers, QR credentials, or invitation tokens.
