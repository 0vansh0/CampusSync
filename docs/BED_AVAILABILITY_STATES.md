# Canonical bed availability states

The phase availability API remains the authority. It combines active phase release, student accommodation category, booking claims and `phaseInventoryPreview` restrictions. The student client only renders the returned state; hold and confirmation endpoints revalidate inventory in the backend.

| API state | Meaning in student interface | Selectable |
|---|---|---|
| `AVAILABLE` | Available | Yes, subject to attendance, accommodation request and booking window |
| `HELD` | Temporary hold | No |
| `BOOKED` | Confirmed reservation | No |
| `MAINTENANCE` | Maintenance / scheduled restriction | No |
| `PROTECTED` | Protected inventory | No |
| `UNAVAILABLE` | Other operational/release restriction | No |

The state mapper prioritizes a current hold or confirmed reservation, then operational status and sanitized restriction class. It emits no occupant identity, booking reference, invitation secret or support detail. Hostel totals count only canonical valid, unclaimed beds; rooms count once when they have at least one such bed. A confirmed reservation is not represented as physical admission.

The UI includes text and accessible labels in addition to color. A student's own held bed is associated with the authenticated booking response and shown in the hold review. Unit tests verify the state mapping; PostgreSQL/API state parity remains unverified because the test database safety check blocked integration tests.
