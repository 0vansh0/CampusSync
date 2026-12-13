# Offline Pass Revocation and Replacement Tests — Milestone 12C.5B

## Implemented behavior reviewed

When online, the student application revalidates session, current bookings, and saved pass identity/status/version. It removes missing, revoked, superseded, expired, or mismatched records from the owner-scoped IndexedDB vault. A disconnected device cannot learn about remote revocation. Downloaded PDFs, screenshots, or copied QR images cannot be remotely removed.

## Runtime status

The disposable browser run `2adce79a2429` exercised a real issued pass through save, offline display, refresh, and device-clock expiration. It did **not** revoke or replace the booking in a second authorized session. Cancellation, room change, room swap, and post-reconnect pass reconciliation remain **NOT VERIFIED** in this milestone. Existing helper/source tests do not substitute for those browser scenarios.

OFF-01 therefore remains open. Offline presentation is advisory only and never authorizes admission.
