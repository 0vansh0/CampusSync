# Notification preferences

The authenticated `/communication/preferences` API reads and persists user-scoped email, SMS, and WhatsApp enabled/consent state. It rejects enabling a channel without the corresponding verified contact and suppresses pending channel deliveries when the user opts out. The profile settings now surface these existing channel controls, verification/consent state, and actual provider-unavailable state. In-app notifications remain available independently.

Browser push and notification-category preferences are **NOT IMPLEMENTED**. Email, SMS, and WhatsApp are **NOT CONFIGURED**: source inspection found no registered external adapters. Preference enablement is not represented as delivery capability. Live delivery, cross-login persistence, consent withdrawal, and account switching require database-backed runtime verification and remain **BLOCKED** in this environment.
