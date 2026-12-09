# Release blockers and gates

No deployment was performed. This list describes gates that remain open after the bounded audit.

| ID | Severity | Gate | Evidence | Required closure evidence |
|---|---|---|---|---|
| REL-01 | High | Review and resolve production dependency advisories | `npm audit --omit=dev` reports 5 high and 7 moderate vulnerable nodes; fix proposals include major version changes. | Advisory applicability review, compatible dependency changes, full unit/type/build and DB integration regression, clean/reduced audit report. |
| REL-02 | High | PostgreSQL integrity and BOLA regression | Existing DB is not isolated QA; no actual reservation concurrency or unauthorized-ID test run. | Disposable synthetic PostgreSQL environment; last-bed simultaneous attempt, rollback/orphan checks, cross-user/role/phase tests, verified data cleanup. |
| REL-03 | High | Target production configuration | No authorized deployment/staging config available; API binds loopback and proxy/TLS/CORS/backup/log setup not verified. | Documented host topology, TLS/proxy trust, secure DB network, secret store, origin/cookie behavior, backup restore and monitoring checks. |
| REL-04 | Medium | Institutional asset permissions | Register states campus/hostel photographs lack confirmed reuse permission. | Written license/permission or replacement with cleared neutral assets; update asset register. |
| REL-05 | Medium | Git history and secret provenance | `.git` absent; cannot inspect tracked files, commits or release archives from authoritative remote. | Run secret/history scan in actual repository and CI/archive pipeline; rotate any previously exposed credential. |
| REL-06 | Medium | Password recovery claim/affordance | No recovery route found, despite prior login UI copy. | Decide supported recovery policy; remove misleading affordance or implement reviewed secure process, then test enumeration/resets. |
| REL-07 | Medium | Functional security test matrix | Most authorization, pass, upload, notification and physical ops tests not run. | Execute the matrix against isolated staging with synthetic accounts and preserve request/response evidence with secrets redacted. |
| REL-08 | Medium | System disk capacity | C: free space is 0; Vitest worker startup failed with ENOSPC. E: has room and tests passed with temp redirected. | Free system-drive space or standardize test temp/cache on a managed volume; rerun CI-equivalent cleanly. |
| REL-09 | Low | Lint baseline | 8 unused variable/import errors across six files. | Remove dead imports/variables in a reviewed maintenance change; rerun lint. |
| REL-10 | Low | Frontend chunk warning | Main JS 627.62 kB raw / 195.96 kB gzip; Vite warns >500 kB. | Follow up performance split; not a security gate alone. |

## Decision

**BLOCKED** for production-like staging and live institutional use. Private synthetic-demo use may continue only in a controlled local environment, with no real student data, and with awareness that database correctness/security scenarios were not revalidated in this audit. Do not represent the application as institutionally approved. No live records were modified.
