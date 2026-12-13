# Production capacity recommendations

## Evidence-based boundary

This local evidence does not support a production user or request capacity estimate. Highest executed read burst was 50 in-flight requests for two endpoints; highest mixed workload was ten concurrent API journeys for one short pass. Both ran on a shared Ryzen 5 5600H development host with 3.50 GiB Docker memory and approximately 0.79 GiB free host RAM at inspection. These are not production-equivalent measurements.

## Staging work required before sizing

Use a production-equivalent isolated staging topology, representative synthetic population, realistic arrival rates and think times, repeatable 30–60 minute mixed runs, explicit mutation ratios, socket client ramps, and controlled API/database/outbox interruptions. Collect continuous API/DB/load-generator CPU and memory, pool wait, transaction and lock distributions, event-loop delay, outbox age, and error budgets. Repeat after warm-up and include both ordinary and contention inventory. Measure high availability and cross-instance delivery only if that topology is intended.

Keep PostgreSQL connection budgets explicit across every API and worker process; do not increase pools based on the single-process snapshot. The current application uses embedded worker loops and the tested Socket.IO topology was single-instance. Any multi-instance requirement needs shared session/rate-limit semantics, coordinated job processing, and a verified cross-instance Socket.IO adapter before capacity claims.

No paid infrastructure was provisioned, and no monthly cost or server-size estimate is asserted. Production infrastructure preparation remains deferred. `LOAD-01` remains OPEN.
