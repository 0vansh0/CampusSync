# Worker lease recovery tests — 12D.1B

## Status

No worker container or disposable PostgreSQL target was started. Singleton lease acquisition, competing worker rejection, 10-second heartbeat renewal, 45-second lease expiration, replacement ownership, database outage, stale worker resumption, job retry, and graceful shutdown are **NOT VERIFIED**.

Static implementation review: worker claims the `background` row only after lease expiry; renewal is conditional on matching `instanceId` and an unexpired lease; the scheduler invokes `renewLease` before each cycle; `inventoryWrite` retains its PostgreSQL advisory transaction lock; scheduled job state is processed in the existing transaction; communication delivery claims use `FOR UPDATE SKIP LOCKED` and bounded attempts. These observations are not execution evidence and do not establish exactly-once side effects or fencing against a worker paused inside an in-flight operation.

## Safe verification procedure

After staging exposure is cleared for a private synthetic run, use its unique `STAGING_RUN_ID` and verify in PostgreSQL: active `instanceId`, status, `heartbeatAt`, `leaseUntil`, and `lastJobSuccessAt`. Start one worker, then a second against the same disposable database; assert the latter exits and does not alter job state. Stop the first gracefully and assert lease release; repeat with an ungraceful termination, wait beyond 45 seconds, start a replacement and verify exactly one owner. Exercise database loss and a paused stale worker with a controlled, run-only test seam before claiming stale-owner safety. Reconcile scheduled job rows and outbox side effects before removing only the run-owned resources.

No production test seam or public worker control endpoint was added.
