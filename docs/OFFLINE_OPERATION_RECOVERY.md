# Offline operation recovery

The existing Gate-Staff local queue stores minimal operation references before online check-in, checkout, key issuance and return requests. The frontend does not automatically replay these operations. On the synchronization route it queries the authenticated server by idempotency key and current counter; committed results are reconciled, and absence of a commit moves the reference to review for a fresh online lookup. Physical operations remain online/server-authoritative.

The queue upgrade now scopes reads by user index plus current institute and counter assignments and retains unresolved references beyond 30 days. Resolved entries are eligible for cleanup after 30 days. These are local browser records, not authoritative operation state. Runtime lost-response tests and real PostgreSQL verification were not available in this run. Booking-hold recovery is a separate server-backed flow and was not regression-tested here.
