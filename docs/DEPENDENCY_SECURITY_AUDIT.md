# Dependency Security Audit — Milestone 12C.2

## Commands and environment

Executed 2026-12-10 on source revision `af83e56ec5579fbf250515ddb2d268f0f2c5d119` (working tree dirty): `npm audit --json`, `npm audit --omit=dev --json`, `npm ls --all --json`, plus targeted `npm explain` for `ws`, `unzipper`, `uuid`, `tinypool`, `deepmerge-ts` and `effect`. Registry access succeeded. Full JSON was stored only under ignored `.tmp/` paths; no credentials were copied into documentation.

Runtime baseline: Node v24.17.0, npm 12.2.1, Prisma/Client 6.19.3, PostgreSQL 16.16 for the QA service. Fresh audit before upgrades: full tree 19 nodes (2 critical, 10 high, 7 moderate); `--omit=dev` 16 (0 critical, 10 high, 6 moderate).

## Remediation and fresh result

Compatible/scoped updates: Vitest 3.2.7 → 4.1.12; ExcelJS's `unzipper` 0.10.14 → 0.12.5 and `uuid` 8.3.2 → 11.1.1 through root-level package overrides scoped to ExcelJS 4.4.0; Socket.IO client's nested `ws` 8.21.3 → 8.23.1. Lockfile and install tree resolve these versions (`npm ls` succeeds for the affected package paths).

Fresh audit after changes: full tree 10 nodes (0 critical, 5 high, 5 moderate); `npm audit --omit=dev` also 10 (0 critical, 5 high, 5 moderate). Both commands exit 1 because findings remain.

| Remaining package path | Severity | Audit evidence / applicability |
|---|---:|---|
| `zod` 3.25.76 | High | Direct in API and shared validation; GHSA-mrhx-c7xc-m3w5, range `<4.6.6`, fixed result suggests Zod 4.6.7 (major). API uses Zod for untrusted request validation. Reachable vulnerable constrained-collection patterns were not fully analyzed; do not dismiss. |
| `prisma` / `@prisma/config` 6.19.3 → `deepmerge-ts`, `effect` | High | Prisma CLI is a root dev dependency but is surfaced by the production omit audit through the installed Prisma/client package graph. npm fix suggests Prisma 7.10.1 (major). Migration/client-generation and deployment compatibility work is required before upgrading. |
| `exceljs` 4.4.0 → `archiver`, `archiver-utils`, `glob`, `zip-stream` | Moderate | Direct API dependency for XLSX parsing/export. npm's suggested `exceljs@0.3.0` is an unusable downgrade; remaining archive path advisories need upstream-compatible replacement/fix and malformed XLSX regression coverage. `unzipper`/`uuid` findings were removed by the scoped updates. |

Historical Vitest/tinypool critical advisories, `ws` high advisory and `unzipper` high advisory no longer appear in the fresh audit. Socket.IO's nested vulnerable `ws` instance is patched, though no socket security or propagation claim follows from that dependency update.

## Decision

DEP-01 is **OPEN**. Five high and five moderate nodes remain; the audit is nonzero and at least Zod and ExcelJS are production-used. No risk acceptance was granted and no claim of vulnerability-free status is made. The exact retained before/after JSON is local ignored evidence `.tmp/npm-audit-12c2-*.json`.
