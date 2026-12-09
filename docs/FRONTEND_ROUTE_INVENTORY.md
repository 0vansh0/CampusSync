# Frontend Route Inventory — 11I.7

Inventory derived from `apps/web/src/routes/app.tsx`, `features/hostels/routes.tsx`, `features/immersion/academic.tsx`, and `features/immersion/admin-routes.tsx` on 9 December 2026. **90 concrete route templates** are represented when the 16 generated inventory resource paths are expanded; the count includes redirect aliases and wildcard routes. Query-driven booking/pass/history/arrival views share `/student/bookings` and are not counted as separate route paths. Three parent guard/layout declarations are not double-counted as pages. Routes are inventoried from source; except for public paths, they were not individually runtime-tested.

## Public and authentication

| Route | Access | Source behavior | Runtime evidence |
|---|---|---|---|
| `/` | Public | Landing | Production preview / axe PASS |
| `/login` | Public | Login | Production preview / axe / keyboard / locale PASS |
| `/unauthorized` | Public | Role denial notice | Not separately browser-tested |
| `*` | Public fallback | Not-found notice | Not tested |

## Student (guarded by `STUDENT`)

`/student` (redirect), `/student/overview`, `/student/accommodation`, `/student/accommodation/:hostelId`, `/student/accommodation/:hostelId/rooms/:roomId`, `/student/profile`, `/student/immersions` (legacy redirect), `/student/roommates`, `/student/feedback`, `/student/immersions/phase/:phaseId`, `/student/immersions/:id` (legacy redirect), `/student/bookings`, `/student/bookings?view=passes`, `/student/bookings?view=history`, `/student/bookings?view=arrival`, `/student/bookings?view=accommodation`, `/student/stay/pass`, `/student/requests`, `/student/notifications`, `/student/support`.

The nested accommodation paths reuse the student accommodation screen. Pass has a dedicated alias route but renders the existing bookings module. Direct authenticated access, deep-link refresh, data states, and route-level authorization were not exercised because the API/session service was unavailable.

## Administrator (guarded by `ADMIN`)

`/admin`, `/admin/profile`, `/admin/groups` (redirect), `/admin/bookings` (redirect), `/admin/hostels/*`, `/admin/students/*`, `/admin/academic`, `/admin/immersions/*`, `/admin/operations`, `/admin/audit`, `/admin/integrations`, `/admin/accommodation-requests`, `/admin/support`, `/admin/feedback`, `/admin/roommate-reports`.

Nested hostels routes include index, new, generate, import, imports, activity, maintenance, `:hostelId`, `:hostelId/edit`, `:hostelId/explorer`, `:hostelId/maintenance`, `:hostelId/activity`, and list/new/detail/edit paths for each of `blocks`, `floors`, `rooms`, and `beds` (`:hostelId/:resource/:itemId`). Nested students paths include index, import, and `:id`. Nested immersion paths include index, groups, bookings, arrival, new, `:id/edit`, `:id/:tab?`, and fallback.

## Staff (guarded by `STAFF`)

`/staff` (redirect), `/staff/gate`, `/staff/gate/queue`, `/staff/dashboard`, `/staff/hostel`, `/staff/hostel/maintenance`, `/staff/immersions`, `/staff/immersions/:id`, `/staff/groups`, `/staff/check-in`, `/staff/check-out`, `/staff/turnover` (redirect), `/staff/occupancy` (redirect), `/staff/profile`, `/staff/support`.

## Development and route guard observations

- No separate developer/testing-centre frontend route is registered in the main route tree. Development demo account controls in the login source are guarded by `import.meta.env.DEV`; production output string scan found none of the known demo literals tested. Backend development time override is guarded by `NODE_ENV === development` in source, but production API configuration was not exercised.
- `Guard` waits during session initialization, shows a service-unavailable view when session restoration fails, redirects unauthenticated sessions to `/login`, and redirects the wrong role to `/unauthorized`.
- Actual private route load, authorization, invalid resource IDs, loading/empty/error states, browser history, and refresh behavior are **BLOCKED / NOT VERIFIED** without a safe authenticated test environment.
