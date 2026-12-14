# CampusSync student experience

**Milestone:** 9D review checkpoint, 5 December 2026  
**Status:** Existing student workflows reviewed; targeted booking and lifecycle corrections applied. This is not a claim that the full milestone is complete.

## Current journey

1. `/student/overview` is the personalized overview. It reads the student's profile, eligible phase assignments, attendance registrations, reservations, admission state, and notifications from authenticated APIs.
2. `/student/accommodation` shows the assigned phase and released-hostel search. Search, configured facility and availability filters, capacity filters, room exploration, and bed selection use the phase availability response.
3. A student selects one bed, acknowledges the published accommodation instructions, creates an individual temporary hold, reviews the held room and stay, and explicitly confirms or releases that hold. The server remains authoritative for hold expiry and confirmation.
4. `/student/bookings` displays the current reservation, QR pass, arrival scheduling and delay reporting, checkout, and a collapsed history of inactive records. Query views expose pass, arrival, and history sections.
5. `/student/roommates` creates secure invitations from an existing confirmed booking. The invitee must authenticate and independently select and confirm a bed.

## Route map

| Student route | Current responsibility |
| --- | --- |
| `/student` | Redirects to `/student/overview`, except the legacy `?view=accommodation` redirect. |
| `/student/overview` | Personalized lifecycle overview and primary action. |
| `/student/accommodation` | Released inventory discovery and inline room/bed selection. |
| `/student/immersions/phase/:phaseId` | Invitation-targeted phase inventory. Existing confirmed, held, or waitlisted claims now route to their current booking instead of offering another bed. |
| `/student/bookings` | Current reservation and stay operations. |
| `/student/bookings?view=passes` | Pass view. |
| `/student/bookings?view=arrival` | Arrival/departure view. |
| `/student/bookings?view=history` | Reservation history. |
| `/student/roommates` | Room invitations and consent-aware coordination. |
| `/student/support` | Support cases and assistance. |
| `/student/profile` | Profile and browser-local preferences. These preferences are not institutional records. |

The actual navigation metadata currently contains more than four student entries (Overview, Book accommodation, My booking, My roommates, Digital pass, Arrival and departure, Help and support, Booking history, Settings). The requested four-section navigation is not present in the audited source, so it was left unchanged rather than replacing the current navigation as part of an accommodation-flow correction.

## Data and authority

- Phase assignment and registration: `GET /api/immersion/student/phases`.
- Released inventory: `GET /api/immersion/student/phases/:phaseId/availability`; the API filters by assigned student category, active general-pool phase allocation, maintenance and date-conflicting reservations.
- Holds, confirmation, cancellation, invitations, passes, arrival slots, and checkout use authenticated student APIs. Client identity and phase identifiers are revalidated by the backend.
- Operational times are formatted with the phase/event timezone returned by the API.
- Hostel listing cards render a configured hostel cover image when present; otherwise they use the permission-unconfirmed `hostel-card.webp` as a visibly labeled illustrative fallback, not as a photo of that specific hostel.

## Milestone 11I.2 stabilization checkpoint — 9 December 2026

- Added deep-linkable `/student/accommodation/:hostelId` and `/student/accommodation/:hostelId/rooms/:roomId` routes. Both reuse the assigned-phase availability service and preserve the booking engine. Hostel and room identifiers are validated by that backend endpoint against the student's category and phase.
- The room view remains explicitly schematic; it uses configured room, floor and bed records and does not imply a physical floor plan.
- Availability now distinguishes available beds, another active hold, confirmed reservation, maintenance restriction, protected inventory and other unavailable states. The student's own held bed is identified in the review context. Booking remains server-authoritative.
- Added a dedicated `/student/stay/pass` route while retaining older `/student/bookings?view=passes` links. Added a student `.ics` stay export using the configured accommodation dates and optional reserved arrival slot.
- Added an eligible waitlist entry/status panel using the existing phase waitlist API.
- The existing 11I.1 hold rehydration still derives bed ownership and expiry from authenticated server booking records. In this checkpoint, active holds also disable fresh bed selection until the booking query resolves.
- The four-section primary navigation redesign remains out of scope; current metadata retains its existing student links.
- Authenticated booking and mobile flow verification could not run because the production preview backend session restore returned service unavailable, and the configured database was refused by the integration suite's `_qa`/`_test` safety guard. See `MOBILE_STUDENT_TESTING.md` and `archive/MILESTONE_11I_2_AUDIT.md`.
