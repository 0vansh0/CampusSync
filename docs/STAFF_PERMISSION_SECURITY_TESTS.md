# Staff Permission Security Tests — Milestone 12C.2

## Executed

In disposable run `480bfcaed0a3`, the PostgreSQL-backed inventory suite passed 9/9. It verified the authenticated staff fixture lists only its assigned Hostel A, direct out-of-assignment hostel and room identifiers return 404, a filtered room list returns zero records, private inventory notes are omitted, inventory mutation as staff is denied, and admin-only activity access is denied. The immersion suite also passed wrong-role checks and returned 404 for staff assigned outside the requested event/operational scope.

## Not executed

This run did not revoke a live staff assignment and then reuse the same active session, nor did it test each `canVerify`, `canCheckIn`, `canIssueKeys` and `canConfirmReadiness` permission against every counter. Housekeeping, maintenance, inspection, key return/transfer and physical checkout authorization were not comprehensively probed. No generic STAFF role is claimed to authorize those operations; the report only records tested scenarios. AUTHZ-01 remains open.
