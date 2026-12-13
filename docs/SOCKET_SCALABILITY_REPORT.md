# Socket scalability report

The separate realtime browser regression passed in disposable run `ea3c1c7a998c`: one booking was rendered without manual refresh in administrator and assigned staff views, eligible Student B saw the bed unavailable, and an unrelated student received no private reservation event. The recorded outbox-created-to-render assertion proxy was 2,060 ms for one sample; it is not a browser paint timestamp and does not establish p95.

No concurrent Socket.IO client ramp, sustained connection count, connection-establishment distribution, reconnect storm, multi-instance adapter, or socket memory scaling test was run. Only single API instance behavior was observed. The event/connection scalability target is UNVERIFIED; no horizontal scaling claim is made. See `docs/REALTIME_BROWSER_TEST_REPORT.md` for the browser run evidence.
