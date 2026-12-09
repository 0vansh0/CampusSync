# Room change workflow

## Lifecycle

`SUBMITTED → UNDER_REVIEW / MORE_INFO_REQUIRED / ALTERNATIVE_PROPOSED → AWAITING_CONFIRMATION → APPROVED → EXECUTING → COMPLETED`, with rejection, cancellation, expiration and conflict-review outcomes. `RoomChangeHistory` records actor, transition, reason and optional details.

## Student and administrator rules

Students may request a change only for their own confirmed, eligible, not-yet-admitted booking. The form records reason category, optional explanation and validated preferences. It does not request medical details. Students already physically checked in are directed to staff for physical relocation; an accommodation request is not evidence of room movement.

Administrators review the existing and proposed allocation, eligibility and availability. A proposal is not a reservation. The student must accept the proposed alternative; the request returns to administrator review and requires an explicit administrator approval before a separate execution action is available. Authorization and availability are rechecked at execution.

## Reservation protection and execution

The original reservation remains confirmed while the request is pending or proposed. Execution revalidates the request, current reservation, phase, destination release/category/maintenance status and competing requests. It uses the canonical booking transaction, replaces the bed allocation, revokes the superseded pass, issues the current pass and records history/notification. On a conflict, the original allocation remains valid.

The implementation does not create a temporary replacement hold when an administrator proposes a bed. This avoids multiple claims, but means another eligible booking can take it before execution; the UI/service must report a conflict and preserve the original booking.
