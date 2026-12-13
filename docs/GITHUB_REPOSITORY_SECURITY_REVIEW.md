# GitHub repository security review — 12E.1A

## Repository and authorization

- Current local `origin`: `https://github.com/0vansh0/CampusSync.git` (fetch/push).
- Read-only GitHub metadata reported this repository as **public** at review time. This does not authorize pushing the current dirty source or CI workflows.
- `gh` was unavailable and no authenticated GitHub CLI/session or private Actions runner authorization was established. No GitHub Actions run IDs exist for this milestone.
- No commit, push, archive, upload, or other source transfer was performed.
- The 12D.4A audit file was not present at the requested location; earlier audit reports and current release decision were consulted where present.

## Source-transfer inventory

The review enumerated tracked and non-ignored untracked paths (564 paths in the captured review). Existing root `.env` and `.env.qa` files were present locally and were not opened or printed; ignore rules exclude them. `.dockerignore` and `.gitignore` exclude environment files, credentials, backups, local databases, QA runs, traces and generated output. Environment example files were identified by path; no secret values were copied to this report.

A high-confidence pattern scan over accessible text files and a separate Git-history scan found no private-key header or common cloud/GitHub/Slack token patterns. This was a limited pattern scan, not a Gitleaks/Trufflehog execution and not proof that all credentials or personal data are absent. Gitleaks and Trufflehog binaries were unavailable locally. No full binary/semantic content scan was completed.

Historical path review found example environment files, but no actual `.env` or key-file paths in Git history. Existing public repository visibility means any historical tracked source is already externally accessible. No evidence of an exposed reusable secret was found in the limited scan; if independent review finds one, rotate it immediately and assess historical exposure. Do not rewrite history automatically.

The source inventory also includes public brand assets and sample inventory/student template files. These require review before any source transfer; templates are not assumed to contain real records. Unapproved institutional photos are ignored/withheld locally according to prior asset reports, but ASSET-01 remains open pending final image/archive scan and rights evidence.

## Workflow safeguards and residuals

Workflow definitions have least privilege (`contents: read`), pinned GitHub action commits, no repository secrets, no registry login, and `persist-credentials: false`. Secret scanning is drafted against full history. Dependency audits intentionally return nonzero for unresolved advisories. Image scanning generates reports without making a vulnerability-free claim.

Before remote execution, move/authorize this source in an owner-approved private repository, inspect all paths and binary content again, configure protected environment reviewers, and establish which pull-request sources are trusted. Current public repository authorization does not satisfy that prerequisite. No workflow can remediate already-public history by itself.
