# QA Real-Time Browser Setup

`playwright.config.ts` recognizes `QA_ENVIRONMENT=isolated` and launches the QA API on port 3011 and a web production preview on port 5175. The API is required to pass `/api/health`; the frontend proxy and allowed origin target this QA API. Playwright workers are serial to avoid login rate-limit and browser-worker instability. The E2E command runs the public and authenticated portal accessibility specs using independent Playwright test contexts.

Authenticated tests submit the seeded local student, administrator, and staff credentials through the approved login UI, wait for the role portal, and run axe. The API and browser run against `campussync_qa`.

The current browser harness does not yet contain the required four-context student/admin/staff/second-student booking propagation test. The existing PostgreSQL outbox rollback integration test validates that a rolled-back confirmation does not persist an event, but it does not verify Socket.IO delivery, administrator cache invalidation, or propagation latency. Do not treat that test as end-to-end real-time verification.

To run: start the QA DB, migrate, seed, then `npm run qa:test:e2e`. The Playwright QA webServer entries start and stop only their owned API and preview processes. Screenshots/traces are generated under ignored `test-results/` and must be reviewed/redacted before sharing.
