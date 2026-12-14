# Frontend architecture

**Milestone 8B checkpoint:** 5 December 2026. **Milestone 11I.1 checkpoint:** 9 December 2026. This records architecture observed and targeted refactoring verified in this checkpoint; it is not a claim that every portal has been fully decomposed.

## Current structure

- `apps/web/src/routes/app.tsx` owns the React Router tree, session restoration, role guards, and several lazy route imports.
- `apps/web/src/layouts/workspace.tsx` is the authenticated shared shell. It renders the header, student breadcrumb, page outlet, sign-out action, and footer.
- `apps/web/src/components/navigation/TopMenuHeader.tsx` owns the responsive navigation drawer, account actions, notification popover, and public landing scroll observer.
- `apps/web/src/routes/metadata.ts` is now the shared source for navigation groups, role home paths, and page-title resolution used by the header and workspace.
- `apps/web/src/services/api.ts` owns session state and HTTP/session refresh behavior. Server state is fetched with TanStack Query; local interaction state remains mostly component-local.
- `apps/web/src/components/ui/` already provides shared buttons, cards, badges, inputs, tables, modal, loading, empty, and error surfaces.
- `apps/web/src/features/immersion/` contains immersion admin, student, and staff workflows, but several distinct screens still share very large modules.
- `apps/web/src/features/hostels/` contains inventory, generation/import and related workflows.
- `apps/web/src/features/dashboard.tsx` still combines multiple role dashboards and profiles.

## State and data boundaries

Authentication is held in a Zustand session store. API requests are centralized in `services/api.ts`; feature screens often invoke those request helpers through TanStack Query, and some immersion features use shared query/mutation helpers in `features/immersion/common.tsx`. Most isolated selections, filters, and form values use local React state. There is no app-wide form library; backend validation remains authoritative.

## Build and route loading

The web app uses Vite and React Router. The route tree lazy-loads landing, hostel, immersion, support, and selected operational route modules. Login/public and authenticated workspace are separate lazy routes. The Socket.IO client is loaded only after an authenticated session is available. Accommodation discovery and phase booking review are a distinct lazy feature module.

## Refactoring checkpoint

The header and workspace use one title/navigation metadata module. An unused legacy admin overview implementation was removed, and its nearby unsafe rule formatting cast was replaced by checked `unknown` parsing. Milestone 11I.1 additionally separated student accommodation discovery and hold review, deferred Socket.IO loading until authentication, and split login/public from the authenticated workspace. Admin and student dashboard decomposition, feature API/query modules, reusable form patterns, centralized domain status definitions, and broader staff/admin decomposition remain incomplete. See `FRONTEND_REFACTORING.md` and `archive/MILESTONE_11I_1_AUDIT.md`.

## Milestone 11I.1 current route/data architecture

- `routes/app.tsx`: route tree, lazy public/authenticated entry modules, guards and suspense boundaries.
- `features/immersion/student-accommodation.tsx`: released hostel search and individual room/bed booking view; routes lazy-load this module.
- `services/realtime.tsx`: singleton authenticated Socket.IO lifecycle and targeted TanStack Query invalidation; socket package is dynamically imported after session authentication.
- `services/api.ts`, existing feature query helpers and query key factories remain the API/server-state foundation; this checkpoint does not replace them with a new data layer.
- Existing service worker precaches the offline shell and logo/manifest, caches versioned assets, and bypasses `/api/`.
- Vite visualizer command: `npm run analyze -w @campussync/web`, producing `apps/web/dist/bundle-analysis.html`.
