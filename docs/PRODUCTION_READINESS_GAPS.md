# Production Readiness Gaps — Milestone 12A

CampusSync remains an independent synthetic-data prototype. This list is not a production approval.

## Blocking before full simulation

- Independent authenticated BOLA/resource/institute isolation probes.
- Four-context live reservation propagation and reconnect recovery.
- Complete student browser booking/hold/pass journey.
- Physical admission, checkout, shared key custody and turnover database-backed workflows.
- Actual offline-pass revoke/replace/account-switch flow and storage inspection.
- Concurrent final-bed and consequential staff operation cases.
- Resolve the four authenticated/login axe failures (serious contrast and admin name mismatch).
- Review and remediate applicable dependency advisories.

## Infrastructure and governance before staging/live data

- Verified HTTPS deployment, trusted proxy/CORS/origin, secret storage and managed PostgreSQL connection pool.
- Shared Socket.IO adapter if horizontally scaled; worker ownership/retry/monitoring policy.
- Database and private attachment backup/restore with approved RPO/RTO and retention.
- Monitoring/log retention and redaction tests; incident, account recovery and key rotation ownership.
- Institutional approval of accommodation data, category policy, privacy/retention, student communications and operational acceptance.
- Verify IIT Patna branding, hostel names, facility claims and photographs/permissions. No institutional endorsement is claimed.
- Provider consent/configuration and regulatory review for email/SMS/WhatsApp/push; current external delivery is not verified.

## Not in this audit

Load/stress testing at scale, production-like proxy exercises, physical Android/iOS or assistive-technology testing, legal/privacy review and deployment validation. Do not advertise capacity, full WCAG conformance, official authorization or production readiness.
