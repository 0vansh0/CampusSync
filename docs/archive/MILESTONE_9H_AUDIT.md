# Milestone 9H audit

Audit date: 2026-12-05 (Asia/Kolkata)

## Outcome

Milestone 9H is **partially implemented**, not complete. Two narrow improvements were made: the student notification centre now offers server-filtered All/Unread views and Mark all read; scheduled booking-open copy no longer claims booking is a future milestone. No database schema, booking policy, authentication, or visual redesign was changed.

## Findings and status

| Requirement area | Status | Evidence / limitation |
|---|---|---|
| Existing notification records, recipient scoping and duplicate constraint | IMPLEMENTED BUT NOT VERIFIED | Prisma model and service inspected; no isolated PostgreSQL test run. |
| Student notification history and unread count | IMPLEMENTED BUT NOT VERIFIED | Existing paginated API, authorization predicate and UI inspected. |
| Individual read/unread, unread filter and mark all read | IMPLEMENTED BUT NOT VERIFIED | API uses signed-in recipient scope; UI calls the added route. No live API/browser test. |
| Shared admin and staff notification centre | NOT IMPLEMENTED | Existing portal badges do not amount to an authorized feed. |
| Full event-driven notifications | PARTIALLY IMPLEMENTED | Publication, registration, booking, cancellation and some lifecycle events exist; pass, waitlist, support and operational coverage is incomplete. |
| Real-time delivery and reconnect synchronization | PARTIALLY IMPLEMENTED | Existing realtime foundation is present; notification subscription/update coverage was not verified. |
| Durable reminders and announcement scheduling | PARTIALLY IMPLEMENTED | Database jobs and scheduled announcement publication exist; requested phase/task reminders and robust multi-worker leasing/retries are missing or unverified. |
| Notification eligibility and obsolete-reminder suppression | PARTIALLY IMPLEMENTED | Student event notices use eligibility; full reminder-by-reminder revalidation is not established. |
| Scheduled announcement editing/publication | IMPLEMENTED BUT NOT VERIFIED | Existing event/batch workflow inspected; no database-backed scheduler test. |
| Announcement preview, expiry, archive/cancel controls and expanded targeting | PARTIALLY IMPLEMENTED | Status/archive and event/batch scope exist; preview, expiry, broader authorized targeting are missing. |
| Student campus timeline and persisted preparation checklist | NOT IMPLEMENTED | Not verified as an existing cohesive feature. |
| ICS exports | PARTIALLY IMPLEMENTED | Landing page can generate a phase calendar file client-side; individual lifecycle calendar exports and update lifecycle are incomplete. |
| Notification preferences | NOT IMPLEMENTED | No preference model/UI found. |
| Push, email and WhatsApp | DEFERRED | No provider configuration or delivery verification; WhatsApp remains intentionally deferred. |
| Roommate invitation notifications | PARTIALLY IMPLEMENTED | Existing invitation workflow exists; complete recipient event notifications were not verified. |
| Waitlist offer notifications | PARTIALLY IMPLEMENTED | Waitlist engine exists; notification lifecycle coverage is not established. |
| Arrival delay reporting | IMPLEMENTED BUT NOT VERIFIED | Authenticated booking-scoped reporting exists; staff notification/response lifecycle is incomplete. |
| Issue categories, assignment and private attachments | PARTIALLY IMPLEMENTED | Support/assistance foundation exists; assignment integration and secure upload pipeline are not established. |
| Structured feedback and aggregate analytics | NOT IMPLEMENTED | No feedback schema/workflow found. |
| Hindi and English localization | PARTIALLY IMPLEMENTED (Milestone 11G) | i18next resources, scoped browser preference, runtime switching and selected student/shared navigation coverage now exist. Full portal translation and human translation review remain incomplete; see `TRANSLATION_COVERAGE.md`. |
| Privacy, performance and production isolation | IMPLEMENTED BUT NOT VERIFIED | Existing recipient predicates and server-side job design inspected; no dedicated security, load or production-isolation suite run for this milestone. |

## Changed files

- `apps/api/src/modules/immersion/router.ts`: added recipient-scoped mark-all-read and server-side unread-only query.
- `apps/api/src/modules/immersion/service.ts`: corrected stale booking-open notice copy.
- `apps/web/src/features/immersion/portals.tsx`: added All/Unread controls and Mark all read to student notification centre.
- Six documents listed in the request were created under `docs/`.

## Verification and limits

- Web `npm run typecheck`: passed after the changes.
- API `npm run typecheck`: passed.
- Web `npm run build`: passed; Vite reported a 627.62 kB minified main JS chunk (195.95 kB gzip) and its existing >500 kB chunk warning.
- API `npm run build`: passed.
- Root `npm test`: 7 files and 32 tests passed (existing unit suite).
- Root `npm run lint`: failed on 8 existing unused-variable errors in `IntroSplash.tsx`, `hostels/bulk.tsx`, `hostels/overview.tsx`, `immersion/admin-routes.tsx`, `immersion/arrival-admin.tsx`, and `support.tsx`; no lint finding was reported in the files changed for 9H.

No live browser, PostgreSQL integration, multi-worker, push/email delivery, load, or accessibility scanner test is claimed. The configured local database is not an isolated QA database, so no migration, seed, or mutating integration test was run. The audit is not an exhaustive security assessment.

## Deployment cautions

Do not represent notifications as email/push delivered. Before production use of reminders, add job leasing/claiming, bounded retries and failure monitoring; expand only with recipient-state revalidation and authorization tests. Keep sensitive tokens and complaint details out of notice content. Localization is now partially implemented under Milestone 11G; Hindi translations remain unreviewed and feature coverage remains incomplete.
