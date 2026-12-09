# Translation coverage audit

The existing English/Hindi i18next resources and parity tests remain authoritative. This change adds English/Hindi strings for notification preferences, integration health, feedback comments privacy/empty states, and common pagination. Existing resource-parity tests are run with the repository test suite.

This is not a full application hardcoded-string or translation-quality audit. Password-recovery labels are absent because recovery routes do not exist. Coverage outside the touched flows is **PARTIALLY AUDITED**; Hindi review by a qualified speaker and route-wide visual reflow remain unverified.
