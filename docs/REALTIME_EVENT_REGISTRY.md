# Real-time event registry

Socket event name: `domain:event`. Payload: `{ id, type, eventId, phaseId, hostelId, occurredAt }`. It contains identifiers and a timestamp only; clients refetch protected APIs.

| Domain event | Publisher | Scope | State |
| --- | --- | --- | --- |
| `reservation.confirmed` | Phase booking confirmation (including waitlist confirmation through the same service); outbox row is inserted within the booking transaction | Institute admins, eligible same-category phase inventory, assigned hostel staff, owning student | Implemented; core booking propagation passed in disposable browser run `79e26dedfbca`; recovery and broad scope matrix remain unverified |
| `reservation.cancelled` | Student cancellation service | Same scoped rooms | Implemented |
| `hold.created` | Individual phase and legacy hold services | Same scoped rooms | Implemented |
| `reservation.reallocated` | — | Affected students, scoped admins and assigned operations staff | Contract reserved; no confirmed publisher found in this audit |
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

## 12C.3B verification addendum

The 12C.3B browser test replayed the same persisted `hold.created` and `reservation.confirmed` outbox IDs after their first publication. Existing client event-ID deduplication and targeted query invalidation left authoritative rendered booking/inventory state unchanged. The browser-network reconnection scenario confirmed that subscriptions are restored and active queries reconciled after one transient disconnection. See `REALTIME_BROWSER_TEST_REPORT.md` and `REALTIME_RECONNECTION_TESTS.md`. Other registry events and multi-instance distribution were not newly verified.
