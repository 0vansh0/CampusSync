# CI Pipeline Architecture

## Scope

`.github/workflows/ci.yml` is the automatic source-validation gate. It runs on pull requests targeting the observed default branch (`main`), pushes to the existing long-lived branch (`main`), and manual `workflow_dispatch`. The local and remote branch inventory contained only `main`; `git ls-remote --symref origin HEAD` reported `refs/heads/main`.

The job uses Ubuntu 24.04, Node.js 24.22.3 (matches `apps/api/Dockerfile`; package engine is `>=22.12`), npm 12.2.1, a 35-minute timeout, lockfile caching, and a concurrency group that cancels obsolete runs for the same PR or ref. Checkout and setup-node are pinned to full commit SHAs and checkout credential persistence is disabled. Permissions are `contents: read` only.

The command sequence is `npm ci`, `npm run db:generate`, `npm run typecheck`, `npm run lint`, `npm test`, and `npm run build`. CI provides a fake loopback-only `DATABASE_URL` so Prisma can parse the schema. It starts no database service and the root `npm test` script invokes only the enumerated unit tests, not PostgreSQL integration or Playwright suites.

The separate existing disposable integration workflow remains responsible for PostgreSQL-backed synthetic suites through the run-owned QA runner. The container workflow is now manual-only so source CI does not build or run images. Dependency/secret scanning remains a separate workflow; known nonzero dependency findings are not allowlisted by this source gate.

## Security boundary

The workflow has no repository secrets, deployment credentials, OIDC permissions, registry login, artifact upload, database service, or deploy step. Fork pull requests receive no secrets. `QA_EXTERNAL_DELIVERY=false` is set. The fake database URL is not a credential and points to a port where this job does not start a database.

The repository's GitHub branch protection settings could not be inspected: `gh` CLI is not installed and no authenticated GitHub session was available. Recommended required check: the `quality` job from Source CI. Also require reviews, dismiss stale approvals, and restrict direct pushes to `main`; remote settings were not changed.

No hosted runner execution or source push was performed for this update.
