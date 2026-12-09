# Post-stay feedback

Feedback is optional and available only for the authenticated student's confirmed booking after the API can verify a physical check-in timestamp, a linked physical checkout record, and checkout relation. Scheduled checkout time alone is insufficient. One response per booking is enforced by a unique database key. Respondents may edit their own response; this implementation currently has no configurable editing deadline. Feedback is not required for checkout, support access, eligibility, booking priority, or reservation issuance.

Eight categories use integer ratings 1–5. Not-applicable is stored separately and the schema check requires the associated rating to be null. Recommendation is a separate 0–10 value. Comments are optional and limited to 2,000 characters; they are rendered as text. The record retains student identity, so feedback is identified to CampusSync and is not anonymous. Admin views show aggregate results and a separately authorized paginated comments view.

The client form is localized in English and Hindi, supports keyboard radio controls, and includes explicit accessible focus styling. Submission is only shown as saved after server success. Feedback reminders, notification-preference checks, date/category filtering, and report-center exports have not been implemented here.

No feedback integration test was run against a completed physical stay; migration remains unapplied.
