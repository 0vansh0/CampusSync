# Linux CI build report — 12E.1A

## Execution result

**Prepared, not executed.** No authorized private repository or Linux Actions runner was available. The local remote points to a public repository and no source transfer was authorized. Therefore there are no workflow run IDs, Linux runner specifications, remote source-quality results, Docker image IDs/sizes/digests, Nginx runtime outputs, or CI test counts.

## Prepared checks

`.github/workflows/ci.yml` runs locked npm installation, Prisma generation, root lint, root typecheck, root unit tests and root build on Ubuntu 24.04 with Node 24.22.3/npm 12.2.1. `.github/workflows/containers.yml` builds the existing API and web Dockerfiles sequentially without publishing, records image metadata, runs `nginx -t` for the production config and a temporary-certificate staging config, and produces scanner evidence. `.github/workflows/disposable-backup-restore.yml` is a manual protected-environment path for an isolated synthetic schema backup/restore drill.

No Windows Docker image build was attempted. Earlier reports record the Windows host memory constraint; remote Linux compatibility remains unproven until these jobs actually run. Workflow files were not used to claim Docker build, Nginx syntax, image inspection, SBOM, or vulnerability-scan success.

## Required next execution

After an approved private source destination and protected runner are available, execute Source CI and Linux Container Build. Save the actual run IDs and artifact references here. A successful image build alone does not close CONTAINER-01; private runtime, database, worker, network, authorization, browser and recovery requirements remain separately gated.
