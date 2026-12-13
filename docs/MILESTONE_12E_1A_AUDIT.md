# Milestone 12E.1A audit — GitHub Actions and remote Linux verification

**Assessment: B. PARTIAL — CI PREPARED BUT REQUIRED CHECKS REMAIN UNEXECUTED.**

## Baseline and transfer decision

- Git HEAD: `f259c5a15e43e825905cb096b03111136446806e` (`main`). The working tree was substantially dirty before this milestone; see the turn's manifest in the final chat response and `git status` for current exact state.
- Local origin is `https://github.com/0vansh0/CampusSync.git`; read-only metadata reports public visibility. No authenticated GitHub CLI or authorized Actions runner was available.
- No push, commit, archive, upload or other source transfer occurred. No CI run ID exists.
- `MILESTONE_12D_4A_AUDIT.md` was not found. Existing 12D.1B, 12D.2 and 12D.3 reports and staging decision were reviewed.
- Source review found ignored local `.env` and `.env.qa` paths without printing their values. High-confidence token/private-key regex scans of text and Git history found no matches; this is not a full secret scan. Tracked/source inventory was not certified free of personal data or unapproved assets. No archive was created.

## Implemented locally

- Replaced the existing persistent-QA workflow with source-only quality CI.
- Added separate dependency/secret scan, sequential Linux image build/Nginx/scanner, disposable PostgreSQL integration, and manually gated browser-runtime workflows.
- Workflow permissions are read-only; no secret or registry credentials are used; Docker images are not published and no deployment exists.
- Added CI architecture, repository review, Linux build, security scan, and integration evidence reports.
- Added a separate manually gated backup/restore workflow using a disposable PostgreSQL service, ephemeral credentials/keys, an empty migrated schema, and an independent restore database. The workflow is not executed; populated business reconciliation, actual attachment bytes, off-host storage and PITR remain unverified. DR-01 remains open.
- Added repeatable Python guard tests. Local command `python -m unittest tests/test_db_protection_guards.py` exited 0 (8 tests); this does not test PostgreSQL backup, encryption, restore, or business invariants.

## Validation and evidence boundary

Workflow YAML/action execution, Linux source checks, Docker builds, Nginx syntax, image scans, PostgreSQL integration, authenticated browser runtime, backup/encryption/restore, and remote artifacts were **not executed**. All six local workflow files parsed with the repository `js-yaml` parser using YAML 1.2 JSON schema; this confirms syntax/structure only, not GitHub workflow semantics. Root quality gates were not run. No database or Docker runtime was touched.

The earlier dependency report remains 0 critical, 5 high and 5 moderate nodes with both audits exiting 1; it is not a fresh audit. Existing source-local reports state low Windows memory headroom. No Linux runner spec or actual resource measurement exists for this milestone.

## Blockers

| ID | Decision | Reason |
|---|---|---|
| CONTAINER-01 | OPEN | No remote image build, image inspection, Nginx validation or container runtime evidence. |
| AUTHZ-01 | OPEN | Required authorization matrices remain incomplete; CI workflow definition is not test evidence. |
| DEP-01 | OPEN | Historical nonzero audits remain; no fresh remote scan or compatible remediation. |
| DR-01 | OPEN | No archive, encryption/signature, independent restore, or reconciliation execution. |
| All other release blockers | Unchanged/open per register | No new closure evidence. |

## Required next action

The repository owner must provide/authorize an owner-controlled **private** GitHub repository and runner, review the source inventory for personal data and asset rights, and configure required reviewers for `private-synthetic-runtime`. Because the configured remote is public, no push is authorized. After the workflow changes are reviewed, obtain explicit approval before any source transfer or workflow push. Then execute and retain actual workflow run IDs and artifacts. Public deployment and real student records remain unauthorized.

## Source CI implementation follow-up — 2026-12-12

**Assessment remains B — PARTIAL.** The original findings above are retained. This follow-up implements the source-only `ci.yml` sequence and does not claim a GitHub-hosted run.

- Current Git HEAD observed: `f259c5a15e43e825905cb096b03111136446806e`; branch `main`. Remote `HEAD` resolves to `refs/heads/main`; only `main` exists as a long-lived branch. The worktree remains substantially dirty from prior milestones.
- Source CI now triggers for pushes to `main`, pull requests targeting `main`, and manual dispatch. It uses Ubuntu 24.04, Node 24.22.3, npm 12.2.1, `contents: read`, full-SHA-pinned checkout/setup-node, disabled checkout credential persistence, cancellation concurrency, and no secrets/deploy steps.
- The source sequence is lockfile install, Prisma generation, root typecheck, root lint, root tests, and root build. The quality job has a fake loopback database URL only; it starts no database. The existing container image workflow is manual-only so this source milestone does not automatically build images.
- YAML parsing plus structural assertions passed for `ci.yml` and `containers.yml`. The full local root test command passed: 18 files / 79 tests. `npm run db:generate` exited 0 but skipped actual generation because the existing schema fingerprint was current. Direct `npx prisma generate --schema apps/api/prisma/schema.prisma` exited 1 with Windows query-engine DLL rename EPERM. There were 15 Node processes, four command lines matching the workspace path, but no process was conclusively identified as the lock owner; none was stopped.
- At measurement, host RAM was 7.34 GiB total / 0.67 GiB free. `npm ci`, root lint, root typecheck and root build were not run locally due low free memory and the risk of replacing the installed dependency tree while the DLL lock was unresolved. No Docker build, database, API, browser, or staging runtime was started.
- `gh` CLI was unavailable. No remote branch protection was inspected or changed; no workflow run URL/ID exists. No commit, push, archive, or source transfer occurred.

| Exact local command | Exit/result |
|---|---|
| `git ls-remote --symref origin HEAD` | 0; remote HEAD points to `refs/heads/main`. |
| Node/js-yaml workflow parse and policy assertions | 0 after correcting the local assertion to account for the explicit npm pin step; all `.github/workflows/*.yml` parse, Source CI branch/permission/action/order assertions pass, and container workflow is manual-only. |
| `git diff --check` | 0; Git printed existing LF-to-CRLF working-tree advisory warnings. |
| `npm run db:generate` | 0; wrapper skipped because generated-client fingerprint was current. |
| `npx prisma generate --schema apps/api/prisma/schema.prisma` with fake loopback `DATABASE_URL` | 1; Windows query-engine DLL rename returned `EPERM`; no database connection was attempted. |
| `npm test` | 0; 18 files / 79 tests passed. |
| `npm ci`, `npm run typecheck`, `npm run lint`, `npm run build` | NOT RUN locally due 0.67 GiB free RAM and the unresolved DLL lock/dependency-tree replacement risk. These commands are configured in the hosted workflow but have no hosted result yet. |

Exact design and evidence are recorded in `CI_PIPELINE_ARCHITECTURE.md`, `CI_WORKFLOW_GUIDE.md`, `CI_SECURITY_REVIEW.md`, `CI_TEST_ISOLATION_REPORT.md`, and `CI_FAILURE_DIAGNOSTICS.md`.

## Milestone 12E.1B update — 2026-12-12

| ID | New evidence | Current status |
|---|---|---|
| CI readiness | Public GitHub Actions history contains two legacy `CI` failures: run [48338540912](https://github.com/0vansh0/CampusSync/actions/runs/48338540912) at `af83e56ec5579fbf250515ddb2d268f0f2c5d119` and run [48722687772](https://github.com/0vansh0/CampusSync/actions/runs/48722687772) at remote HEAD `f259c5a15e43e825905cb096b03111136446806e`. Both visibly failed at `npm run qa:status` (exit 1), before lint/typecheck/test/build. The current modified source-only workflow was not on the remote and has no hosted run. | OPEN / PARTIAL — hosted verification of the current workflow remains required |
| AUTHZ-01, DEP-01, LOAD-01, CONTAINER-01 | No new closure evidence. | Preserve OPEN decisions. |

This corrects the earlier statement that no hosted Actions history existed: two old failed runs are publicly visible, but they do not verify the current workflow. Full logs and branch settings required sign-in and were unavailable. No remote workflow was triggered and no repository settings changed. See `HOSTED_CI_VERIFICATION_REPORT.md` and `MILESTONE_12E_1B_AUDIT.md`.
