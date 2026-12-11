# Real-time Reconnection Tests — Milestone 12C.3

**Status: NOT EXECUTED.**

Successful run `79e26dedfbca` established normal authenticated subscriptions and booking event delivery. It did not disconnect/reconnect observer sockets or intentionally miss events. No recovery duration is measured. Source behavior that invalidates active user queries after `subscriptions:ready` is not runtime recovery evidence.

Outstanding isolated QA scenarios:

1. Disconnect an observer, commit a booking in another browser context, reconnect, and verify authoritative admin/staff/student views reconcile.
2. Restart the disposable API/outbox worker with a committed pending event and verify publication recovery.
3. Expire/revoke a synthetic session and verify private event delivery stops.
4. Switch accounts and verify old socket listeners, subscriptions, and cached data are removed.

## Milestone 12C.3B — browser network recovery

Run `fb1ed5fbae0f` first attempted true browser-context network loss during a booking and failed. The rendered error context showed the protected portal had fallen back to “CampusSync is temporarily unavailable” instead of recovering. Inspection identified that `connect_error` always invoked `restoreSession()`. On a transient network failure this failed HTTP refresh cleared a still-valid in-memory session.

`apps/web/src/services/realtime.tsx` now invokes session refresh only for the server's explicit `Authentication required` socket rejection. Other transport errors keep the current authenticated session and allow Socket.IO's existing reconnection policy to retry. On `subscriptions:ready`, active user queries are invalidated and re-fetched from the API.

The same test passed in disposable run `4a9e86896402`: admin reservation, admin dashboard, staff expected arrivals, and Student B remained open while observers were taken offline. Student A confirmed a reservation; observers were brought online and the three interfaces returned to `Live updates`, with the missed reservation state rendered and no manual page refresh. The student inventory remained unavailable for the confirmed bed. This verified one browser/network recovery scenario, not API process restart, service-worker interference, session expiry/revocation, multi-instance recovery, or the whole reconnect matrix. Recovery elapsed time is bounded by the Playwright assertion timeout but was not separately instrumented; no reconnect latency statistic is claimed.

RTA-01 remains open pending the remaining recovery and measurement criteria.
