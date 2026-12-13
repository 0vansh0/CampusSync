# Final load-test reconciliation

All workload databases were run-owned `campussync_test_<12-hex-id>` with matching roles. Each terminal run result states verified removal of run-owned containers and volumes. Persistent `campussync_qa` and main `campussync` were not targets. External delivery was disabled.

| Run | Suite | Baseline | Post-test | Result / cleanup |
|---|---|---|---|---|
| `86b84507bcd4` | mixed-load | 12 students, 600 rooms, 1,500 beds, 0 bookings, 0 outbox | 4 bookings, 4 passes, 8 outbox; 0 bed overlaps | Passed; cleanup verified |
| `9a429921abd0` | performance | 12 students, 0 bookings, 0 outbox | unchanged | Passed; cleanup verified |
| `12ec2b19510c` | integration | 12 students, 0 bookings | 13 students, 7 bookings, 14 outbox after integration suites | Passed; disposable state removed |
| `b3e22ba86dad` | operations | 12 students, 0 bookings | 1 booking, 2 outbox | Passed; disposable state removed |
| `ea3c1c7a998c` | realtime-browser | 8 students, 0 bookings | 1 booking, 2 outbox | Passed; disposable state removed |

Failed preflight/harness attempts are retained under `.qa-runs/` with result, census and cleanup logs; their run IDs are listed in `docs/LOAD_TEST_ENVIRONMENT.md`. The expected committed changes above were captured before disposal. No unowned cleanup was performed. The run-owned DB/volume cleanup is the final state check; the local evidence directory is intentionally retained and ignored by Git.
