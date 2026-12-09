# Live Arrival and Operations Refresh

`useM3` already enables 20-second bounded refetching for operational queries when the shared realtime connection is not live, and stops that polling while live. This change adds staff key, checkout, housekeeping and maintenance query paths to that fallback so those screens reconcile after WebSocket interruption. Focus refetch remains enabled.

Booking outbox events invalidate staff check-in, checkout and hostel-related queries through the shared realtime provider. Events remain small invalidation signals; clients retrieve current records from authorized APIs. Existing filters and pagination remain in query keys.

**Known limitation:** the current transactional outbox only persists booking confirmation, cancellation and hold-created events. Arrival-slot edits, admission, checkout, key custody, readiness and room change/swap events are not all proven to publish domain events in this repository. Their immediate cross-client update is therefore **PARTIALLY IMPLEMENTED**; offline/focus/poll reconciliation is a fallback, not proof of live event delivery. No propagation latency was measured.
