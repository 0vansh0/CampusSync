# Maintenance issue reporting

## Scope and current implementation

Student accommodation reports extend the existing support ticket system. The authenticated student profile and current confirmed accommodation are resolved on the server; clients cannot select a different student's room or bed. Common-area reports can select only an active hostel belonging to the student's institute. The report retains a snapshot of its accommodation location and admission state so it remains useful after a room change.

Accommodation categories can be routed to configured maintenance departments. A matching maintenance task is created in the same database transaction as the ticket, ticket history and attachment metadata. Department routing is automatic only when exactly one active department matches the institute and category; ambiguous or missing routing remains unassigned for administrative action. A student's requested urgency is recorded separately from the operational priority set by staff or administrators.

Student-visible conversation messages and restricted internal maintenance notes remain separate. Students can see their own tickets and attachments; staff access is limited to assigned, non-confidential tickets in their assigned hostel; administrators can manage department routing, task assignment and analytics. Mutations create audit/history records. Task transitions are checked against the current state and staff assignment.

## Photograph handling

- Up to five JPEG, PNG or WebP photographs per report, 5 MiB per image and 25 MiB combined request limit.
- Images are decoded and re-encoded with Sharp, stripping metadata and rejecting corrupt, unsupported, MIME-mismatched or excessively large pixel inputs.
- Server-generated opaque UUID filenames are stored outside the public web root. The default is `./var/private/support-attachments`; `SUPPORT_ATTACHMENT_DIR` can point to a protected persistent volume.
- Files use restrictive directory/file permissions. Downloads require an authenticated request and ticket-level authorization, use `Cache-Control: private, no-store` and `X-Content-Type-Options: nosniff`.
- The student form supports multiple selection/camera capture, preview, removal, validation and retains its unsent values when a request fails. Server confirmation is required before showing successful submission.

Production deployments must configure a persistent private volume, access controls and backup/retention policy for that volume. Filesystem storage is suitable for the current single-node implementation; multi-node deployments need a private object-storage adapter or shared protected volume. Orphan-file garbage collection and institution-specific retention schedules are not implemented in this visible slice.

## Operational safeguards and limitations

Requested urgency is not treated as a verified emergency. The form directs immediate danger to on-site personnel or appropriate emergency services and states CampusSync is not an emergency response service. The current UI and API provide department and staff assignment, internal notes, task transitions, overdue counts and sampled resolution-time analytics. Configurable SLA policy, escalation automation and notification delivery are not claimed here.

The user-provided Milestone 11E text ended at the heading “9. Secure attachment”; requirements after that point were not available for implementation or audit. No real student records were added or modified by this work. The migration was applied only to the verified local Docker PostgreSQL database.

## Configuration

Set `SUPPORT_ATTACHMENT_DIR` to a private directory writable only by the API service. Do not place it under `apps/web/public`, include it in release archives, or log attachment content or storage keys. `.env.example` contains only the non-secret default path.

