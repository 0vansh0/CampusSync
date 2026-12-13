# Frontend architecture and maintainability — 12C.6B

## Baseline source sizes

Measured from current `apps/web/src` source before this milestone's shared UI changes:

| Feature source | Lines | Bytes |
|---|---:|---:|
| `features/immersion/admin.tsx` | 644 | 102,513 |
| `features/dashboard.tsx` | 618 | 83,932 |
| `features/immersion/portals.tsx` | 559 | 78,837 |
| `features/immersion/student-accommodation.tsx` | 326 | 47,850 |
| `features/auth/landing.tsx` | 323 | 46,183 |

The repository already has feature folders for immersion, hostels, auth, support and dashboards; route-level lazy loading is registered in `routes/app.tsx`. Shared UI lives under `components/ui`. The design remains modular at route level, but the named feature files are still oversized and several contain dense, long JSX lines.

## Changes in this pass

- Added a reusable route render-error boundary. It resets on pathname navigation, gives a safe localized retry message, and intentionally does not log exception contents that might include private route state.
- Added the student-only mobile four-destination bottom navigation for Overview, Book, My Stay and Help. It uses existing routes and i18next labels, marks the current destination, honors the safe area and adds bottom content space.
- Raised the shared action button target to 44px and normalized pill styling for buttons that use the shared component.
- Added a warning-only 300-line ESLint threshold to the five files above. The warning is a refactoring signal, not a failure condition.

## Remaining architecture work

No large feature module was split during this pass. The exact seams for decomposition need component-level regression coverage; splitting large JSX without that coverage would be risky. The lint run identifies all five warnings and root lint still exits successfully. Future work should extract cohesive dashboard/profile, immersion administration, and booking presentation modules while preserving route contracts, query keys and lazy loading. No artificial file fragmentation is claimed.
