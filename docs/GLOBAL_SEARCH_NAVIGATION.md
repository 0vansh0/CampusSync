# Global search navigation

## Changes

Search result selection now targets the exact existing record paths for students, bookings, hostels, rooms, beds, support tickets, room-change requests and room swaps. Booking search now carries an event ID and booking ID; the booking list API accepts a validated `bookingId` filter. Support reads `ticketId` from the URL and opens that ticket through the existing support detail API. Accommodation request search carries a request type and ID, which are applied by the admin request API.

## Remaining gaps and security boundary

Immersion and phase search still open their immersion context rather than a phase-specific record view. Staff, department and waitlist results do not yet have fully verified exact-record detail routes. Announcement, audit and report results are not currently part of the search index. The current schema has no administrator-to-institute assignment relation, so institute-level administrator scoping could not be demonstrated; search remains protected by the ADMIN route, and selected records must still be re-authorized by their destination APIs. Authenticated BOLA tests were not available.

Classification: core fixed destinations **IMPLEMENTED BUT NOT VERIFIED**; complete searchable resource coverage **PARTIALLY IMPLEMENTED**.
