# Milestone 12E.1B Audit

## Assessment

**B — PARTIAL.** Public GitHub Actions history was found, but it contains two failures from the older workflow. The current source-only `Source CI` in the dirty worktree has no hosted run. Repository branch settings and full logs are not accessible without authenticated GitHub access. No push, PR, workflow dispatch, or settings change was performed.

## Baseline

- Git branch: `main`; remote default resolves to `main`.
- Remote `main` / HEAD: `f259c5a15e43e825905cb096b03111136446806e`.
- Working tree was broadly dirty before this audit; local `ci.yml` is modified and the companion workflows are untracked. The current CI configuration is not on remote `main`.
- Public repository Actions history showed exactly two runs in the accessible listing, both failed at the old `qa:status` step. Details: [HOSTED_CI_VERIFICATION_REPORT.md](../HOSTED_CI_VERIFICATION_REPORT.md).

## Security and isolation

Static review finds local source CI read-only, with SHA-pinned checkout/setup-node, no secrets, no database service, no artifacts, no deploy/publish step, and a dummy loopback-only PostgreSQL URL. Root unit tests are listed explicitly and avoid PostgreSQL/browser/external services. The separate integration workflow uses the run-owned synthetic QA runner and external delivery disabled. Artifacts are limited to synthetic run metadata/counts/cleanup. See [GITHUB_ACTIONS_SECURITY_AUDIT.md](../GITHUB_ACTIONS_SECURITY_AUDIT.md).

Supply-chain limitations: the old hosted workflow used mutable action tags; current local workflow replaces those with SHAs but has not run. Security scanning uses Gitleaks and Trivy version tags rather than image digests. Dependency review remains nonzero; DEP-01 is still OPEN.

## Branch and failure readiness

Branch rules were not inspectable and were not modified. Require the `Source CI / quality` check only after the current workflow has passed on a hosted runner. Historical failed runs show job failure surfaced, but neither reached the quality/build checks. No deliberately failing current test or build was executed; it would require authorized GitHub write access to an isolated branch/PR. See [BRANCH_PROTECTION_READINESS.md](../BRANCH_PROTECTION_READINESS.md) and [CI_FAILURE_PATH_REPORT.md](../CI_FAILURE_PATH_REPORT.md).

## Actual public hosted runs

| Run ID | Commit | Result | Failure annotation |
|---|---|---|---|
| 48338540912 | `af83e56ec5579fbf250515ddb2d268f0f2c5d119` | Failed, ~3m53s | `npm run qa:status`, exit 1 |
| 48722687772 | `f259c5a15e43e825905cb096b03111136446806e` | Failed, ~1m | `npm run qa:status`, exit 1 |

Both used the legacy `CI` / `verify` workflow, `ubuntu-latest`, Node 22.12.0, and mutable `actions/checkout@v4` / `actions/setup-node@v4`. Full logs and the precise runner version are sign-in gated. No run of the current Node 24.22.3 SHA-pinned workflow exists.

## No changes to existing release decisions

AUTHZ-01, DEP-01, LOAD-01, and CONTAINER-01 remain OPEN. No application/security finding is closed by Actions history or static workflow review. No files outside reports and the existing release-blocker register were changed during this audit.
