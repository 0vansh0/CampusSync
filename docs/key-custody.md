# Key custody foundation

KeyAsset represents a physical key registered to a hostel and room, optionally to an individual bed. KeyCustody records booking, checked-in admission, student, staff issuer, counter, acknowledgement time, issuance time and eventual return timestamp. A partial unique index permits only one active custodian for an exclusive key.

Issuance requires an authorized counter with canIssueKeys, an active checked-in admission, matching hostel/room/bed and an available, non-retired key. Shared keys can be acknowledged for another member of the same booking/admission without creating a second custody record; exclusive keys reject a second active custodian.

Key asset creation exists as an admin API endpoint and basic registration form. Staff can list keys for their checked-in booking and issue a key from the arrival desk. There is no key inventory table/status editor, return/loss/damage workflow, reconciliation task page, or key-custody history screen. Full returns belong to Milestone 6B.
