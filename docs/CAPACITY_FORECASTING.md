# Capacity and forecasting — current behavior

## Existing overview metrics

The admin overview uses the selected managed immersion and optional phase to calculate eligibility, general released beds, protected reserve allocations, confirmed reservations, waitlist entries, attendance registrations, checked-in admissions, and physical bed inventory. It presents actual counts; it does not forecast expected accommodation requests.

- `eligibleStudents`: distinct eligible/manual-approved students across selected phases (or the selected phase alone).
- `releasedBeds`: active general phase allocations.
- `reservedBeds`: active non-general phase allocations (the current label is ambiguous and should be renamed to protected reserve inventory in a later UI pass).
- `confirmedBookings`: non-cancelled confirmed student bookings.
- `activeHolds`: computed in the UI from per-hostel phase allocation data and subtracted when displaying remaining released beds.
- `utilization`: confirmed bookings / general released beds, capped at 100%; holds are not included in the numerator.
- `physicalBeds`: non-retired bed records at the selected event's institute.
- `combinedStayCapacity`: general allocations summed over selected phase windows; it is not simultaneous physical occupancy.

## Forecasting status

There is no scenario-adjustable attendance assumption, category-aware projected request model, or forecast breakdown by hostel and restrictions. Any displayed capacity ratio remains a descriptive ratio, not a shortage forecast. A proper forecast must avoid double-counting overlapping phases and must keep men's/women's and other policy categories separate. No synthetic estimate has been added.

## Milestone 11F update

No adjustable attendance scenarios, historical attendance estimates, category/phase compatibility simulation, remaining-demand forecast or forecast alerting were added in Milestone 11F. Forecast capacity must be computed from canonical release/claim/maintenance/readiness services and prevent overlapping eligible pools from counting one bed multiple times. No historical attendance rate or shortage figure is invented here.

