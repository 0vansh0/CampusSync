# Transaction Concurrency Audit — 12C.4

`apps/api/src/modules/inventory/core.ts` wraps `inventoryWrite` operations in PostgreSQL transactions and takes transaction-scoped advisory lock `94750261`. Existing `tests/immersion.integration.test.ts` includes hold/bed claim concurrency coverage; disposable run `cc3ffb80ac59` executed that suite (13/13 passed). In `dd0401325244`, simultaneous check-in requests from two separately authenticated authorized staff accounts produced exactly one active PhysicalAdmission row. This used the existing serialized write transaction and verifies the tested application path only.

No key custody, checkout, hold-expiration/confirmation, cancellation/waitlist, room-change/swap, or emergency-allocation race was run. Broad last-bed contention was not repeated. TX-01 remains OPEN. Constraint existence and source transaction boundaries do not replace runtime contention results.
