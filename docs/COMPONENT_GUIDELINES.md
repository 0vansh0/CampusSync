# Component guidelines

These guidelines document the current shared component boundary and the conventions for ongoing Milestone 8B refactoring.

## Reuse

- Prefer existing controls in `apps/web/src/components/ui/` before adding another generic button, card, badge, input, table, modal, loading, empty, or error component.
- Add a shared component when multiple features need the same interaction and accessibility contract, not merely because two blocks have similar markup.
- Keep domain rules and status transitions in feature code or authoritative API services; generic UI components should render supplied values and callbacks.
- Keep one-use dialogs and forms near their feature until a second real consumer appears.

## Props and accessibility

- Give components explicit TypeScript prop types. Avoid `any`; handle untrusted JSON as `unknown` and narrow it before reading values.
- Keep labels programmatically associated with fields, expose disabled/loading states, and preserve keyboard focus styles.
- Buttons that perform actions use `type="button"` unless they submit a form. Use links for navigation.
- Do not report success for critical booking, occupancy, or inventory operations until the authoritative request succeeds.

## Responsibilities

- Screen components compose feature modules and own page-specific orchestration.
- Feature APIs and query/mutation hooks belong with their feature when they are extracted; shared UI should not know endpoint paths.
- Keep dialogs, tables, and forms out of unrelated screen components when that improves the boundary without duplicating state or validation.
- Prefer readable multiline JSX. The 150–300 line guideline is a review signal, not a hard limit.

## Data and status presentation

- Use server state from TanStack Query and scope keys by authenticated user and domain identifiers. Invalidate authoritative data after mutations.
- Use local state for isolated view state; do not treat local state as proof of a reservation or hold.
- Keep reservation, attendance, phase, key custody, housekeeping, room readiness, and support status machines separate. Add a shared status map per domain with an explicit unknown fallback when centralizing each domain.
- Preserve Asia/Kolkata operational display and timezone-aware formatting.

## Motion

- Respect `prefers-reduced-motion` in Framer Motion transitions. Motion is decorative and must not hide content or block controls.
