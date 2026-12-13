# GitHub Actions Security Audit — Milestone 12E.1B

## Scope and evidence

Static review of all six workflow files in the current dirty worktree and read-only review of public Actions run pages. The current local `ci.yml` and five companion workflow files are not all present on remote `main`; only the tracked legacy workflow is. No authenticated repository settings, secrets settings, environment rules, logs, or artifact contents were available. No new secret/dependency scan or hosted security execution was run.

## Workflow review

| Workflow | Trigger / permissions | Data and artifacts | Review |
|---|---|---|---|
| `ci.yml` (local dirty version) | `main` push/PR and manual; `contents: read`; checkout credential persistence disabled; actions pinned to full SHAs | Fake loopback `DATABASE_URL`; no service, secret, artifact, deploy or publish | Pull-request event is `pull_request`, not `pull_request_target`; no repository secrets are referenced. Local only, unexecuted remotely. |
| `security.yml` (local untracked) | Push/PR/manual; `contents: read`; full-history checkout; pinned checkout/setup/upload actions | npm audit JSON, dependency tree, CycloneDX SBOM, redacted Gitleaks SARIF; 14-day artifact retention | Existing audit intentionally exits nonzero on advisories. `npm ls` is allowed to fail for diagnostics; audits still fail independently. Gitleaks image is `zricethezav/gitleaks:v8.30.1` (tag, not digest). DEP-01 remains open. |
| `disposable-integration.yml` (local untracked) | Push/PR/manual; `contents: read`; pinned actions | Run-owned synthetic QA database; external delivery false; 7-day manifest/result/census/cleanup artifact | `qa-run.mjs` generates per-run credentials and verifies unique `campussync_test_<id>` DB/project. Manifest contains synthetic run/database/role names and ports, not passwords; census stores model counts and DB identity; logs pass through known-secret redaction. This is source inspection, not hosted artifact inspection. |
| `containers.yml` (local untracked) | Manual only; `contents: read`; pinned checkout/upload | Local image build and scan reports, 14-day retention; no registry push | No push/PR build trigger in current local file. Trivy image uses mutable version tag `aquasec/trivy:0.75.0`; Docker socket is mounted for scanning. Manual execution remains separate from source CI. |
| `disposable-backup-restore.yml` (local untracked) | Manual boolean plus named environment; `contents: read`; pinned checkout/setup-node | Ephemeral synthetic PostgreSQL, generated credentials/keys; no artifact upload | Environment reviewer configuration cannot be verified. The boolean alone is not an approval boundary. PostgreSQL uses `POSTGRES_HOST_AUTH_METHOD=trust` on the job-local service; no public port is configured. Not run. |
| `private-browser-runtime.yml` (local untracked) | Manual boolean plus `private-synthetic-runtime` environment; `contents: read`; pinned actions | Synthetic disposable browser QA; external delivery false; no artifact upload | Required reviewers/environment protection are not verifiable via available access. Input alone does not prove approval. Not run. |

The `qa-run` artifact paths are limited to run manifest, result, count-only census JSON, and cleanup log. `manifest.json` records generated database and role names, ports, run ID, source revision, and fixture metadata but not generated passwords or `DATABASE_URL`. Census output includes database/user identity and aggregate model counts, not student field values. Runner logs are written through redaction for known secret values. This code inspection does not establish that the hosted artifact actually contains only those fields.

## Permissions, secrets, and isolation

- Local source CI asks only for `contents: read`, disables checkout credential persistence, defines no real secret, and exposes no database service. The dummy database URL points to unused loopback port 5432.
- Forked PRs use `pull_request`; no secrets are referenced in source CI. The separate protected-environment jobs are manual-only in the local tree, but actual environment protection settings are unknown.
- All application builds/tests are lockfile-driven with `npm ci`; npm itself is installed globally at exact version 12.2.1 rather than resolved from package-lock. This adds a registry-resolved toolchain package to the supply chain.
- Existing `security.yml` audits dependencies separately and does not suppress the known audit result. The 2026-12-11 recorded result was 0 critical, 5 high, 5 moderate nodes; no fresh audit ran here. DEP-01 stays OPEN.
- No workflow in the local set logs into a registry, publishes an image, deploys, or sends real external communication. No authenticated web/API/browser state is configured in source CI.

## Risks / limitations

1. Current workflows are an uncommitted worktree state; remote history proves only the older CI existed and failed.
2. Gitleaks/Trivy container images are pinned by version tag, not digest. `ubuntu-24.04` is a managed mutable runner image.
3. Public run logs require sign-in; detailed error text and log redaction were not inspectable.
4. Repository secrets, environment reviewers, artifact access controls, branch rules, visibility settings, and retention policy could not be checked.
5. Existing dependency advisories remain unaccepted and unresolved; CI status is not a DEP-01 disposition.
