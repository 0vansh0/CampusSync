# Reminder scheduling

## Existing scheduler

Immersion schedule changes enqueue durable database jobs for booking open/close, check-in, arrival/departure and registration deadline using configured timestamps. The worker polls due jobs and runs lifecycle transitions. Hold expiration and invitation expiry are also represented in job processing. Scheduled announcement publication is server-side. Business timestamps use the existing business clock; authentication expiry remains real-time.

The booking-open notification copy was corrected to say that the configured booking window is open and direct students to check eligibility and current availability.

## Gaps

Phase-level reminder scheduling and eligibility revalidation for every requested event (attendance approaching, booking close approaching, waitlist offer expiration, arrival reminders, checkout, staff tasks and turnover) are incomplete. Not every due job is a user reminder. The current worker's multi-instance claiming, bounded retries and failure observability need engineering before deployment at scale. No browser timer is treated as authoritative.

## Operational rules

Use event/phase timestamps from the database and display operational times in Asia/Kolkata. Before adding a reminder, re-read the authoritative state and suppress it for cancelled, completed, reallocated or otherwise ineligible users. Use stable recipient/event/reminder keys for deduplication. Preserve the existing development virtual clock only in its isolated environment.

## Verification

Worker behavior was inspected statically; no database-backed scheduling test was run in this environment. A test database is required to verify restarts, concurrent workers, schedule edits and late execution.
