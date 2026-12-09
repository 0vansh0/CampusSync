# Bulk student export audit

The student import/directory workflows exist, but a selected/filter-matched student CSV/XLSX export workflow with scoped record counts, private download authorization, progress, retention and export audit was not located in the inspected frontend/API paths. Inventory export utilities are not evidence of student export support. Student bulk export is **NOT IMPLEMENTED** in this audit. No student records were exported.

Required before implementation: define allowed export fields and role policy, reuse a private bounded export service, verify CSV formula neutralization, record export audit events, and test authorized download isolation. Passwords, tokens and QR credentials must remain excluded.
