# Hostel Accommodation Category Policy

## Policy

Student accommodation category is an authoritative enrollment attribute. The supported categories are `MEN` and `WOMEN`. A student with a missing or unrecognized category cannot browse bookable inventory, place or confirm a hold, accept a room invitation, receive a waitlist offer, or complete a category-sensitive room change, swap, pass issuance, or physical check-in.

A hostel is eligible for ordinary student accommodation only when its configured `Hostel.audience` is exactly `MEN` or `WOMEN` after trimming and case normalization. `Unspecified`, blank, mixed, or other values are not treated as a fallback. The application does not infer hostel classification from a name or infer student category from identity details.

## Existing data model

- `StudentProfile.accommodationCategory` is the enrollment category. The existing column is retained; no duplicate gender field was added.
- `Hostel.audience` is the hostel classification. The existing column is retained; no separate classification column was added.
- `PhaseBedAllocation.category` and `ImmersionBedAllocation.category` remain inventory release attributes. A release must match the physical hostel classification.
- Waitlist category, roommate eligibility, and reservation ownership continue to use the existing models.

The schema still stores these values as strings. API validation and the canonical inventory view enforce the supported values for consequential operations. Existing incomplete records are not rewritten or silently classified.

## Enforcement points

`apps/api/src/modules/immersion/accommodation-eligibility.ts` is the shared category validator. It normalizes only `MEN` and `WOMEN`, blocks unknown student classifications, locks the hostel row for shared access during consequential checks, and rejects unclassified or incompatible destinations.

The canonical phase inventory preview rejects category mismatches and unclassified hostels. Student discovery filters on the student's category and the actual hostel audience. Phase and legacy holds, confirmation, roommate invitations, waitlist offers, room changes, swaps, pass issuance, arrival scheduling, and physical check-in revalidate eligibility server-side. QR verification and check-in report an assistance-required condition for an incompatible historical assignment and do not authorize or write physical admission.

The `ImmersionAllocationOperational` view now counts a legacy allocation as conflicted when its hostel has no supported category or the allocation category differs from the hostel. The migration is `apps/api/prisma/migrations/20261207120000_hostel_category_eligibility/migration.sql`.

## Enrollment and administrative correction

CSV/XLSX student import accepts only explicit `MEN` or `WOMEN` values and requires an active hostel category of that value in the selected institute. It does not infer category. The restricted administrator student correction form exposes only those values; updates are audited and refused while the student has an active reservation, hold, or physical admission. The correction requires evidence from an authorized enrollment source.

Hostel create/edit accepts only `MEN` or `WOMEN`. Changing a classification is refused while active releases, bookings, holds, or physical occupancy depend on it. The change is audit logged. Newly imported inventory rows that remain `Unspecified` are deliberately not bookable until an authorized administrator verifies and classifies them.

## Shortage behaviour

No compatible inventory is borrowed from the other category. Existing category-specific waitlist processing and released inventory controls remain the supported options. No new automatic shortage notification or emergency override was added. Emergency reserve beds must originate from a category-matched inventory release; this milestone does not add a separate emergency allocation workflow.

## Institutional data caution

The official [IIT Patna campus tour](https://www.iitp.ac.in/visit/campus-tour) identifies **Asima Girls Hostel** and describes it as accommodation for girls. This supports the public name and `WOMEN` category. It does not provide verified floors, room numbers, bed counts, capacities, inventory releases, or phase-specific booking configuration.

The repository's `demo-girls` record remains an explicitly synthetic fixture. Its seed path generates fictional rooms/beds and phase releases, so it must not be renamed to Asima or presented as actual Asima inventory. The configured database could not be positively identified as a local synthetic database during this task; no database record was changed, no duplicate was created, and no Asima inventory was released. The actual institutional record still needs to be selected and verified in an authorized database before applying the name/category while preserving its identifier and relationships. Do not use the synthetic fixture for that purpose.

An authorized institutional accommodation owner must verify the actual inventory and phase release configuration before the system is used for institutional booking. The application already uses the configured hostel record name in student, administrator, and staff views; no Asima-specific name hardcoding is required once the verified existing record is updated.

## User-facing messages

English and Hindi strings are available for missing student category, incompatible hostel selection, and unclassified hostel states. Category is communicated through text and server responses, not color alone.

