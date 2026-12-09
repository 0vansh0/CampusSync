# Staff Offline Reconciliation

The local IndexedDB queue is scoped to the signed-in user and authorized institute IDs derived from active counter assignments. It stores operation type, resource/counter references, timestamp and idempotency key; it does not store a student name, roll number, raw QR token or session credential. Entries older than 30 days are removed when read.

On reconnection, interrupted records are checked against the server by idempotency key. A committed operation is marked reconciled; a missing committed result is marked for staff review. The queue does not blindly replay admission, checkout or key operations. Review/interrupted items are now surfaced on the staff command home and link to the queue.

**Known limitation:** local IndexedDB is device storage, not tamper-proof storage; browser/account switching, logout cleanup, multi-tab lost-response handling, and service-worker update scenarios have not been validated end-to-end here. Queue records are not globally visible from every staff route; the alert is shown on command home and the queue itself persists across refresh for the same account/device.
