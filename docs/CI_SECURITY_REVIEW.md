# CI Security Review

## Verified configuration

- Workflow-level permission is `contents: read`.
- Checkout and setup-node action references use full 40-character commit SHAs; checkout uses `persist-credentials: false`.
- Pull request workflow is `pull_request`, not `pull_request_target`; no secrets are referenced or required.
- No deploy, OIDC, cloud, registry, or write permission exists in the source CI workflow.
- CI uses lockfile-based `npm ci` and does not upload artifacts or environment files.
- A clearly fake loopback `DATABASE_URL` is set only to satisfy Prisma schema parsing/generation. There is no PostgreSQL service in this job.
- `QA_EXTERNAL_DELIVERY=false`; source CI does not call notification providers.
- Container builds were moved to the separate manual-only container workflow.

## Known dependency findings

The existing `docs/DEPENDENCY_SECURITY_AUDIT.md` records a nonzero audit: 0 critical, 5 high, and 5 moderate package nodes in the 2026-12-11 report, including production-used Zod/ExcelJS paths and Prisma tooling findings. This milestone did not rerun `npm audit`; CI keeps audits in the separate security workflow and does not suppress or accept findings. DEP-01 remains OPEN.

## Limitations

No fresh secret scan, dependency audit, hosted-runner action review, or branch-protection inspection was executed in this milestone. The repo remote URL is `https://github.com/0vansh0/CampusSync.git`, but remote visibility and settings were not independently queried here. No source was transferred or pushed.
