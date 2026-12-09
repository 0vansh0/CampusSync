# Frontend/API integration matrix (11I.5 scope)

| Feature | Route/component | API | Authorization/persistence | Runtime verification |
|---|---|---|---|---|
| Sign-in help | Approved login | `/#help` | Public help section | Existing route only; password reset not available |
| Channel preferences | Profile settings | `GET/PATCH /communication/preferences` | Authenticated, user-scoped DB record; verified contact required to enable | Source audited; database persistence/browser test pending |
| Integration health | `/admin/integrations` | `GET /admin/integrations/health` | Admin-only; no-store | Type/build and runtime auth check pending |
| Feedback summary | Admin feedback analytics | Existing `/admin/feedback/summary` | Admin router; scoped filters; minimum sample suppression | Source audited; DB integration test pending |
| Feedback comments | Admin feedback analytics | `/admin/feedback/comments` | Admin router; sample suppression and pagination | Source audited; DB integration test pending |
| External communications | Worker dispatch | Existing dispatcher | No adapters configured; no live delivery | Not configured; no messages sent |
| Browser push | None | None | No subscription persistence | Not implemented |

All consequential delivery claims require provider receipts; this UI does not create them.
