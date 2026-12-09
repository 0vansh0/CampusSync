# Frontend refactoring checkpoint — Milestone 11I.1

Date: 9 December 2026. This is a targeted stabilization checkpoint, not a claim that every large portal module has been fully decomposed.

## Changes made

- Login/public and authenticated workspace routes are lazy-loaded independently in `apps/web/src/routes/app.tsx`; route guards, deep links and browser history remain in the existing router.
- `apps/web/src/services/realtime.tsx` dynamically imports Socket.IO only after an authenticated session is available. The existing shared client and event/query behavior are retained.
- Student hostel discovery and phase booking review were extracted to `apps/web/src/features/immersion/student-accommodation.tsx` and loaded on the relevant routes. `portals.tsx` retains its existing phase listing integration.
- Student booking review now rehydrates an owned, unexpired server hold after refresh using the original bed and authoritative `holdExpiresAt`; it does not create a replacement hold or restart the timer.
- The hold release request now targets the existing authenticated student booking endpoint. Browser verification had found the previous URL returned 404.

## Measured source sizes

| Module | Bytes | Lines | Finding |
|---|---:|---:|---|
| `features/dashboard.tsx` | 79,032 | 576 | Multiple dashboard/profile responsibilities remain together. |
| `features/immersion/admin.tsx` | 102,253 | 641 | Administration remains a large multi-responsibility module. |
| `features/immersion/portals.tsx` | 66,947 | 438 | Shared portal workflows remain; accommodation discovery was extracted. |
| `features/immersion/student-accommodation.tsx` | 40,516 | 302 | New route-level student accommodation module. |
| `features/hostels/bulk.tsx` | 38,629 | 304 | Existing safe bulk workflow retained. |
| `features/immersion/arrival-admin.tsx` | 33,744 | 157 | Operational screen remains feature-local. |
| `routes/app.tsx` | 10,602 | 124 | Central route tree; lazy boundaries maintained here. |
| `services/realtime.tsx` | 6,833 | 142 | Authenticated shared realtime lifecycle. |

The prior cleanup entries (`bulk.tsx`, `overview.tsx`, `admin-routes.tsx`, `arrival-admin.tsx`) were checked with repository lint; this checkpoint does not claim additional specific unused-import deletions from those files.

## Boundaries and limitations

This change does not introduce a second booking engine, new query keys, a replacement realtime provider, or frontend eligibility rules. The API continues to own reservation validation and hold timestamps. The broad requested decomposition of `dashboard.tsx`, admin responsibilities, all staff workflows, forms, and feature API/query modules remains incomplete.

No business rules or database schema were changed. No database reset was run.
