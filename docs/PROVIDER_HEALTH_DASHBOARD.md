# Provider health dashboard

An administrator-only `GET /api/admin/integrations/health` API and lazy-loaded `/admin/integrations` screen now report the authenticated request and PostgreSQL probe, notification delivery counts and oldest pending time, process-local worker status, and explicit unavailable/unknown provider states. The API is no-store and requires administrator authorization. It never returns provider secrets or message bodies.

Email, SMS, WhatsApp and browser push are explicitly `NOT_CONFIGURED`; attachment/report health is `UNKNOWN`. This dashboard does not perform provider connectivity checks or test sends. It does not claim end-to-end delivery. Runtime authorization/browser verification remains **IMPLEMENTED BUT NOT VERIFIED** pending API and browser tests.
