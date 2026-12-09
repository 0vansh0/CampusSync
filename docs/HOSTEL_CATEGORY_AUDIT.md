# Hostel Category Audit

## Audit scope and evidence

Source reviewed: Prisma schema, student import, academic administration, inventory CRUD and import, immersion publication and release, phase and legacy booking, waitlist, roommate matching and invitations, room changes/swaps, digital passes, arrival/check-in, and capacity calculations.

Database inspection was attempted read-only. The configured local PostgreSQL service was not reachable in this environment; Docker was not available to start the local database. No database writes, migration, reset, reclassification, booking, or cleanup were performed. Therefore current student/hostel/reservation counts and the actual live institutional classifications are unknown.

## Confirmed source findings

| Area | Finding | Correction |
|---|---|---|
| Student category | `StudentProfile.accommodationCategory` is a string defaulting to `UNSPECIFIED`; import previously accepted arbitrary text. | Import and administrator update now require `MEN` or `WOMEN`. Unsupported existing values remain unchanged and are blocked from ordinary booking. |
| Hostel category | `Hostel.audience` is the existing classification field; synthetic bulk inventory can be created as `Unspecified`. | New/edit API validation accepts only `MEN`/`WOMEN`; unclassified imported inventory is excluded from bookings and release. |
| Release | Release selection could request a category different from the selected hostel's audience. | Release preview now reports a category conflict; no mismatched release can be published through that path. |
| Phase availability | Allocations were matched to student/allocation category but not always to actual hostel audience. | Discovery queries now require the actual hostel category; canonical preview rejects direct identifier/category manipulation. |
| Holds/confirmation | Student category was checked against allocation, but a legacy allocation could disagree with its hostel. | Both phase and legacy paths revalidate the bed's hostel category at hold and confirmation. |
| Roommate discovery/invitations | Matching used category equality but could rely on historical arbitrary strings or allocation metadata. | Only supported categories can discover/connect; invitation create/lookup/accept validates the host room classification and individual bed inventory. |
| Waitlist | Offers were chosen by queue/allocation category. | Queue category is checked against the student; canonical preview and hostel lock validate the actual destination before offer hold creation. |
| Room change/swap | Existing flow checked released category and operational state. | Source/destination checks now reject unclassified or incompatible hostels; existing reservations remain unchanged if validation fails. |
| Gate/pass | Pass/check-in verified reservation and phase but not category consistency. | Pass issuance, arrival scheduling, QR verification, and manual/QR physical check-in check current student and hostel categories. Mismatch returns assistance-required and does not record admission. |
| Forecast | Category summaries used allocation category; legacy operational view omitted hostel/category mismatch. | Release capacity summaries attribute physical inventory to configured hostel category and mark mismatches conflicted. A migration updates the legacy operational view. |

## Read-only discrepancy report

Authorized administrator API: `GET /immersion/admin/accommodation/category-audit` (under the existing authenticated administrator router). It returns identifier-only discrepancy records for:

- Missing/unsupported student categories.
- Unclassified hostels.
- Reservation/hold category mismatches.
- Waitlist offer category mismatches.
- Active roommate connections with incompatible categories.

Access is audit logged. It does not alter or remediate records. The endpoint has been typechecked but could not be run against PostgreSQL in this environment.

## Classification status

The source seed includes synthetic entries such as `demo-raman` and `demo-girls`. These are test fixtures, not verified IIT Patna classifications. Current database values could not be read. No actual hostel is marked as institutionally verified by this report. Obtain explicit classification confirmation from an authorized institutional accommodation owner before production use.

## Known gaps

- Existing live data has not been queried, so no record-level discrepancy count is available.
- No physical institutional classification evidence was available.
- No emergency accommodation allocation endpoint/service was found; protected emergency inventory is represented through categorized reserve pools.
- No distinct assisted-booking service was found in the inspected immersion API. Existing ordinary reservation authorization remains authoritative; an assisted workflow must use the same validator if introduced later.
- PostgreSQL migration has not been applied. The local database must be verified and backed up before applying it.

