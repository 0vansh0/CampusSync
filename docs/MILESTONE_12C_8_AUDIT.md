# Milestone 12C.8 audit

**Assessment: A. READY FOR CONTROLLED ISOLATED STAGING INFRASTRUCTURE PREPARATION — PUBLIC RELEASE NOT AUTHORIZED.**

This decision permits isolated synthetic staging preparation only. It does not authorize public exposure, use of real institutional data, paid infrastructure procurement, deployment, or pilot operations.

## Actual work and evidence

- Established the current baseline at `f259c5a15e43e825905cb096b03111136446806e`, with an already dirty worktree. The current source is not represented by this commit alone. Lockfile v3 is `package-lock.json`; 29 PostgreSQL migration directories end at `20261208110000_realtime_outbox_aggregate`.
- Consolidated blocker statuses in `FINAL_RELEASE_BLOCKER_REGISTER.md` and appended a current register to `RELEASE_BLOCKERS.md`; prior historical findings are retained.
- Re-reviewed historical isolated QA evidence and preserved SIM-01 as resolved. No new disposable DB was created. Main `campussync` remained healthy and unused for mutations; persistent `campussync_qa` remained stopped.
- Ran fresh npm full and omit-dev audits. Both exit 1, report 0 critical/5 high/5 moderate. DEP-01 remains open; no major dependency upgrade was attempted without compatibility proof.
- Replaced landing, login and accommodation references to unapproved institutional photography with labeled synthetic CSS panels and corrected the copy that claimed the photos were institutional imagery. Original photos remain in the ignored review archive after hash verification. Source search found no `/images/landing/` references in frontend source or public assets. Final build/archive scan is outstanding; ASSET-01 remains partial.
- Current host free RAM varied from ~0.09 to 0.52 GiB (7.34 GiB total visible); Docker allowance 3.50 GiB. No new fixture-heavy suite or build was launched. This protects the host and means this milestone does not claim new runtime passes.

## Existing executed runtime evidence carried forward

12C.7 evidence is summarized in `MILESTONE_12C_7_AUDIT.md`: 10 authenticated mixed smoke sessions with 4 actual successful bookings and no unexpected HTTP failures (`86b84507bcd4`); read p95 at 50 in-flight was 250.7 ms profile / 404.2 ms dashboard (`9a429921abd0`); integration suites passed 32 tests (`12ec2b19510c`); operations 3 tests (`b3e22ba86dad`); realtime browser smoke 1 test (`ea3c1c7a998c`). All were run-owned disposable runs with cleanup evidence. A single 2,060 ms real-time timing proxy is not a p95 measurement.

No broad authorization matrix, complete transaction matrix, full offline revocation/account-switch lifecycle, 30-sample real-time latency set, sustained mixed load, spike, soak, socket ramp or API/DB/outbox interruption was newly executed.

## Blocker decisions

- SIM-01: **RESOLVED AND VERIFIED** (carry-forward; no regression evidence).
- AUTHZ-01: **OPEN** — resource/institute/role matrix incomplete.
- DEP-01: **OPEN** — fresh audit nonzero; affected package applicability and supported remediation unresolved.
- RTA-01: **OPEN / PARTIAL** — core propagation exists in tested scenario; recovery and representative latency incomplete.
- OPS-01: **OPEN / PARTIAL** — admission, individual key and checkout subset only.
- OPS-02: **OPEN / PARTIAL** — supervisor API committed-operation recovery; user workflow and uncommitted case absent.
- TX-01: **OPEN** — required booking/operations race matrix incomplete.
- OFF-01: **OPEN / PARTIAL** — offline refresh and expiry passed previously; revoke/replace/account-switch matrix incomplete.
- A11Y-01: **OPEN / PARTIAL** — three portal axe scans passed; historical and broad/manual coverage incomplete.
- PUSH-01: **BLOCKED / NOT CONFIGURED** — no provider delivery; deferral needs release-owner approval.
- PERF-01: **OPEN** — bounded results vary; target not repeatably established.
- LOAD-01: **OPEN** — mixed smoke exists, but sustained/spike/soak/failure recovery is staging-dependent.
- ASSET-01: **PARTIAL** — source references removed; final artifact scan and rights review outstanding.

## Quality gates

No root tests, lint, typecheck, production build or browser suite was rerun in 12C.8 because observed free host RAM varied from ~0.09 to 0.52 GiB. Prior successful root-gate evidence belongs to earlier milestone reports and is not presented as a 12C.8 result. The two dependency audits and source/static scans are the fresh checks in this milestone.

## Final decisions

1. **Isolated staging infrastructure preparation:** ready under synthetic-only, private, separate-resource boundaries.
2. **Staging application exposure:** conditional; keep access restricted until AUTHZ-01 and applicable DEP-01 exposure are reviewed.
3. **Real student data:** not ready.
4. **Public production:** not ready/not authorized.
5. **Institutional pilot:** not ready/not authorized.

No production infrastructure was provisioned, no database was reset, no real student data was used, no external notifications were sent, and no deployment occurred. See `STAGING_READINESS_DECISION.md` and `STAGING_VALIDATION_PLAN.md`.
