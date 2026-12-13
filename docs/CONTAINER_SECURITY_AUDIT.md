# Container security review (12D.1)

## Implemented configuration (static inspection only)

- Multi-stage API build uses lockfile install, Prisma generation, TypeScript compilation and production dependency pruning; runtime uses non-root Node user.
- Node base image is explicitly pinned to 24.22.3 (the current v24 LTS security release at audit time), rather than the local workstation's 24.17.0.
- Web image builds Vite assets and serves them with an unprivileged Nginx image; `/api`, `/socket.io`, SPA fallback and `/sw.js` handling are configured.
- `.dockerignore` excludes environment files, local secrets, dependencies, databases, QA traces, test results, private data and backups while retaining Prisma migrations.
- API, worker and migration credentials are file-mounted. PostgreSQL bootstrap, app and migrator accounts are distinct; migration uses `prisma migrate deploy` only.
- Compose restricts services to private networks, binds the staging web port to loopback, drops capabilities, sets no-new-privileges and uses read-only application roots with tmpfs and a private attachment volume.
- Production config rejects HTTP origins, loopback API binds and embedded background mode.

## Findings and limits

No image was built, inspected or started. Docker Scout CLI v1.28.0 is present, but no image scan or SBOM could run; Trivy and Grype were not found. No container security runtime result is claimed. AUTHZ-01 and DEP-01 remain open; 12C.8 reports five high dependency advisories and incomplete authorization review, so this configuration is not cleared for staging application exposure.

Compose file-backed secrets are suitable for this local preparation only; they are plaintext host files and are not a production secret manager. Base images are fixed version tags but not digest-pinned. Image vulnerability scanning, SBOM/signature policy, TLS termination trust, backup/restore, production storage, network egress policy and reverse-proxy deployment remain review items. The production Compose file is a template and must not be activated without release approval.
