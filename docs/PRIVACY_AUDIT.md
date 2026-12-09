# Privacy audit

## Data categories observed

The Prisma schema and API handle student name, email, registration number, programme/batch/semester, verification and attendance, accommodation category, booking/room/bed, roommate invitations, arrival slots/delay messages, digital pass credentials (stored as token hashes), support tickets/messages, physical admission, keys, staff profile/assignment, and administrative audit records.

## Controls observed in source

- Session refresh tokens and digital-pass QR secrets are stored as digests/hashes rather than raw values.
- API replies are marked `Cache-Control: no-store`; the service worker bypasses `/api/` entirely.
- Student notification retrieval/read state is scoped to the authenticated recipient and eligible event.
- Room invitations use a random token and token hash, and validation checks account, phase eligibility and accommodation compatibility.
- Pass retrieval is linked to booking ownership; pass verification checks active pass and reservation state.
- Support routes contain role/ownership scoping, but this audit did not execute confidential-ticket cross-user probes.
- Landing page disclaims institutional affiliation and tells users not to enter real sensitive data.

## Concerns and limitations

- Data minimization, retention periods, user deletion/export, backup retention and breach response were not verified as institutional policy.
- Student preferences are stored in localStorage per prior reports; they are not authoritative account records and may persist on shared devices.
- Private photo attachments were not identified as a supported secure upload workflow. Do not add public URLs for complaints.
- Arrival delay messages may include free text and are persisted; staff access and retention require institutional policy review.
- Notification messages and roommate names/identifiers require content and access review beyond source sampling.
- No legal/privacy officer review, DPIA, institutional data-processing agreement, or consent policy was available. Technical controls do not establish legal compliance.
- CampusSync marks itself an unofficial prototype, but public page links/contact details and campus/hostel imagery can still imply affiliation; verify current institutional permission and content accuracy before public release.

## Recommended release conditions

Use synthetic data only until institutional data processing and retention are approved. Verify database backups/access, log redaction, support confidentiality, pass revocation cleanup, account-switch cache clearing, and export authorization in a controlled staging environment. Keep credentials, invitation secrets, QR tokens and complaint contents out of logs and notifications.
