# Simulation Defect Register — Milestone 12B

| ID | Severity | Finding | Evidence / root cause | Fix / retest | Status |
|---|---|---|---|---|---|
| SIM-01 | P1 | QA simulation state is not a deterministic clean snapshot; test runs accumulate domain fixtures | Census changed from 1,007 students / 12 hostels / 1,858 rooms / 5,732 beds / 51 bookings / 10 phases to 1,008 / 14 / 2,167 / 6,753 / 58 / 11. Tests share one persistent DB and created rows remain. | No destructive cleanup applied. Isolated per-run DB or reviewed cleanup/clone strategy plus repeatable seed and reconciliation needed. | OPEN |
| SIM-02 | P1 evidence blocker | Physical operation lifecycle remains unverified | No admissions or custody rows in final census; no physical staff workflow was executed. | Execute authorized synthetic browser/API workflow with DB assertions and idempotency/concurrency cases. | OPEN |
| SIM-03 | P1 evidence blocker | Realtime portal propagation remains unverified | Only outbox rollback test ran (1/1); no live multi-context scenario or propagation time. | Four independent authenticated contexts, commit-to-screen timing and reconnect recovery. | OPEN |
| SIM-04 | P1 evidence blocker | Complete BOLA/institute authorization matrix absent | 12A blocker AUTHZ-01 remains open; no direct identifier probes this run. | Run guarded resource-scoped API matrix with synthetic accounts. | OPEN |
| SIM-05 | P1/P2 review | Full offline pass lifecycle/dependency risks are not resolved | No actual saved issued-pass revoke/replace/account-switch run; dependency audit remains nonzero. | Complete browser storage tests and compatible dependency remediation. | OPEN |
| SIM-06 | P2 confirmed | Accessibility regression in login and authenticated screens | Playwright 6/10; student 30 contrast nodes, admin contrast + name mismatch, staff contrast, login 1 contrast node. | Correct accessible tokens/labels and rerun axe; login visual approval should be preserved. | OPEN |
| SIM-07 | P2 | Existing QA seed records `groupsEnabled=true` for December phases | Read-only QA query; collective proposal/hold/confirm routes are 410 and independent-booking tests pass, but legacy group coordination endpoints remain enabled. | Review whether QA phase policy should disable historical group mode; no change made in this simulation. | OPEN / POLICY REVIEW |

No P0 defect was confirmed. P1 evidence blockers are not claims that a code exploit has been proven.
