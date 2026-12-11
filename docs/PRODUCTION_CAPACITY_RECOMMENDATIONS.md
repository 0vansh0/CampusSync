# Production capacity recommendations — Milestone 12C

No supported concurrent-user or transaction capacity can be recommended from the current evidence. Do not advertise a numeric capacity.

Before sizing production, establish a clean synthetic QA fixture; run an arrival-rate load tool from a separate generator; model student reads, booking writes/conflicts, administrator search/report, staff scan/arrival, and sockets; capture API CPU/RSS, event-loop delay, PostgreSQL CPU/RSS/active connections/locks/slow queries, worker backlog, error rate, and latency percentiles; repeat at representative concurrency and longer duration. Validate multi-instance Socket.IO distribution and database pool sizing. Use measured production topology rather than local laptop/container limits. Keep booking integrity and authorization as hard gates.
