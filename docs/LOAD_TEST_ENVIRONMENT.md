# Load-test environment — Milestone 12C

- Date: 2026-12-09 (Asia/Kolkata).
- Source revision: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`; working tree was already dirty before this milestone.
- OS/shell: Windows, PowerShell (exact Windows edition not captured).
- Runtime: Node 24.17.0, npm 12.2.1, Prisma 6.19.3.
- Database: isolated PostgreSQL 16, `campussync_qa`, QA role, loopback port 55432; 29 migrations applied.
- API: one local process on port 3011. Frontend was not part of HTTP read smoke.
- Container limit reported by Docker: 12 vCPU and approximately 3.5 GiB memory. Host CPU: AMD Ryzen 5 5600H (6 cores / 12 logical processors). Host RAM was not measured.
- Load generator: Node fetch in the same machine as API/DB; not a distributed load generator.
- External communications: no real provider traffic was generated.

Before any mutating QA command, verify `npm run qa:status` and the shared QA guard. Main DB and live institutional records were not used.
