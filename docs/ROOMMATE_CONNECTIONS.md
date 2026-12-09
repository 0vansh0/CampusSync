# Roommate connections

Connections are pair-specific and phase-specific. Student IDs are canonicalized in lexical order; a unique constraint prevents duplicate rows for the same pair and phase. The requester must be verified/active/eligible and both sides must have discovery consent, compatible institute, phase, and accommodation category. Only the other participant can accept or decline; only the requester can cancel a pending request; either participant can remove an accepted connection. Conditional status updates reject stale concurrent actions. Blocking terminates active pending/accepted connections across phases and writes an actor-attributed history entry for each successful transition.

States currently implemented are `PENDING`, `ACCEPTED`, `DECLINED`, `CANCELLED`, `REMOVED`, and `BLOCKED`. There is no expiry state or expiry job yet. `RoommateConnectionHistory` records transitions and actor IDs. Database checks constrain supported states and requester/responder participation; migration is additive and must be reviewed/applied through the normal deployment migration process.

Request creation and acceptance/decline enqueue durable in-app `Notification` rows in the same transaction as the status change. External email/SMS/WhatsApp sends are not triggered by this feature. Existing secure room invitation links/codes and independent booking remain intact.

No PostgreSQL concurrency, API authorization, notification delivery, or browser lifecycle scenario has yet been verified in this implementation run.
