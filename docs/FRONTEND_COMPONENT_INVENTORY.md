# Frontend component inventory — 12C.6B

## Existing shared components

`components/ui/button.tsx` provides the shared action button and variants. `components/ui/surfaces.tsx` provides `Card`, `Badge`, `Input`, `Table`, `Loading`, `Empty`, `ErrorState` and Radix `Modal`. These should remain the primary shared primitives. Existing feature-level helpers such as `Data`, `PageTable`, `Pager`, `Field`, `Nothing`, and `Heading` in `features/immersion/common.tsx` are domain oriented and should not be replaced with another component library.

## Findings

- Shared primitives are used alongside hand-built controls and inline loading/error/empty markup in several features. There are no duplicate third-party component libraries.
- `Button` now centralizes touch height, focus ring and ordinary corner radius, including for existing callers that supplied `rounded-full`.
- `Input` already has a 44px minimum height. `Table` remains horizontally scrollable and keyboard-focusable, but mobile card conversion is not yet implemented across every large dataset.
- `Loading`, `Empty`, `ErrorState` and `Modal` already exist; route errors lacked a React render boundary. `RouteErrorBoundary` now handles thrown render errors with safe retry.
- A separate shared `PageHeader`, `Skeleton`, toast system or pagination library was not added: equivalent domain/shared functionality already exists, and another parallel primitive would duplicate ownership.

Component consolidation is partial. No authorization, API, query-key or mutation behavior was changed.
