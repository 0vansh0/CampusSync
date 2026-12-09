# Audit log architecture

The existing `AuditLog` model is append-only through the application API: this repository exposes create operations for audit events and no ordinary update/delete route. This is application-level behavior, not a database privilege boundary or cryptographic tamper-evident log. Database roles, immutable archival and retention controls have not been independently verified.

The new `GET /api/admin/audit-log` endpoint is administrator-only, paginated (25 default, max 100), and supports time, actor-name, action, resource-type and text filters. It selects actor name/role and event metadata only; arbitrary `detail` JSON is omitted to avoid exposing tokens or unrelated private payloads. The `/admin/audit` page renders those fields with IST timestamps. Audit export and before/after diff are not implemented. Search/open, pagination and cross-role authorization have been typechecked but not browser/integration tested.

