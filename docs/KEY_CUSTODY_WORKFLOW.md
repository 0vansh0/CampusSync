# Key Custody Workflow

Key issuance remains after server-confirmed check-in and requires `canIssueKeys`, a current checked-in admission, matching room/bed/hostel/phase, a registered operational key, acknowledgement, and an available exclusive key (or the existing shared-key rule). New issue requests carry a UUID idempotency key. Reuse with the same key and same staff/counter/booking/admission/key returns the original custody; reuse with different request semantics is rejected. A unique nullable database index preserves historical rows while preventing duplicate request keys.

Key return and shared-key transfer use their existing distinct endpoints and authorization rules. Checkout requires active keys to be returned or an appropriately authorized exception. Unrestricted or offline key transfer is not supported. Key return is not yet exposed as a dedicated one-step action from the gate landing page; it remains in the checkout workflow.
