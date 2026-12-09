# Announcement delivery reports audit

The communication engine persists per-channel `NotificationDelivery` records and the dispatcher records suppression, sent, retry/failure and provider message metadata. Provider-unconfigured and contact/consent-unavailable states are suppressed rather than falsely reported as delivered.

An administrator reporting screen with announcement audience counts, channel/outcome filters, read and explicit acknowledgement measures, authorized retry controls and provider state was not found. Provider `SENT` is not proof of recipient delivery or reading. Reporting UI: **NOT IMPLEMENTED**; delivery primitives: **IMPLEMENTED BUT NOT VERIFIED**. No live external provider was configured or contacted.
