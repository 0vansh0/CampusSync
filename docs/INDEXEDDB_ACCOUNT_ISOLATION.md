# IndexedDB account isolation

## Defect found

The staff synchronization queue originally called `getAll()` on the entire shared object store and only then filtered rows in JavaScript. It also removed all records older than 30 days, including unresolved check-in, checkout, or key references. The primary key was the bare idempotency key, allowing an avoidable collision across local accounts.

## Correction

The existing database is upgraded to version 2 with a `byUserId` index. Reads query that index first and then enforce both institute and currently assigned counter scope. New primary keys include user, institute and idempotency key; old primary keys remain readable. Retention removes only reconciled records older than 30 days. Interrupted and review-required records are retained until reconciliation rather than silently discarded.

Unit tests cover account/institute/counter filtering and unresolved retention. They do not exercise a real browser IndexedDB migration with authenticated records. Runtime before/after storage inspection is therefore **BLOCKED/NOT VERIFIED**. No account records were deleted or reassigned.

## Limits

Client-side scoping limits accidental cross-account display; it does not turn IndexedDB into a trusted authorization boundary. Server operation-status lookup remains authoritative and rechecks staff/counter authorization. If a staff assignment is revoked, its local item is not shown under the new assignment, while the local reference remains for an authorized recovery path; that workflow needs runtime review.
