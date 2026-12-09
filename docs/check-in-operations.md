# Check-in operations

## Staff workflow

1. Choose an active counter assigned to the authenticated staff account.
2. Scan an allotment QR or enter an exact booking reference/roll number. QR decoding is in the browser; the server is authoritative.
3. Review the relevant synthetic identity, phase, dates and assigned bed.
4. Confirm identity was checked against the displayed profile.
5. Record room/bed readiness and submit check-in. A non-ready room, inactive bed, maintenance restriction, phase mismatch, hostel mismatch, invalid pass, cancelled booking or closed check-in window blocks admission.
6. Where counter permission allows it, issue one registered physical key to the checked-in booking.
7. Use Process next student to continue the desk workflow.

The staff UI provides browser QR scanning, camera permission failure feedback, and manual fallback. Browser scanning requires HTTPS or localhost and camera permission. Physical-device testing was not performed.

## Admission record

PhysicalAdmission is separate from StudentBooking. It captures booking, bed, pass, counter, staff, identity method/outcome, timestamps, state, notes and unique idempotency key. A unique booking constraint and partial unique checked-in-bed index prevent duplicate admission and concurrent physical occupancy. Mutations use the transaction-scoped PostgreSQL advisory lock shared with booking/inventory mutations.

Readiness is recorded at exactly one room or bed scope. The newest bed approval takes precedence over room readiness. When a non-ready result is recorded for a confirmed booking, an open assistance case is created if one does not already exist.

No external ID check, live occupancy feed, analytics panel, offline admission or comprehensive reconciliation workflow is implemented. After a network interruption, staff must refresh server state and must not assume success.
