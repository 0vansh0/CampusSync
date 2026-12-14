# GitHub Actions CI architecture — 12E.1A

## Status

The workflow definitions are local and have not been pushed or run. The configured `origin` resolves to a public GitHub repository, and no authorized private repository, Actions runner, protected environment configuration, or GitHub CLI session was available during this review. No source was transferred. The owner must first authorize a private repository (or explicitly approve the current public visibility) and configure the required environment protections before remote execution.

## Workflow boundaries

| Workflow | Trigger | Work performed | Data boundary |
|---|---|---|---|
| `source-quality` (`ci.yml`) | push, pull request, manual | `npm ci`, Prisma generation, lint, typecheck, unit tests and production build on Ubuntu 24.04 | No secrets or database; actions have `contents: read` only |
| `dependency-security` (`security.yml`) | push, pull request, manual | full and production npm audit, dependency tree, CycloneDX npm SBOM, full-history Gitleaks scan | Read-only source; audit is expected to fail while DEP-01 findings remain |
| `container-build` (`containers.yml`) | push, pull request, manual | sequential API/web image builds, image metadata, production and staging Nginx syntax checks, image SBOM and Trivy reports | Local runner images only; no registry login, publication, or deployment |
| `disposable-integration` | push, pull request, manual | `qa:run` integration then operations, each on its run-owned PostgreSQL resources | Synthetic disposable DB and external delivery disabled by runner configuration |
| `private-browser-runtime` | manual, explicit boolean confirmation, protected environment | existing realtime browser smoke through the disposable runner | Requires GitHub environment `private-synthetic-runtime` to be configured with required reviewers; the input alone is not an approval control |
| `disposable-backup-restore` | manual, explicit boolean confirmation, protected environment | target-guard tests plus an empty synthetic schema backup encrypted with age and signed with an ephemeral OpenSSL key; restore to a new independent disposable DB | Requires protected `disposable-backup-restore` environment; ephemeral PostgreSQL service, credentials, key material and archives are confined to the runner job |

All workflows use `contents: read`, disable checkout credential persistence, bound run duration, and cancel superseded non-mutating jobs. Docker image jobs build sequentially. No workflow publishes an image, changes database state outside the disposable runner, or deploys an application.

The package owner’s GitHub plan, included Actions minutes, current usage, billing caps and overage settings were not accessible or checked. Job timeouts, concurrency groups and 14-day security artifact retention bound this configuration, but do not establish the account’s billing limit. Before enabling the workflows, the owner should review repository/account Actions usage and disable paid overage unless separately approved. No paid runner or capacity was provisioned.

Action references are commit-pinned: checkout v4.2.2 (`11bd719…`), setup-node v4.4.0 (`49933ea…`), and upload-artifact v4.6.2 (`ea165f8…`). Node is pinned to 24.22.3 and npm to 12.2.1. Container scanner tools use fixed version tags, not digest pinning; review their provenance and pin approved digests before treating scanner bootstrap as a hardened supply-chain control.

## Run-owned integration lifecycle

The integration job uses `npm run qa:run -- --suite integration --students 8` and then `npm run qa:run -- --suite operations --students 8`. `scripts/qa-run.mjs` creates unique `campussync_test_<run-id>` databases, matching roles, Compose project and volume, checks the database identity before migration, records census data, and cleans run-owned resources in its `finally` path. It does not invoke `qa:init`, `.env.qa`, or the persistent manual QA environment. CI run IDs and runner IDs are not available until an authorized workflow executes.

The current authorization matrix is incomplete. Passing the existing integration suites would not close AUTHZ-01: cross-institute resources, restricted administrator permissions, private attachments/reports, live assignment revocation, protected inventory/category boundaries, and the complete unauthorized Socket.IO matrix need their own regression scenarios.

## Not wired because execution support is absent

The recovery workflow is isolated from `qa:run` and creates its own temporary PostgreSQL service and run-specific role/database names. It migrates an empty schema, uses a SELECT-only source backup role, runs the guarded paired archive backup, and restores into a new `campussync_restore_*` database with a separate CREATEDB restore actor. It checks migration rows and the empty attachment set. This narrow schema-and-empty-attachment drill does not verify populated booking reconciliation, role restoration, attachment byte restoration, off-host storage, PITR or RPO/RTO; DR-01 remains open until the required broader authorized evidence exists.

Private staging runtime, production exposure, public deployment, registry publication, and use of real institutional records are outside these workflows.

## Source-only CI follow-up — 2026-12-12

The current `ci.yml` trigger is scoped to pushes to and pull requests targeting the observed default branch `main`, plus manual dispatch. It now uses a fake loopback database URL, and its root unit suite does not require a database. The container image workflow was changed to manual-only so a source-only milestone does not start image builds. This supersedes the earlier trigger row above for `container-build`; that row records the previous configuration. The separate disposable integration workflow remains an isolated synthetic PostgreSQL job.

Local validation passed YAML/policy checks and `npm test` (18 files / 79 tests). A direct Windows Prisma generation attempt failed on a locked query-engine DLL; root `npm ci`, lint, typecheck and build were not run due 0.67 GiB available RAM. No GitHub-hosted run was performed; CI architecture remains unverified on the hosted runner. See `CI_PIPELINE_ARCHITECTURE.md`, `CI_FAILURE_DIAGNOSTICS.md` and the source CI follow-up in `archive/MILESTONE_12E_1A_AUDIT.md`.

## Hosted history correction — Milestone 12E.1B (2026-12-12)

The public remote Actions page exposes two legacy `CI` runs, both failed at `npm run qa:status` (exit 1): [48338540912](https://github.com/0vansh0/CampusSync/actions/runs/48338540912) and [48722687772](https://github.com/0vansh0/CampusSync/actions/runs/48722687772). The latter is at remote `main` HEAD `f259c5a15e43e825905cb096b03111136446806e`. These runs do not contain or exercise the dirty local source-only workflow. Earlier wording that implied there had been no GitHub Actions runs at all is corrected by this addendum; the claim that the current source-only workflow had not run remains accurate. Full logs/settings were inaccessible without sign-in. No new hosted run was triggered. See `HOSTED_CI_VERIFICATION_REPORT.md`.
