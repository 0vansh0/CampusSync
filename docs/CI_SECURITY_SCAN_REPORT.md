# CI security scan report — 12E.1A

## Actual results

No GitHub security workflow ran; no CI run ID or scan artifact exists. The workflow definitions are prepared only. The local source review found no common high-confidence secret patterns in a limited text/history scan, but no full secret scanner ran locally.

The latest available dependency evidence is historical: `docs/DEPENDENCY_SECURITY_AUDIT.md` records 0 critical, 5 high and 5 moderate vulnerable package nodes in both full and `--omit=dev` audits, with both commands exiting 1. The report identifies production Zod and ExcelJS paths and Prisma CLI/config paths. This is not a fresh 12E.1A audit. DEP-01 remains OPEN.

## Prepared evidence collection

The security workflow requests full and production npm audit JSON, `npm ls --all --json`, CycloneDX npm SBOM, and full-history Gitleaks SARIF. The container workflow requests CycloneDX image SBOM and Trivy vulnerability/secret/misconfiguration JSON for both built images. No result is reported as clean or passing. Scanner database availability, tool provenance, resulting findings, and uploaded artifact references await execution.

## Decisions

- DEP-01: **OPEN** — current advisory paths need fresh audit, applicability review and compatible remediation or explicit risk approval.
- CONTAINER-01: **OPEN** — no built image or image scan evidence.
- AUTHZ-01: **OPEN** — workflows do not implement the missing authorization matrix by declaration alone.
