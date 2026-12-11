# Real-time Event Failure and Recovery — Milestone 12C.3

## Verified architecture

Reservation confirmation calls `confirmPhaseBooking` in the PostgreSQL `inventoryWrite` transaction. `enqueueBookingEvent` writes the minimal `reservation.confirmed` row to `RealtimeOutbox` using the same transaction client, so rollback removes the outbox row with the booking write. The API worker polls committed rows, emits `domain:event`, then records publication; retry is bounded and delivery is at-least-once (emit followed by process failure may duplicate delivery). Browser event IDs are deduplicated in-process and clients refetch authoritative APIs.

The prior rollback integration test passed in disposable run `480bfcaed0a3` (1/1). That establishes rollback coupling for its tested path; it does not establish browser propagation, duplicate/out-of-order behavior or recovery after worker interruption.

## Failure experiments

| Experiment | Result |
| --- | --- |
| Successful booking while observers remain open | Passed in disposable run `79e26dedfbca`: admin reservation and metric, assigned staff expected arrivals, and Student B inventory updated without refresh; unrelated student received zero events |
| Failed booking / forced rollback | Prior outbox rollback test passed; no new browser case |
| Duplicate event | Not executed |
| Out-of-order event | Not executed |
| Outbox worker interruption after commit | Not executed |
| API restart and pending-row recovery | Not executed |

## Milestone 12C.3B results

| Experiment | Result |
| --- | --- |
| Baseline repeat before source change (`6850a4dfd1ca`) | Passed in a fresh disposable DB; normal booking propagation confirmed |
| Browser network loss during reservation (`fb1ed5fbae0f`) | Failed and retained as evidence; observer auth state was cleared on transient socket transport error |
| Browser network recovery after fix (`4a9e86896402`) | Passed once; admin, dashboard and staff subscriptions returned and missed booking state was retrieved |
| Duplicate confirmed event and older hold event replay (`4a9e86896402`) | Passed once using requeue of existing outbox row IDs in the disposable DB; one rendered booking, unchanged metric and unavailable bed |
| Hold release/expiration/cancellation propagation | Not run |
| Dispatcher interruption, pending outbox recovery, API restart | Not run; dispatcher is a polling loop in the API process, not a separately deployed worker |
| Room change/swap event propagation and admin filter matrix | Not run |

No exactly-once guarantee is claimed. At-least-once behavior is part of the current outbox design; one bounded redelivery scenario showed idempotent rendering and authoritative refetch. It does not verify recovery after a worker/API process interruption. RTA-01 remains open.
