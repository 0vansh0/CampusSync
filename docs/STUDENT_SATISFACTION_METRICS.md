# Student satisfaction metrics

The administration summary is derived from `StayFeedback` and `StudentBooking` records; it does not seed or fabricate scores.

- **Response count:** feedback rows in the selected phase/hostel filter.
- **Eligible completed stays:** confirmed bookings with physical check-in, linked physical checkout, and a phase under the same filter.
- **Response rate:** feedback count divided by eligible completed-stay count, shown as a percentage to one decimal place.
- **Category mean:** Prisma average of non-null 1–5 ratings; N/A is null and excluded; per-category applicable response count is shown.
- **NPS:** `100 × (promoters − detractors) / recommendation responses`, rounded to an integer; promoters are 9–10 and detractors 0–6. Passives (7–8) count in the denominator.
- **Privacy threshold:** all summary output is suppressed below five feedback records in the selected scope. Suppressed outputs do not reveal eligible-stay count or response count.

The current dashboard supports phase and hostel filters. Trend lines, rating distributions, date range, category filter, report-center CSV/XLSX/PDF export, and configurable privacy thresholds remain unimplemented. The existing comments endpoint is admin-only and paginated but does not yet implement redaction or follow-up status.

No operational analytics data or response rate is claimed in this report; database migration and real record verification have not been performed.
