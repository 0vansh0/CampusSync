# Safe reversal policy

No generic undo endpoint is implemented. Existing domain operations use their own correction/cancellation paths and authoritative current-state checks. Confirmed accommodation, physical admission/departure, key custody and completed room swaps must not be reversed by restoring a stale snapshot.

Any future reversible bulk operation must store an operation identifier and prior version/state, re-check current state and dependencies, require permission and a reason, and append a new audit event. Reservation, check-in/out, key-custody, completed relocation and published notification operations require dedicated correction workflows or are irreversible. This milestone adds no reversal action.

