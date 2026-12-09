# Milestone 11I.4 audit

## Executive result

Targeted direct-navigation fixes were implemented for existing global-search result types with real detail/query paths. This does not complete Milestone 11I.4. The largest requested subsystems—scenario forecasting, student bulk export, historical utilization, announcement delivery reporting, policy-backed SLA monitoring and emergency accommodation workspace—remain missing or unverified. No database reset, data mutation, deployment or external communication was performed.

## Source changes

- `apps/api/src/modules/workspace.ts`: return profile/resource IDs and generate exact existing destinations for student, booking, hostel, room, bed and request results.
- `apps/api/src/modules/immersion/router.ts`: validate and apply an exact booking ID filter; accept a request ID filter.
- `apps/api/src/modules/immersion/accommodation-requests.ts`: apply exact request ID to the matching request type.
- `apps/web/src/features/immersion/admin.tsx`: initialize and synchronize booking scope from direct URL parameters.
- `apps/web/src/features/immersion/accommodation-requests.tsx`: preserve exact type/ID query context.
- `apps/web/src/features/support.tsx`: open the ticket referenced by `ticketId`; closing clears that URL state.

## Verification actually run

- `npm run typecheck`: completed without reported errors (Prisma generation and workspace TypeScript checks).
- `npm run lint`: completed without reported errors.
- `npm test`: 13 files, 61 tests passed.
- `npm run build`: passed; Vite transformed 2,263 modules. Largest emitted JS files: `index-PKUNEpOO.js` 474.71 kB (148.84 kB gzip), `esm-DDcEkmYt.js` 334.64 kB (99.92 kB gzip), `use-reduced-motion-BZWNHU3j.js` 140.87 kB (48.07 kB gzip), and `admin-Cs62aAcb.js` 135.84 kB (31.07 kB gzip).
- `npm run test:a11y`: 4 public/login Playwright tests passed. The web server logged unavailable API proxy requests to localhost:3001; these tests do not cover authenticated admin routes.
- `npm run test:immersion`: blocked before test execution by its safety guard because the configured database name does not end in `_qa` or `_test`. No database connection or data mutation occurred. No PostgreSQL-backed admin integration tests, authenticated multi-context tests, production API, or external communication provider tests were run. Those results are **BLOCKED / NOT VERIFIED**, not passed.

## Requirement classification

| Area | Status | Evidence / limitation |
|---|---|---|
| Existing admin command centre and dynamic context | PARTIALLY IMPLEMENTED | Overview exists; full operational metric/context coverage not proven. |
| Capacity filters and category-specific analytics | PARTIALLY IMPLEMENTED | Phase/hostel filters and category rows exist; requested full filter matrix/simulator does not. |
| Canonical current capacity and attendance figures | IMPLEMENTED BUT NOT VERIFIED | Backend `liveCapacity` and SQL-backed overview exist; no DB runtime verification. |
| Scenario attendance/demand forecasting | NOT IMPLEMENTED | No verified scenario simulator or historical rate model. |
| Global search direct paths | IMPLEMENTED BUT NOT VERIFIED | Exact paths/filter IDs fixed in source; no authenticated browser/API proof. |
| Complete search resource coverage and institute isolation | PARTIALLY IMPLEMENTED | Some resource types lack exact detail routes; schema has no admin institute assignment relation. |
| Bulk student CSV/XLSX export | NOT IMPLEMENTED | No scoped private student-export workflow verified. |
| Change/swap history viewer | PARTIALLY IMPLEMENTED | Request histories/audit writes exist; unified allocation/physical-move timeline absent. |
| Historical utilization trends | NOT IMPLEMENTED | No snapshots/reliable historical reconstruction found. |
| Announcement delivery report UI | NOT IMPLEMENTED | Delivery primitives exist; report/filter/retry UI not found. |
| SLA targets and escalation | NOT IMPLEMENTED | No configured policy-backed SLA clock/escalation dashboard found. |
| Emergency accommodation workspace | NOT IMPLEMENTED / BLOCKED | Protected inventory exists; authorized end-to-end emergency workflow not verified. |
| Server-side tables | PARTIALLY IMPLEMENTED | Many lists paginated; accommodation request arrays capped at 500. |
| Real-time admin, accessibility, localization, performance | IMPLEMENTED BUT NOT VERIFIED / PARTIAL | Existing infrastructure and limited public axe tests only; requested authenticated regression matrix not run. |

## Release statement

Milestone 11I.4 is **not complete**. Authenticated direct record navigation requires API-backed tests; the major analytics, export, SLA, emergency and historical reporting requirements need implementation before operational acceptance. No claim of production readiness is made.
