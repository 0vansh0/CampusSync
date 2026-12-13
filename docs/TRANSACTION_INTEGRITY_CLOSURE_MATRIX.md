# Transaction integrity closure matrix — 12C.8

| Transaction family | Existing executed evidence | Still required |
|---|---|---|
| Hold / booking | Auth/inventory/immersion suites passed in disposable run `12ec2b19510c`; 4 actual load-smoke bookings in `86b84507bcd4`; no overlapping pairs. | Expiry boundary race, same-operation retry/lost response and cancellation/allocation race. |
| Waitlist | Source and prior integration subset only. | Offer acceptance vs expiry/eligibility and ordinary allocation; duplicate prevention. |
| Room replacement / swap | No complete transaction matrix in 12C.7 evidence. | Consent, atomic commit/rollback, cancellation conflict, pass replacement and history. |
| Protected emergency inventory | Selected protected-inventory authorization test exists in prior integration. | Concurrent protected allocation vs ordinary booking, canonical claim and complete DB reconciliation. |
| Physical admission | 12C.4 run `dd0401325244` exercised concurrent two-staff admission with one effective record. | More rejection conditions/browser workflow and cross-operation concurrency. |
| Key custody | Individual key issue/return exercised in `dd0401325244`. | Shared key, roommate transfer, concurrent issue/return, checkout conflict. |
| Checkout / turnover | One checkout executed and persisted in disposable QA. | Concurrent checkout/custody change, late departure, housekeeping/failed inspection/readiness lifecycle. |
| DB constraints | Existing Prisma schema constraints and selected transaction tests remain active. | Run controlled tests for each required overlap/idempotency constraint; do not claim full coverage from inspection. |

**Decision:** TX-01 remains OPEN. No broad transactional correctness closure is inferred from load smoke or narrow integration cases. A fresh race suite was not run in 12C.8 because host free RAM measured approximately 0.09 GiB; prioritize small isolated PostgreSQL cases when resources recover.
