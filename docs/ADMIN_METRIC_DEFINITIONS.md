# Administration metric definitions

Current command-centre counts are queried from the authoritative database per request; see [admin-command-centre.md](admin-command-centre.md) and [CAPACITY_FORECASTING.md](CAPACITY_FORECASTING.md). Confirmed reservations, active holds, waitlist records and physical admissions represent separate states. A future booking is not physical occupancy, and an active hold is not a confirmed reservation.

This milestone adds no forecast, no-show classification, capacity alert threshold or new summary statistic. Operational reports must not infer physical departure from a scheduled deadline or infer no-show cancellation from an estimated arrival. A policy-backed grace period is not configured in the current report service and must not be invented.

