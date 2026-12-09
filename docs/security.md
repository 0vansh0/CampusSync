# Security notes

CampusSync is an unofficial prototype and contains synthetic demo records only. Authentication uses hashed passwords, short-lived bearer access tokens, rotating refresh cookies, same-origin mutation checks and role authorization. Never deploy with demo credentials or production demo mode.

Milestone 6 adds opaque random QR tokens stored as SHA-256 hashes, authenticated staff verification, assigned counter permissions, hostel/phase scope checks, identity attestation, rate limits, audit events, idempotency keys and relational occupancy/key constraints. See digital-pass-security.md and check-in-operations.md.

Known gaps: no external institute identity provider; the PDF endpoint reissues the pass; old event-level/group booking paths are not proven to always link a phase; scanner and PostgreSQL concurrency behavior lack integration verification here; no outbox-backed live event delivery. Milestone 11D adds a staff-scoped, identifier-only foreground reconciliation queue for interrupted check-in, checkout and key-custody requests; it does not authorize offline execution or prove physical state. Do not use real student identities or treat staff attestation as verified identity-provider authentication.
# Milestone 7 support security additions

Support mutations require authenticated JSON requests and are limited to 32 KiB at the support router. Ticket creation/replies/reopen actions are rate limited. Student ownership is derived from the session's student profile. If a booking is supplied, the server verifies ownership and confirmed/non-cancelled state, then derives the booking's event, phase and hostel. Staff scope is based on assigned ticket and hostel; confidential cases are hidden from staff. Internal messages are excluded from student queries. Administrative ticket changes, messages and lifecycle history are recorded transactionally.

This does not constitute a deployment security audit. There are no attachment uploads, external notifications, granular support departments, SLA workers, or tamper-evident audit log. See [support limitations](student-support.md#limits-and-remaining-work).

