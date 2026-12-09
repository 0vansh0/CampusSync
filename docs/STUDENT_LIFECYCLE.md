# Student lifecycle and next action

**Milestone:** 9D review checkpoint

## Authoritative inputs

`StudentDashboard` combines `/api/student/dashboard`, `/api/immersion/student/phases`, and `/api/immersion/student/bookings`. It chooses the backend-assigned eligible phase, with a time-based fallback only among phases the backend already returned as eligible. Accommodation dates come from that phase's check-in/accommodation start and checkout/accommodation end, formatted in its event timezone. Admission state comes from the physical admission record, not reservation status alone.

Attendance updates use the phase registration API and invalidate the student dashboard, phase, and booking queries after a successful response. A failed response leaves the prior state visible and reports an error.

## Current primary-action precedence

The Overview selects one primary action in this order:

1. No assigned eligible phase → support/eligibility help.
2. Attendance is not confirmed and no current claim exists → confirm attendance only while registration is open; otherwise show support.
3. Waitlisted → review waitlist/booking status; do not imply a bed is confirmed.
4. No reservation and booking opens in the future → show the opening time as a disabled status.
5. No reservation and booking is open → Book accommodation.
6. No reservation and booking is closed → support or the current booking options state.
7. Physical checkout exists → booking history.
8. Physically checked in and departure is near → Start checkout.
9. Physically checked in → Manage campus stay.
10. Arrival is within three days or has started → digital pass and arrival.
11. Otherwise, confirmed reservation → invite eligible friends to book independently.

The waitlist case was explicitly added to avoid falling through to the confirmed-reservation invitation action. This action resolver remains inline in `dashboard.tsx`; extraction into a separately unit-tested lifecycle policy is future work.

## State interpretation

| State | Source used by current student pages |
| --- | --- |
| Eligibility / assigned phase | Backend-filtered student phase endpoint |
| Attendance | Phase registration |
| Booking window | Phase `bookingOpen` / `bookingClose` and backend booking response |
| Hold | Student booking `status` and `holdExpiresAt` |
| Waitlist | Student booking status where a booking record is returned; waitlist entries also exist in backend |
| Confirmed reservation | Student booking status and reservation dates |
| Physical arrival | Admission `checkedInAt` |
| Departure | Admission checkout `departureAt` |
| Pass | Secure digital-pass API status / QR payload |
| Arrival appointment | Current arrival-slot reservation |

## Gaps

The current precedence does not expose every proposed state as a distinct overview action (for example, explicit assistance-required routing and a full post-stay feedback flow). The API's waitlist representation should be reconciled with the reservation list so an entry without a `StudentBooking` cannot be mistaken for a confirmed stay. Browser tests across all lifecycle states remain outstanding.
