# Milestone 6 performance benchmark status

No Milestone 6 pass, slot, check-in, occupancy, key-custody, or operational analytics benchmark was executed. No Milestone 6 QA dataset or PostgreSQL service is available in this environment. Milestone 2 inventory measurements in inventory-performance.md are unrelated and must not be interpreted as M6 measurements.

To complete benchmarking, provision isolated QA PostgreSQL, apply migrations, seed several thousand synthetic students and phase-scoped bookings, then record dataset counts, hardware, concurrency, p50/p95/p99 latency, throughput, transaction conflicts and counts of overbooked slots, duplicate admissions, conflicting occupancy and duplicate exclusive key custody. Measure human processing duration separately from API latency. Never run load tests against production.
