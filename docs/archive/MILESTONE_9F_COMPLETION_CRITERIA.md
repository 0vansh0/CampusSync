# Milestone 9F — Light-Only Completion Criteria

CampusSync uses one approved light appearance across public, student, administrator, and staff pages. The operating system appearance does not change the interface.

## Appearance criteria

- No Light, Dark, or System selector appears in portal menus or settings.
- No application code reads `prefers-color-scheme`, stores a theme preference, or registers theme change listeners.
- Startup clears the obsolete `campussync_theme_preference_v1` local-storage key when storage is available.
- The root document declares a light color scheme so native controls and browser chrome remain aligned with the approved light UI.
- Shared semantic CSS tokens define the light surfaces, text, borders, actions, and status colours.
- Intentional navy areas remain part of the light design, including branded panels, navigation, and digital passes.
- The approved login layout, QR contrast, and print surfaces remain unchanged.

## Portal and regression criteria

- Student, administrator, and staff pages render with the same light palette on devices configured for either system appearance.
- Desktop and mobile layouts retain their existing navigation, responsive tables, keyboard support, dialogs, loading states, booking operations, and staff workflows.
- Build, type checking, and regression tests pass. Visual contrast and mobile layout checks should be recorded with evidence rather than inferred from compilation.

## Scope note

This document replaces the former dual-appearance expectation for Milestone 9F. It does not claim completion of unrelated Milestone 9F accessibility or responsive work, and does not begin Milestone 9G.
