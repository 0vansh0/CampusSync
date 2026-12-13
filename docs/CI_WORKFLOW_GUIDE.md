# CI Workflow Guide

## Source CI

Workflow: `.github/workflows/ci.yml`.

Triggers: push to `main`, pull request targeting `main`, and manual `workflow_dispatch`. Only `main` exists as a long-lived branch in the inspected local/remote branch inventory.

The Ubuntu 24.04 job uses Node.js 24.22.3 and pins npm to 12.2.1. It runs:

1. `npm ci`
2. `npm run db:generate`
3. `npm run typecheck`
4. `npm run lint`
5. `npm test`
6. `npm run build`

The `quality` job should be made a required branch-protection check by a repository administrator. This repository setting was not inspected or changed.

## Related workflows

- `.github/workflows/security.yml` separately runs dependency and secret scanning. Its npm audit may exit nonzero while known advisories remain; DEP-01 stays open.
- `.github/workflows/disposable-integration.yml` runs bounded synthetic PostgreSQL integration tests using run-owned QA resources. It is separate from the source-only CI job.
- `.github/workflows/containers.yml` is manual-only for Milestone 12D.4A container verification and will not build images on a source push or pull request.
- Browser runtime and backup/recovery workflows remain manually gated, separate from source CI.

This milestone did not run `workflow_dispatch`, push source, alter repository settings, build/publish images, start staging, or use a persistent database.
