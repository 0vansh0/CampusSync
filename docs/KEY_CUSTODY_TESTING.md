# Key Custody Testing

The staff arrival workflow loads configured key assets for an authorized counter and booking, supports the existing shared-key representation, and records issuance through the server endpoint. Checkout lists outstanding custody and records returns through the authorized key-return API. The UI does not assume one key per student.

The staff local queue stores operation identifiers and references, not key credentials. It reconciles by querying server operation state and never automatically repeats a custody mutation.

**Result:** UI and endpoint code were audited; actual key issuance, shared custody, return, conflicting counters and PostgreSQL record assertions remain **BLOCKED** by unavailable isolated integration infrastructure.
