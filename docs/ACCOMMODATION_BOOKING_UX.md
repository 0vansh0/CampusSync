# Accommodation booking UX

**Milestone:** 9D review checkpoint  
**Implementation area:** `apps/web/src/features/immersion/portals.tsx`

## Discovery and selection

The Book Accommodation route is distinct from the Overview. It requests the student's eligible phases and current reservations, then only mounts discovery when there is no active reservation. Released hostel counts, available rooms/beds, facilities, floors, blocks, and bed statuses come from the phase availability API. Search and configured facility filters run over the returned hostel data; capacity and available-only filters apply to the returned room/bed list. Availability refreshes when the selected hostel or floor changes and after hold/confirmation actions.

The existing interface represents rooms as labelled schematic room cards and each released bed as a separate control. It is not a floor plan. Room numbers are treated as labels, not as evidence of physical adjacency. A room invitation filters the same standard phase inventory flow and never reserves a bed for the invitee.

## Individual reservation flow

The flow uses the canonical backend operations:

1. Select a released hostel, block (when configured), floor, room, and one available bed.
2. Acknowledge published accommodation instructions.
3. Create an individual temporary hold through the phase booking API.
4. Review the selected hostel/block/floor/room/bed, phase stay dates, and server-provided expiry.
5. Confirm the reservation or release the temporary hold.

The prior UI combined hold creation and confirmation into one click. It now separates these steps. Hold creation does not show a booking success state. The success state appears only after the confirmation API succeeds. Releasing a hold uses the existing student-owned cancellation endpoint; backend policy and ownership checks remain authoritative. If the hold expires or confirmation conflicts, the interface refreshes availability and asks the student to choose again.

The countdown is a convenience derived from the backend expiry timestamp. The server checks expiration during confirmation, so a client clock cannot extend a hold. Refresh does not create or renew the hold; the existing booking appears in My Booking with its original expiry.

## Existing reservation guard

Book Accommodation displays the student's active confirmed, held, or waitlisted claim and does not mount another ordinary discovery journey. Invitation-targeted phase URLs now perform the same active-claim check before presenting inventory. Confirmed students receive booking/pass/roommate shortcuts; held students are directed to review their existing reservation; waitlisted students are directed to their booking status.

## Asset and facilities policy

The asset permission register says the restored IIT Patna/hostel image reuse permission has not been confirmed. Student hostel cards render a configured hostel cover image when present; otherwise they use `hostel-card.webp` as a visibly labeled illustrative fallback, not as a photo of that specific hostel. Facilities and room counts continue to come from configured inventory data; no ratings, capacities, distances, or facilities are invented.

## Remaining UX work

- Separate hostel detail and room explorer routes with meaningful breadcrumbs.
- Add complete textual states for held by current student, held by another student, confirmed, operationally blocked, and maintenance blocked, if exposed by the canonical availability API.
- Add a booking-review route that includes the full student/phase/policy acknowledgement summary. The inline review currently covers selected bed and stay window.
- Verify sticky controls against the four-section mobile navigation and complete the requested mobile browser journey.
- Avoid implying exact timer precision across client/server clock skew; the backend is the authority.
