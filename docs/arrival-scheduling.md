# Arrival scheduling

Arrival appointments are separate from accommodation claims. A missed or cancelled slot does not release a bed or cancel a reservation.

Slot timestamps are UTC instants. Administrator form values are converted from the phase's configured IANA timezone. Slot intervals use half-open [start, end) semantics. Slots must fit within phase accommodation and configured check-in windows, match the booking phase and hostel (or be location-neutral), and match the student's accommodation category when specified.

A reservation can have only one active slot. PostgreSQL partial unique indexes enforce this and a GiST exclusion constraint prevents overlapping active appointments at the same counter. Reservation uses the existing advisory-lock transaction, locks the selected slot row and checks capacity before replacing a previous appointment. This is designed to prevent overbooking within a single PostgreSQL database.

The deadline is ImmersionPhase.arrivalSchedulingDeadline. Delay reports can request an assistance case; they do not alter accommodation. Administrators use /api/immersion/admin/arrival/counters and /slots. Staff assignments can be added from the admin arrival page. Students use /student/bookings/:bookingId/arrival-slots, /arrival-slot and /delay. Slot listings return at most 100 future options.

Capacity values are configurable planning limits, not measured human throughput. The system does not mark no-shows or cancel accommodation automatically. Rescheduling after the configured selection deadline currently requires an administrative exception process that has not been built. Recurring/bulk slot generation and measured throughput planning are also not implemented.
