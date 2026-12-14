# Milestone 11F audit

## Scope

Repository inspection found an existing bounded administrator command palette, paginated module-specific tables, import/inventory operations, module activity feeds and live operations counts. The existing capacity document correctly describes its counts as descriptive rather than forecasts. This milestone extends search and adds a central audit-log viewer. It does not complete the larger 11F definition of done.

## Requirement matrix

| Requirement area | Status | Evidence and limits |
| --- | --- | --- |
| Preserve existing UI and operations | IMPLEMENTED BUT NOT VERIFIED | Added admin audit route and search categories only. Regression browser scenarios not run. |
| Administration navigation, deep links | PARTIALLY IMPLEMENTED | Added `/admin/audit`; other admin group navigation remains as before. No Reports Centre route was added. |
| Universal admin search and search resource coverage | PARTIALLY IMPLEMENTED | Expanded bounded server search for phases, maintenance, departments, staff, change/swap requests and waitlist. Some requested resource types (audit entries, reports, commands) are not searchable; destination pages may not select exact records. |
| Server authorization and confidential ticket isolation | IMPLEMENTED BUT NOT VERIFIED | Endpoint is under admin authentication; confidential support tickets and linked maintenance tasks are excluded. No cross-institute model exists, and API authorization tests were not run. |
| Search performance and indexes | PARTIALLY IMPLEMENTED | Limits are enforced and queries use PostgreSQL. No query plan or latency measurement/index migration was performed. |
| Shared advanced DataTable | PARTIALLY IMPLEMENTED | Audit table has server-side filters/pagination; universal sorting, selection, saved columns/views and consistent table adapters are absent. |
| Advanced filters and saved views | PARTIALLY IMPLEMENTED | Audit supports filters; saved views are not implemented. |
| Bulk action semantics, preview and background processing | PARTIALLY IMPLEMENTED | Existing domain-specific student/inventory import operations remain; general persistent bulk jobs, all-matching semantics and recovery are absent. |
| Safe undo/reversal | NOT IMPLEMENTED | No generic undo added; dedicated correction workflows remain required for consequential operations. |
| Audit records and viewer | PARTIALLY IMPLEMENTED | New admin-only paginated/filterable viewer returns redacted metadata. No actor role/institute/request ID/outcome fields are added to the audit schema; no export/diff/database immutable permissions. |
| Reports centre/formats/download lifecycle | NOT IMPLEMENTED | Existing module exports remain; no central catalog, background report jobs, report history or PDF centre. |
| Operational reports and no-show policy | PARTIALLY IMPLEMENTED | Existing dashboards expose state-specific counts. No consolidated reports/no-show classification or configured grace policy. |
| Capacity forecast and simulator | NOT IMPLEMENTED | Existing actual-count overview only; no projection or simulation was added. |
| Command centre, activity and health | PARTIALLY IMPLEMENTED | Existing operations centre remains. No background job activity centre or restricted system health dashboard added. |
| Accessibility and responsive audit page | IMPLEMENTED BUT NOT VERIFIED | Native form controls, labels, responsive layout, pagination and shared table surface; no keyboard/screen-reader/browser audit performed. |
| Mandatory tests and performance evidence | PARTIALLY IMPLEMENTED | Typecheck/build/unit checks listed in completion response. Search, audit API, PostgreSQL authorization, browser and latency tests not run. |

## Numbered specification classification

| # | Status | # | Status | # | Status | # | Status | # | Status |
| ---: | --- | ---: | --- | ---: | --- | ---: | --- | ---: | --- |
| 1 | IMPLEMENTED BUT NOT VERIFIED | 12 | NOT IMPLEMENTED | 23 | NOT IMPLEMENTED | 34 | PARTIALLY IMPLEMENTED | 45 | NOT IMPLEMENTED |
| 2 | PARTIALLY IMPLEMENTED | 13 | PARTIALLY IMPLEMENTED | 24 | PARTIALLY IMPLEMENTED | 35 | PARTIALLY IMPLEMENTED | 46 | PARTIALLY IMPLEMENTED |
| 3 | PARTIALLY IMPLEMENTED | 14 | NOT IMPLEMENTED | 25 | PARTIALLY IMPLEMENTED | 36 | PARTIALLY IMPLEMENTED | 47 | NOT IMPLEMENTED |
| 4 | PARTIALLY IMPLEMENTED | 15 | NOT IMPLEMENTED | 26 | PARTIALLY IMPLEMENTED | 37 | NOT IMPLEMENTED | 48 | PARTIALLY IMPLEMENTED |
| 5 | PARTIALLY IMPLEMENTED | 16 | NOT IMPLEMENTED | 27 | PARTIALLY IMPLEMENTED | 38 | NOT IMPLEMENTED | 49 | PARTIALLY IMPLEMENTED |
| 6 | PARTIALLY IMPLEMENTED | 17 | PARTIALLY IMPLEMENTED | 28 | PARTIALLY IMPLEMENTED | 39 | NOT IMPLEMENTED | 50 | PARTIALLY IMPLEMENTED |
| 7 | PARTIALLY IMPLEMENTED | 18 | PARTIALLY IMPLEMENTED | 29 | PARTIALLY IMPLEMENTED | 40 | NOT IMPLEMENTED | 51 | PARTIALLY IMPLEMENTED |
| 8 | PARTIALLY IMPLEMENTED | 19 | PARTIALLY IMPLEMENTED | 30 | PARTIALLY IMPLEMENTED | 41 | NOT IMPLEMENTED | 52 | IMPLEMENTED BUT NOT VERIFIED |
| 9 | PARTIALLY IMPLEMENTED | 20 | PARTIALLY IMPLEMENTED | 31 | NOT IMPLEMENTED | 42 | PARTIALLY IMPLEMENTED | 53 | IMPLEMENTED BUT NOT VERIFIED |
| 10 | NOT IMPLEMENTED | 21 | PARTIALLY IMPLEMENTED | 32 | PARTIALLY IMPLEMENTED | 43 | NOT IMPLEMENTED | 54 | PARTIALLY IMPLEMENTED |
| 11 | PARTIALLY IMPLEMENTED | 22 | NOT IMPLEMENTED | 33 | PARTIALLY IMPLEMENTED | 44 | NOT IMPLEMENTED | 55 | PARTIALLY IMPLEMENTED |

The numbered status table is intentionally conservative: existing module-specific functionality is not equivalent to the unified system, tests or guarantees requested in the corresponding item.

## Changed files

- `apps/api/src/modules/workspace.ts` — expanded bounded admin search; added `/admin/audit-log` filter/pagination API.
- `apps/web/src/features/admin-search.tsx` — labels added for new search result groups.
- `apps/web/src/features/admin-audit.tsx` — new audit viewer.
- `apps/web/src/routes/app.tsx`, `apps/web/src/routes/metadata.ts` — protected route and navigation/title metadata.
- `docs/GLOBAL_SEARCH_ARCHITECTURE.md`
- `docs/ADMIN_DATA_TABLES.md`
- `docs/BULK_ACTIONS.md`
- `docs/SAFE_REVERSAL_POLICY.md`
- `docs/AUDIT_LOG_ARCHITECTURE.md`
- `docs/REPORTS_CENTRE.md`
- `docs/CAPACITY_FORECASTING.md`
- `docs/ADMIN_METRIC_DEFINITIONS.md`
- `docs/MILESTONE_11F_AUDIT.md`

## Outstanding release work

Administrator institute-level authorization must be designed before multiple institutes share this admin search. Search link targets need browser verification. General bulk-job recovery, reports/export protection, capacity forecast methodology, no-show policy configuration, audit export and expanded PostgreSQL/browser/security tests remain open. No database migration or data mutation was performed for this milestone.

