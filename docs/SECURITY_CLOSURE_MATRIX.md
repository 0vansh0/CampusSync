# Security closure matrix — 12C.8

| Area | Evidence established | Gap / disposition |
|---|---|---|
| Test database isolation | Run-owned DB, role and volume plus verified cleanup documented across 12C.1 and 12C.7. | Preserve SIM-01 resolved; this audit did not create a new QA run. |
| Cross-student ownership | Selected reservation and pass reads/mutations were rejected in the 12C.2 database/API run. | Does not establish broad resource authorization; AUTHZ-01 open. |
| Institute boundary | Synthetic second-institute fixtures exist in prior test architecture. | Complete direct API, search, aggregates, exports, attachments and socket isolation matrix is absent. |
| Staff assignment | Selected hostel scope and revoked-staff new-action denial were exercised. | Assignment revocation coverage across private reads, sockets, phases and all operation families incomplete. |
| Administrator privilege | Selected admin/staff route scope tested. | Restricted-admin mutations/exports/confidential records not comprehensively executed. |
| Private attachments/reports | No comprehensive retrieval-time IDOR evidence identified. | AUTHZ-01 remains open; test direct IDs, expired URLs, report job ownership, no side effects. |
| Socket authorization | Unrelated student did not receive private event in selected browser scenario. | Cross-institute, assignment, revocation and admin-permission subscriptions remain. |
| Dependencies | Fresh `npm audit --json` and `npm audit --omit=dev --json`: 0 critical, 5 high, 5 moderate each; audit exits 1. Known IDs include GHSA-mrhx-c7xc-m3w5 (Zod), GHSA-ggr8-5vv4-36mx (deepmerge-ts), GHSA-7589-6fvf-x4pw (Effect), and GHSA-c6wh-w8c3-cv3g (glob). | DEP-01 open. Do not infer production safety from omit-dev while the same count appears; investigate package graph and affected APIs. |
| Offline credential privacy | Issued pass stored explicitly in owner-scoped IndexedDB; actual offline display/expiry was tested in 12C.5B. | Remote cancellation/revocation and account-switch cleanup not fully executed. OFF-01 open. |
| External notification | No provider delivery, subscription persistence lifecycle or external send. | PUSH-01 unconfigured; do not claim delivery. |

No comprehensive security run was repeated in 12C.8 due current host memory pressure (approximately 0.09–0.52 GiB free across inspections). Historical evidence is cited, not restated as newly executed.
