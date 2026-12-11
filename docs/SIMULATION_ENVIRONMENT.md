# Simulation Environment — Milestone 12B

## Verified target

| Component | Observed state |
|---|---|
| QA PostgreSQL | PostgreSQL 16, `campussync_qa`, role `campussync_qa`, loopback `127.0.0.1:55432`; healthy |
| Migration state | 29 migrations reported applied |
| QA API/web ports | `.env.qa` defines API 3011 and web origin 5175; Playwright starts API and preview web services for its run |
| Dedicated worker | No separate QA worker container/process is defined; scheduler, communication dispatcher and realtime polling run inside API process |
| Attachment storage | QA config points to `var/qa-private/support-attachments`; storage health/isolation was not exercised here |
| External communication | `QA_EXTERNAL_DELIVERY=false`; no live email/SMS/WhatsApp/push delivery |
| Virtual business clock | Source restricts override to development and process-local state; no clock changes were made during this simulation |
| Auth/session time | Remains wall-clock based in source; not virtualized |

`npm run qa:status` and `npm run qa:report` passed and verified DB identity before test runs. `npm run qa:test:e2e` passed the same guard and brought up ephemeral API/preview processes. The main database and its volume were not targeted.

## QA fixture caution

The persistent QA database contains accumulated synthetic test artifacts, not a clean initial snapshot. The test run itself changed aggregate counts; see `SIMULATION_DATASET_MANIFEST.md`. Do not use its counts as product statistics or treat it as a deterministic simulation baseline. No reset/cleanup was run.

## Safe commands

The existing isolated commands are described in `QA_ENVIRONMENT_SETUP.md`. Do not run `qa:seed` or phase seeding as if it were a clean reset: seeders upsert/release fixtures and preserve/accumulate prior test records. No command here targets the main database.
