# QA Environment Setup

## Status

The isolated PostgreSQL QA service is implemented and was exercised locally on Windows, Node 24.17.0, npm 12.2.1, Docker Compose, and PostgreSQL 16. It uses a dedicated Compose project, database volume, database role, API port `3011`, web origin `http://127.0.0.1:5175`, and private attachment directory. No command in this workflow resets or stops the main `campussync` service.

## First setup

1. Install the repository dependencies and ensure Docker Desktop is running.
2. Run `npm run qa:init`. This creates `.env.qa` once, with locally generated secrets and restrictive file permissions. It refuses to overwrite an existing file.
3. Run `npm run qa:start`.
4. Run `npm run qa:status`; the output must identify database `campussync_qa`, role `campussync_qa`, and 29 applied migrations after setup.
5. Run `npm run qa:migrate`, `npm run qa:generate`, then `npm run qa:seed`.

`.env.qa` is private and ignored by Git. Do not copy production or institutional credentials into it. Outbound delivery is disabled by default.

## Run services

- API: `npm run qa:api` (starts an isolated API process; stop with Ctrl+C).
- Web: `npm run qa:web` (Vite proxy points only to port 3011; stop with Ctrl+C).
- Stop only the QA PostgreSQL container: `npm run qa:stop`. Its QA volume is retained.
- Check the isolated DB: `npm run qa:status`.
- Run integration suites: `npm run qa:test:integration`, `npm run qa:test:inventory`, `npm run qa:test:immersion`, `npm run qa:test:realtime`.
- Run Playwright browser checks: `npm run qa:test:e2e` or `npm run qa:test:a11y`. These build a preview and start the QA API through Playwright's web-server lifecycle.

`npm run qa:stop` preserves QA data. Destructive volume removal is deliberately not provided as a standard QA command. If a clean database is needed, use a separately reviewed procedure that first verifies the fixed project name `campussync-qa`, database `campussync_qa`, and QA-only volume; never use `docker compose down -v` from the root compose project.

## Reproducibility and limitations

The API, web process, Prisma CLI, seed scripts, and guarded integration tests receive `.env.qa`. `qa:migrate`, `qa:seed`, `qa:api`, and every mutating integration suite validate the fixed QA identity before writing. Browser tests use the same API origin and database. Email, SMS and WhatsApp external providers are not enabled; test communications stay local/in-app unless a sandbox adapter is explicitly developed and configured.
