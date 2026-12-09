# Routing architecture

## Runtime routes

The authoritative rendered route tree remains in `apps/web/src/routes/app.tsx`. It performs session restoration at the application root and nests protected pages under `Guard` and `Workspace`. `Guard` checks authentication state and the required role before rendering the outlet; backend authorization remains authoritative.

Student routes include the overview, accommodation search, profile, bookings, support, roommate, notification, and compatibility immersion paths. Admin routes include hostel, student, academic, immersion, operations, support, and profile route modules. Staff routes include check-in, checkout, occupancy/inventory, turnover, support, and profile. Historical student immersion links redirect to the student entry route; admin immersion management routes remain present.

## Shared navigation metadata

`apps/web/src/routes/metadata.ts` now owns the top-menu link groups, role home path helper, and `resolvePageTitle(portal, pathname, search, hash)`. Both `TopMenuHeader.tsx` and `layouts/workspace.tsx` call the same resolver, replacing their duplicated title-selection ladders. Search-sensitive booking views are resolved separately (`passes`, `arrival`, `history`, and accommodation); the default booking route remains distinct. Public section titles use the active hash.

This is a navigation/title registry, not a complete declarative Router generator. Required permissions, route breadcrumbs, and all route paths have not yet been consolidated into one metadata schema. Do not treat frontend metadata as an authorization check.

## Deep links and loading

The Router remains responsible for redirects and direct URL handling. Existing route-level `lazy()` boundaries are retained. Dynamic immersion identifiers continue to be route parameters; metadata does not introduce an immersion-specific hardcoded identifier.

## Verification

`tests/route-metadata.test.ts` covers query-specific booking titles, admin subsection precedence, and public hash titles. Full browser refresh/authorization navigation checks were not run as part of this checkpoint.
