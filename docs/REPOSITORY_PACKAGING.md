# Repository Packaging

The checkout has no `.git` metadata, so there is no authoritative commit hash or preserved local revision history to report. Do not initialize a replacement repository or push to a remote as part of this milestone. The source packaging script creates a SHA-256 manifest for the packaged source files to provide reproducible content traceability.

Run `npm run source:package -- --output=release/campussync-publication-review-next.zip` (or choose any new unused filename) to create an ignored archive. The script refuses to overwrite an existing archive and uses a unique temporary staging directory. It stages source code, package manifests/lockfile, Prisma schema and migrations, tests, scripts, GitHub workflows, reviewed environment examples, and documentation. It excludes `.env`/private environment files, `node_modules`, `dist`, test results, local verification screenshots, institution-sourced photos with unconfirmed permission, artifacts, logs, backups, private attachment directories, private data directories, database files and dumps. The generated archive is ignored by Git and is not committed or uploaded.

An older `release/campussync-source.zip` may predate these exclusions. Inspect its file listing before use; do not upload it if it contains excluded artifacts. The script's new output must use a distinct name so existing local archives are preserved.

The packaging step validates archive entries before reporting success. Review archive contents and run an approved secret scanner before any future commit or transfer. No remote push was performed.
