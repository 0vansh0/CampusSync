# Local development

## Prerequisites

- Node.js 22.12 or newer and npm
- Docker Desktop / Docker Compose
- PowerShell on Windows or a POSIX shell elsewhere

## Local development database

1. Copy `.env.example` to `.env`.
2. Replace the local password and `ACCESS_TOKEN_SECRET` placeholders with unique random values. Ensure `DATABASE_URL` uses the same user/password/database/port as the `POSTGRES_*` variables. Never reuse production credentials.
3. Run:

   ```sh
   npm ci
   docker compose up -d --wait db
   npm run db:generate
   npm run db:migrate
   npm run dev
   ```

4. To load optional synthetic development data, set `DEMO_SEED=true` and a unique `DEMO_PASSWORD` in `.env`, then run `npm run db:seed`. Do not run this against real records.

The root Compose service now requires explicit `.env` values and no longer supplies a known database password by default. The local database is not the QA database. Use a separate volume/database and do not run mutation tests against it.

## Isolated QA database

Run the repository's implemented workflow:

```sh
npm run qa:init
npm run qa:start
npm run qa:status
npm run qa:generate
npm run qa:migrate
npm run qa:seed
```

`.env.qa` is generated locally and ignored. Run integration and browser commands using `npm run qa:test:integration`, `npm run qa:test:inventory`, `npm run qa:test:immersion`, `npm run qa:test:realtime`, `npm run qa:test:e2e`, or `npm run qa:test:a11y`. `npm run qa:stop` retains the QA volume. A standard `down -v` workflow is intentionally not provided.

## Quality checks

```sh
npm run typecheck
npm run lint
npm test
npm run build
```

See [QA setup](QA_ENVIRONMENT_SETUP.md) for exact environment identity and known limitations. Review actual audit/test reports before relying on any earlier status claim.
