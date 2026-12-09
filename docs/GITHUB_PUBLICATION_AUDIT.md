# GitHub publication audit

**Scope:** repository hygiene and first-publication preparation only. No push, commit, database reset, migration, deployment, or business-logic change was performed.

## Repository identity and history

- Workspace: `E:\CampusSync`.
- Git root exists on branch `master`, but `git log` reports no commits and `git ls-files` is empty. The current checkout therefore has no committed file set or local commit history to scan. No remote history was available in this checkout; this report does not make claims about an upstream or another copy.
- No commit hash is available. The source packaging script produces a SHA-256 manifest to support content traceability until a reviewed initial commit exists.
- No sensitive file was tracked, so no `git rm --cached` operation was needed. All project files currently show as untracked.

## Review performed

Reviewed root and workspace configuration, `.gitignore`, both safe environment examples, root and QA Compose files, package scripts and lockfile, Prisma schema/migrations and seed scripts, QA guard/orchestration, GitHub Actions, source packaging, API/web source, README, asset provenance register, prior QA/release-blocker reports, local verification artifact names, and the existing ignored source archive. Used filename-only pattern scanning for common high-confidence private-key/provider-token formats and credential assignments; no matching pattern was found in publishable text files. This is a lightweight scan, not a substitute for a dedicated secret scanner.

`.env` and `.env.qa` exist locally and are ignored by Git. Their values were not included in output or this report. Environment examples contain placeholders only; the access-token and demo passwords are blank in `.env.example`, and QA commands generate local credentials through `npm run qa:init`.

## Git ignore and archive safeguards

`.gitignore` now excludes private environment files, credentials/private keys, auth/browser state, build/dependency output, logs, temporary/test output, local databases/dumps/backups, private uploads, verification screenshots, and local artifacts. It explicitly preserves `.env.example` and `.env.qa.example`.

The existing local `release/campussync-source.zip` is an older ignored artifact. Its file listing contains eight local verification screenshots and six IIT Patna-sourced WebP photos whose redistribution permission is unconfirmed. It is **not suitable for upload**. It was not deleted or overwritten. The updated packager created a separate ignored archive at `release/campussync-publication-v3.zip` (389 source files plus the SHA-256 manifest). Its archive listing was checked: safe environment examples and documentation are present; private env files, dependencies, build output, test screenshots, permission-unconfirmed campus image binaries, and configured private data directories are absent. The packager refuses to overwrite an existing archive and uses a unique staging directory.

The local landing page source still refers to the excluded campus photos. A public clone will require approved replacement images or permission-cleared assets before those parts of the page render as intended. See [asset permission register](asset-permission-register.md). The local `var` tree contained no files during this review. The student and inventory CSV/XLSX templates were opened and contain explicitly synthetic demo examples only.

Largest reviewed publishable assets/files were the CampusSync logo PNG (~1.07 MB), Prisma schema (~85 KB), largest reviewed API router (~123 KB), largest reviewed frontend feature file (~103 KB), and lockfile (~400 KB). No file over 50 MB was found outside dependency/generated/test directories. Local compile cache files and the old archive are ignored.

## Git history and credential exposure

There are no commits in the available history, so no historical credential exposure was observed or could have been remediated. No credential value is reproduced here. If an upstream or alternate repository history is introduced later, scan every reachable ref before publication. If a real credential is found in any history or archive, rotate it first and then decide whether history rewriting is required; deleting it only in a later commit is not sufficient.

## Documentation and CI prepared

- Replaced the stale README with project scope, Mermaid architecture diagram, data/technology overview, local and isolated-QA setup, checks, current status, roadmap, limitations, unofficial-prototype disclaimer, and license/ownership caveat.
- Added `CONTRIBUTING.md`, `SECURITY.md`, `CHANGELOG.md`, `docs/ARCHITECTURE.md`, and `docs/LOCAL_DEVELOPMENT.md`.
- Updated `docs/REPOSITORY_PACKAGING.md`, `docs/asset-permission-register.md`, and `docs/december-2026-configuration.md` to explain ignored local evidence, unconfirmed image rights, and legacy group workflow caveats.
- Replaced the public-only accessibility workflow with `.github/workflows/ci.yml`. It installs dependencies and Chromium, generates a private isolated QA config, starts the separate QA Compose service, migrates/seeds only QA, then runs typecheck, lint, unit tests, PostgreSQL suites, production build, and authenticated browser/axe checks. No live provider credentials or main DB URL are configured in CI. The workflow has not yet run on GitHub.
- No LICENSE file was added. The asset register does not establish complete code ownership or institutional/third-party asset permissions; selecting an open-source license requires owner review.

## Actual verification in this workspace

| Check | Actual result |
| --- | --- |
| `npm run typecheck` | PASS (root command, Prisma generation and both workspaces) |
| `npm run lint` | PASS |
| `npm test` | PASS: 70 tests in 16 files. First attempt failed before test execution because Windows `C:` had 0 bytes free (`ENOSPC`); rerun with `TEMP`/`TMP` pointed to ignored `E:\CampusSync\.tmp\os-temp` passed. No project data or dependencies were removed. |
| `npm run build` | PASS: API and web production builds. Vite output includes a 482.98 kB JS chunk (150.93 kB gzip) and a 334.64 kB JS chunk (99.92 kB gzip); performance optimization is not part of this publication task. |
| `docker compose config --quiet` | PASS (root Compose syntax/config validation only; no container or database mutation) |
| QA Compose `config --quiet` | PASS (QA Compose syntax/config validation only) |
| `npm run source:package -- --output=release/campussync-publication-v3.zip` | PASS; separate archive created without overwriting older local archives; archive exclusion scan passed (389 source files plus manifest). |
| Publishable source text scan | No high-confidence common private-key/provider-token/credential-assignment patterns found. Local `.env` values were not printed. |
| Git state | No commits, no tracked files, no remote history available; no push performed. |

No database-backed integration suite, authenticated browser suite, live GitHub Actions run, external dependency security service, or physical-device/browser matrix was executed for this publication-preparation task. The existing [QA integration report](QA_INTEGRATION_TEST_RESULTS.md) records prior local results and known axe violations; those historical results are not rerun evidence for this task. In particular, that report records four failing authenticated axe scans and missing cross-portal realtime browser verification. The new CI workflow should be expected to surface those findings until fixed.

## Remaining publication concerns

1. **Asset permission:** six IIT Patna-sourced images have no confirmed redistribution right and remain referenced by landing-page code. Keep them excluded. Obtain written permission or use properly licensed replacements and add a resilient local fallback before public visual launch.
2. **Business-policy mismatch:** historical collective group-booking models/routes remain in source even though current product scope requires individual accommodation booking. Review, disable/retire, or clearly isolate these paths before presenting the published source as policy-aligned.
3. **Known accessibility findings:** prior authenticated axe run reported contrast/label violations. Automated checks do not establish full WCAG conformance.
4. **Verification gaps:** staging readiness, physical operations, realtime cross-portal propagation, offline pass vault/revocation, and mobile-device compatibility remain unverified or incomplete in the prior audit record.
5. **License and reporting channel:** no license is applied and no verified private security contact is configured. Decide ownership, asset terms, license, and GitHub private vulnerability reporting before broad publication.
6. **Disk capacity:** Windows `C:` was full during the first test attempt. `C:` was not cleaned. Use a temporary directory on a volume with available space or free space through the workstation owner's normal process before future CI-like runs.
7. **Existing ignored archive:** do not upload `release/campussync-source.zip`; use a newly generated archive only after reviewing its manifest and contents.

## Recommended publication sequence

The commands below are recommendations only; none were run to create a commit or push:

```sh
git status --short --branch
# Review every file, especially untracked files and assets.
git add -A
git diff --cached --check
git status --short
# Run an approved secret scanner over staged contents and all reachable refs.
git commit -m "Prepare CampusSync repository for publication"
git remote -v
# Add an owner-approved remote only after repository, license and visibility review.
```

Do not push until the owner has reviewed the staged file list, excluded-asset decision, license, security contact, known policy mismatch, and CI results. No GitHub remote was configured or contacted during this task.
