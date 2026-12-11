# Final load-test reconciliation — Milestone 12C

## Evidence reconciled

- QA identity verified as `campussync_qa`, role `campussync_qa`, PostgreSQL 16, 29 migrations, before and after execution.
- Inventory benchmark ran a large synthetic inventory fixture in a rollback transaction; no fixture persisted.
- Reproducible 10-session HTTP read smoke passed with 200 GETs and zero failed responses.
- The measured profile/dashboard p95 values exceed the proposed 500 ms read target.
- API process was stopped after execution. The main `campussync` database was not targeted.
- Root `npm run build` passed after adding the reproducible read-smoke package command; Prisma Client, API TypeScript, and web TypeScript/Vite production build all completed.

## State reconciliation

Post-test QA census matched the prior 12B synthetic census for students (1008), hostels (14), rooms (2167), beds (6753), reservations/bookings (58), invitations (27), waitlist rows (0), passes (27), admissions (0), custody rows (0), and phases (11). Temporary holds were 1 before the API smoke and 0 after it; the embedded worker ran while the API was active and the hold expired. This is noted rather than hidden. No reservation count changed. The benchmark fixture was rolled back.

This does not establish complete database integrity or clean fixture status; 12B identified accumulated synthetic artifacts. No cleanup/reset was attempted.
