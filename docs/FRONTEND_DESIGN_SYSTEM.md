# Frontend design system — Milestone 12C.6B

## Baseline audit

`apps/web/src/styles.css` already defined light-only surfaces, semantic Tailwind color tokens and the Source Serif 4 / Inter / Noto Sans Devanagari font stacks. The system was not yet authoritative in actual controls: primary was `#2563EB`, border `#DCE3ED`, focus `#2563EB`, success `#16A34A`, warning `#D97706`, and danger `#DC2626` while several components also hardcoded other colors.

Source audit in `apps/web/src`: 582 `text-xs` uses, 67 exact `text-[10px]` or `text-[11px]` class uses, and 421 `rounded-full` class tokens. These are source counts; utility names can also appear in combined classes. The Tailwind `text-xs` utility is 12px. Five named files measured 644, 618, 559, 326 and 323 physical lines respectively (admin, dashboard, portals, student accommodation, landing). Their detailed measurements are in `FRONTEND_ARCHITECTURE_REFACTOR.md`.

## Current tokens

The root CSS variables now use the approved palette: primary navy `#03326E`, primary text `#0F172A`, secondary text `#475569`, background `#F8FAFC`, surface `#FFFFFF`, border `#E2E8F0`, success `#15803D`, warning `#B45309`, and error `#B91C1C`. The existing Tailwind `@theme inline` mapping remains the token bridge. Body and form controls retain Inter/Noto Sans Devanagari; display headings retain Source Serif 4.

Using WCAG relative luminance for these foreground/background pairs: navy on white 12.46:1; primary text on white 17.85:1; secondary text on white 7.58:1; success on white 5.02:1; warning on white 5.02:1; error on white 6.47:1; primary text on `#F8FAFC` 17.06:1; secondary text on `#F8FAFC` 7.24:1. These calculations cover the named opaque pairs only; they do not establish contrast for every translucent surface or state.

## Shared control rules

- Shared `Button` now uses a 44px minimum height, a modest 8px radius, visible token-based focus ring and navy hover color. A legacy rounded class passed to this component is normalized to the shared radius.
- Existing `Input` already has 44px minimum height; cards and data surfaces already use shared components in `components/ui/surfaces.tsx`.
- Exact 10px and 11px text utilities render at a 12px minimum through a narrowly scoped compatibility rule. The source classes remain for later cleanup; this keeps the current layout while improving legibility.
- Status badges, switches, avatars and selected navigation chips may remain pill-shaped where that shape communicates their role. The full 421-token source inventory has not been manually migrated; one global replacement would break these semantics.
- The Login layout is preserved. No dark theme was introduced.
