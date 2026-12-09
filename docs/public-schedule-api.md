# Public schedule API

`GET /api/public/schedule` returns published immersion events and their published, non-archived phases for the public schedule and phase checker.

The response is intentionally limited to event title, public description/location, lifecycle status, timezone, event dates, phase dates and phase status, turnover/check-in fields, and a sanitized eligibility summary (programme code, specialization mode/codes, semester ordinals). Student, reservation, administrative, batch, and internal cohort records are not returned. Synthetic testing events are excluded.

The landing page formats dates using each event's configured IANA timezone (the December 2026 demonstration uses `Asia/Kolkata`), matches the selected academic cohort against published phase rules, and derives countdowns from accommodation timestamps. It clamps future-day counts at zero and displays in-progress/ended/unavailable states instead of negative countdowns.

No event should be treated as institutionally authoritative; this prototype is unaffiliated. Public schedule content is not an authentication or booking authorization source. Booking and eligibility continue to be enforced by the authenticated API.
