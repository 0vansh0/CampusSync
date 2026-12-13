# Failure recovery test report

## Executed

* Disposable DB/API setup, migrations, fixtures, and run-owned cleanup were exercised repeatedly. Successful isolated runs: mixed `86b84507bcd4`, read `9a429921abd0`, integration `12ec2b19510c`, physical operations regression `b3e22ba86dad`, browser realtime `ea3c1c7a998c`.
* Mixed run verified 4 committed reservations, 4 passes and 4/4 corresponding confirmation events published after a bounded wait. Database reconciliation found no overlapping confirmed beds.
* Realtime browser smoke recovered authorized rendered views during a healthy single-instance service; it was not an interruption/reconnection test.
* QA runner API/test failures in runs `2d9f2464b4cb`, `77b4ada7cc3b`, `dbd23a8360eb`, `7eb2f155e2c0`, and `37461ecaf094` all captured artifacts/census and cleaned only their own disposable resources. Causes were fixture insufficiency, a harness bed reuse precondition, an invalid Digital Pass field query, and suite dispatch handling; these were corrected in the local test harness. Failed runs were not recategorized as passes.

## Not executed

API restart, PostgreSQL stop/restore, outbox dispatcher interruption, committed-response loss and operation recovery, reconnect storm, rate-limit abuse mix, failed transaction rollback under load, concurrent last-bed male/female allocation, concurrent physical admission/key custody/checkout, waitlist contention, or 30-minute soak. Recovery time and integrity under those injected failures remain UNVERIFIED. Do not infer failure recovery from ordinary outbox publication.

`LOAD-01` stays open. No failure was injected into the persistent or main database.
