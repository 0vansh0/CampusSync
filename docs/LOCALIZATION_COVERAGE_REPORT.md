# Localization coverage — 12C.6B

The frontend already uses the existing i18next English/Hindi resources. The new mobile student navigation reuses localized labels for Overview, Book, My Stay (existing “manage stay” translation), and Help. The route error boundary uses the existing localized retry label and provides English/Hindi failure detail. Existing names, roll numbers and institutional identifiers are not translated.

This change did not run a full route-by-route translation audit. The repository still contains English literals in many student, administrator and staff feature screens. Hindi route coverage, Devanagari wrapping at all listed viewport sizes, and translated validation/error states remain **PARTIAL / NOT VERIFIED**. No second localization framework was introduced.
