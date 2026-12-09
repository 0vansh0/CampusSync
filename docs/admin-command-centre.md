# Admin operations centre (Milestone 7 foundation)

`GET /api/support/admin/command-centre` returns counts from the current database for eligible students, phase attendance registrations, accommodation requests, released physical beds, confirmed bookings, active holds, waitlist entries, reserves, arrivals, occupancy, check-in/out records, key custody, housekeeping, room readiness, maintenance, assistance cases, support tickets and assigned staff. Optional `phaseId` and `hostelId` filters are accepted. The UI is at `/admin/operations`.

`GET /api/support/admin/phases/:id/closure-check` evaluates current checked-in occupancy, open checkout requests, outstanding key custody, active holds, active waitlist entries, pending verification exceptions, open support tickets, incomplete housekeeping and active maintenance. Occupancy, key custody and holds are blockers; remaining entries are warnings. The endpoint is read-only and is not an archive or close action.

Counts are derived at request time; this is not a persisted alert/command queue. No acknowledgements, assignments, severity overrides, notification fanout, export, WebSocket/SSE updates, or scheduled refresh jobs exist. Some institute-wide counts intentionally aggregate phase records, so one student can be counted in multiple phases; the API response explains this. Maintenance warnings currently count active maintenance records globally when checking phase closure because the underlying maintenance records are hostel-scoped, not phase-linked.

No emergency booking, walk-in allocation, manual room reassignment, bulk reallocation, policy rollout, approval workflow or phase archival mutation is provided by this screen.
