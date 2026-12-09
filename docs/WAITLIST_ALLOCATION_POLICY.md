# Waitlist allocation policy

## Default ordering

Compatible entries are ordered by configured administrative priority descending, then original `createdAt` ascending, then stable entry ID. New entries use priority zero. Updating preferences does not reset queue time. Priority changes require administrator authorization and a recorded reason/history entry.

## Compatibility

At allocation time the service validates the student account/profile, verification and academic status, assigned phase, attendance/accommodation requirements, current booking state and category. Candidate beds must be released for the exact phase/category, be general inventory, match requested hostel/block/floor/room/capacity preferences, pass the canonical availability preview and not be operationally restricted. Alternatives are considered only when allowed by the student's saved preference.

## Offer policy

Offer validity is configurable through the event policy `waitlistOfferMinutes` (demonstration default: 30 minutes). The deadline is stored by the server and is not extended by notification delay or refresh. A pending offer owns a normal individual hold. Partial unique indexes prevent concurrent active offers for the same entry and the same phase/bed pair.

Preference updates preserve an active entry's original FIFO timestamp. Rejoining after cancellation, closure, ineligibility or allocation starts a new queue position.

## Manual operations

Administrators can adjust priority with a reason, close an entry, filter/search records and request offering to the next compatible student. These actions cannot bypass phase eligibility, category release, protected inventory, maintenance status or canonical allocation checks. Queue metrics are database-derived; a single queue position is intentionally omitted.

## Metric definitions

Offer acceptance rate uses accepted offers divided by offers with a terminal response (accepted, declined or expired), and is unavailable when there are no terminal offers. Active offers and waiting entries are status counts scoped to the requested phase when supplied. These measures do not represent service-level performance.
