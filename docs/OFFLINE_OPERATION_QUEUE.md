# Offline Operation Queue

## Storage and scope

`campussync-gate-operations-v1` is an IndexedDB store. Records are filtered by the currently authenticated user ID and institute IDs derived from active counter assignments. Records older than 30 days are deleted when the queue is read. The store keeps operation type, counter and resource IDs, random idempotency key, timestamps, queue state and a brief server outcome. It does not store pass QR tokens, student identity, access tokens or API responses.

The queue is an interrupted-request ledger, not an offline execution engine. It is opened before check-in, checkout, key issue, or key return is submitted so a lost response can be reconciled. A successful response marks the entry reconciled. A network-unavailable response leaves it interrupted. Other server rejections become review items. If IndexedDB is unavailable, the online authoritative operation may still proceed, but local recovery cannot be promised.

## State transitions

```text
INTERRUPTED -> RECONCILED  (server confirms durable result for same staff/counter/key)
INTERRUPTED -> REVIEW      (no committed result, authorization unavailable, or definite rejection)
```

Queue reconciliation calls the authenticated endpoint `GET /api/immersion/staff/gate/operations/:idempotencyKey?counterId=...`. The endpoint returns only a result belonging to the current staff profile and active counter assignment. It never executes or replays a mutation. A not-committed operation requires staff to rescan/look up current state and complete a fresh online workflow.

## Privacy and device limits

Queue records are filtered in the browser by user and current institute assignment, but browser storage is not secure storage and is not protection against a compromised device or same-origin script. This release does not purge all local queue records at logout because that could destroy unresolved recovery references; another user cannot see them through the queue UI. The object store itself is shared by accounts on the device, and cross-account cleanup/recovery handoff are not implemented.

No background sync is required. Foreground `Sync now` works while signed in and authorized. No claim is made that work synchronizes when the browser is closed.
