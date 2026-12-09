# Booking hold review and refresh recovery

The review rehydrates from the authenticated `GET /student/bookings` response. It filters to the current student's unexpired `HOLD` and assigned phase interval, then uses the backend record for booking ID, bed ID/location and original `holdExpiresAt`. It does not create a new hold or persist a client-controlled expiry.

While the student's own booking query is pending or failed, bed selection and hold creation are disabled. An error/retry message explains that the current reservation must be checked before a new hold can be created. Expiry clears stale local review selection and refetches canonical availability. Confirmation remains guarded by both the displayed expiry and the server transaction; a lost response is handled by reviewing authoritative booking state.

This behavior was exercised in the preceding 11I.1 checkpoint with a local browser flow (create hold, refresh, resume same bed and same server expiry, release). In Milestone 11I.2 it was preserved and hardened with the query-ready gate, but the end-to-end scenario was not rerun because a safe `_qa`/`_test` database was unavailable. Backend idempotency and transaction protections were not changed here.
