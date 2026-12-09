# Announcement management

## Existing workflow

Administrators can create and edit announcements scoped to an immersion and optionally a batch. Supported states include draft, published, scheduled and archived. Scheduled publication is queued in `ScheduledJob`; delivery creates in-app notifications for eligible students, constrained by the selected batch. Published records remain available as history.

## Gaps and safety

The current audience model is event plus optional batch. It does not provide phase, hostel, accommodation-status, staff-role or department targeting; recipient preview/count semantics; expiry; reusable validated templates; or explicit cancellation of an unpublished schedule. Do not broaden targeting without an authorization-aware server query and privacy review. Editing publication state must keep its scheduled job synchronized and should be covered by integration tests.

## Verification

Route and scheduler implementation were inspected. No live role-based browser test or database-backed scheduled-publication test was run.
