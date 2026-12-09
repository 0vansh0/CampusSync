# Staff Reconciliation

When a physical-operation response is lost, the queue keeps its original operation identifier and resource/counter references. On `Sync now`, the server checks for a durable admission, checkout, key issue, or key return created by the same staff profile at the same assigned counter. It returns the committed operation and booking reference only, or `NOT_COMMITTED`.

Committed outcomes become reconciled. An absent outcome becomes review-required with instructions to rescan or perform a new online verification. The client does not blindly resend physical actions, and stale local state cannot overwrite server state. Permission removal or inactive counter assignment prevents reconciliation. Current booking/room/key details must be refreshed through normal authorized screens before a new action.

Checkout cannot be finalized until server-side key-return rules are satisfied or an authorized exception is supplied. Conflict resolution currently means refresh/rescan/request assistance; no force-sync control exists.
