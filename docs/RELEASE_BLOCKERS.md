# Release Blockers — Milestone 12A

Historical rows from prior release registers are preserved by reference in `FRONTEND_RELEASE_BLOCKERS.md`; this document records the current audit status.

| ID | Severity | Reproduction / expected | Actual root cause or evidence | Regression evidence | Status |
|---|---|---|---|---|---|
| AUTHZ-01 | P1 | Use synthetic student/staff accounts to substitute private resource IDs; unauthorized requests must deny without data leakage | Cross-student booking/pass read and mutation probes plus assigned-hostel scope tests now run in disposable QA; institute-wide and many private-resource probes remain untested | Integration run `480bfcaed0a3`: auth 9/9, inventory 9/9, immersion 13/13; see 12C.2 reports | OPEN — significant resource/institute authorization evidence incomplete |
| RTA-01 | P1 | Keep student/admin/staff pages open, book from student, observe authorized updates and measure latency | Baseline repeat `6850a4dfd1ca` passed. `4a9e86896402` passed one offline-observer reconnection, duplicate confirmed event and older hold event redelivery; exact root cause of first recovery failure `fb1ed5fbae0f` was transient Socket.IO connect errors triggering HTTP session restoration and clearing valid auth state when API was unreachable. Targeted client fix applied. | Browser propagation now passed in three successful runs; one 1/1 outbox integration run. Duplicate/older event replay and one reconnection scenario passed. Hold release/expiry/cancel, dispatcher/API interruption/restart, room change/swap propagation, admin filter matrix, same-session multi-tab refresh, and 30-sample latency remain unverified. Three comparable timing proxies only (324, 1,039, 1,724 ms). | OPEN — recovery improved and verified narrowly; closure criteria incomplete |
| OPS-01 | P1 | Complete admission, key issue/transfer/return, roommate checkout and turnover; inspect DB | Physical workflows not executed | none | OPEN — operational integrity evidence missing |
| TX-01 | P1 | Race final-bed holds/bookings and operation workflows, inspect constraints/rollback | Current PostgreSQL suites cover a subset only | inventory 9/9, immersion 13/13 | OPEN — broad races missing |
| OFF-01 | P1 | Save issued pass, offline refresh, revoke/replace, reconnect, account switch and inspect stores | Helper-only assertions; UI/lifecycle not end-to-end | prior helper assertions; pass metadata test | OPEN/PARTIAL |
| DEP-01 | P1 review gate | Verify affected production-reachable vulnerable dependency paths; patch safely | Fresh full audit reduced from 2 critical/10 high/7 moderate to 0 critical/5 high/5 moderate; remaining high Prisma/Zod paths and moderate spreadsheet/archive paths require compatibility remediation | Vitest 4.1.12, scoped ws/unzipper/uuid updates; unit/integration/typecheck/lint/build pass; audit remains nonzero | OPEN — applicable high and moderate findings remain |
| A11Y-01 | P2 | Run `npm run qa:test:e2e` | Four axe failures: serious contrast across student/admin/staff/login; admin name mismatch | Reproduced in Milestone 12B Playwright 6/10 | OPEN — confirmed defect |
| OPS-02 | P2 | Reconcile a committed operation after staff assignment revocation with real operation records | Admin lookup works for synthetic not-committed case; committed/revoked scope untested | immersion 13/13 subset | PARTIAL |
| PUSH-01 | P2 | Request consent, register, deliver sandbox push and click safe route | service worker handler only; no registration/provider delivery system | handler unit tests | NOT IMPLEMENTED for delivery |

No confirmed P0 exploit was found in this bounded audit. Several P1 entries are evidence blockers, not assertions that the corresponding code is exploitable. Overall 12A decision is **C — BLOCKED**.

## Milestone 12B update (2026-12-09)

| ID | Severity | New evidence | Status |
|---|---|---|---|
| SIM-01 | P1 | Persistent QA census changed during guarded suites: +1 student, +2 hostels, +309 rooms, +1,021 beds, +7 booking rows, +3 invitations/passes, +1 phase. Shared fixtures were not isolated/cleaned per test run. | Per-run DB/role/volume isolation; two auth runs with identical full model census and verified cleanup; auth/inventory/immersion/realtime integration suites executed against disposable targets; authenticated browser smoke passed; manual QA census unchanged. See `MILESTONE_12C_1_AUDIT.md`. | RESOLVED AND VERIFIED — SIM-01 only |
| OPS-01 | P1 | Final synthetic QA census has 0 admissions and 0 custody records. | OPEN — no physical workflow was executed |
| RTA-01 | P1 | Re-ran outbox rollback 1/1 only; browser propagation still not tested. | OPEN |
| TX-01 | P1 | Re-ran database booking/hold subset successfully; full exception/turnover races remain absent. | OPEN |
| AUTHZ-01 | P1 | No new broad direct resource/institute identifier probes. | OPEN |
| OFF-01 | P1 | No full issued offline pass revoke/replace/account-switch browser scenario. | OPEN |
| A11Y-01 | P2 | Reproduced 4 Playwright failures (6/10 pass). | OPEN |

Detailed evidence: `MILESTONE_12B_E2E_REPORT.md`, `SIMULATION_DATASET_MANIFEST.md`, `SIMULATION_DEFECT_REGISTER.md`, and `FINAL_DATA_RECONCILIATION.md`.

## Milestone 12C.3B current status — 2026-12-10

| ID | Current status | Evidence / remaining closure requirement |
|---|---|---|
| SIM-01 | RESOLVED AND VERIFIED (unchanged) | Run-owned disposable DB/volume cleanup verified in 12C.3B runs; no regression observed. |
| RTA-01 | OPEN — PARTIAL | Three successful browser propagation runs; one recovery fix; one duplicate/old event replay; one outbox integration test. At least 30 independent latency samples and other required lifecycle/recovery scenarios remain absent. |
| AUTHZ-01 | OPEN | 12C.2 evidence remains bounded; 12C.3B unrelated-user socket check does not close the broader resource/institute matrix. |
| DEP-01 | OPEN | Previous dependency audit findings and review requirements remain. No dependency changes were made in 12C.3B. |
| TX-01 | OPEN | No broad transaction/concurrency closure evidence in this milestone. |
| OPS-01 / OPS-02 | OPEN / PARTIAL | Not in scope for 12C.3B. |
| OFF-01 / PUSH-01 | OPEN / NOT IMPLEMENTED for delivery | Not in scope for 12C.3B. |
| A11Y-01 / PERF-01 / LOAD-01 | OPEN | Not closed by this milestone; bundle warning remains visible during browser build. |

## Milestone 12C update (2026-12-09)

| ID | Severity | New evidence | Status |
|---|---|---|---|
| PERF-01 | P2 | Ten authenticated synthetic sessions, 200 profile/dashboard reads, 0 HTTP failures; profile p95 1356.5 ms and dashboard p95 1648.0 ms against proposed 500 ms read target. Root cause not yet isolated. | OPEN — measured latency target missed |
| LOAD-01 | P1 review gate | No controlled 100–2000 VU stage, sustained load, booking writes, mixed operational load, resource telemetry, or capacity saturation test. Existing QA dataset has accumulated fixtures. | OPEN — load capacity unverified |
| TX-01 | P1 | No booking/hold/checkout/key contention scenario was run in 12C; existing broad transaction evidence remains incomplete. | OPEN |
| RTA-01 | P1 | No concurrent socket/browser propagation scenario or propagation latency measurement was run in 12C. | OPEN |
| SIM-01 | P1 | QA census remained at 1008 students, 14 hostels, 2167 rooms, 6753 beds, 58 bookings, 27 invitations, 27 passes, 0 admissions and 0 custody rows. Existing synthetic artifact accumulation remains. A prior active hold expired while API worker was running (1 to 0); no booking count changed. | OPEN — fixture lifecycle not clean |

12C executed only the guarded inventory query benchmark (transaction rolled back), a 10-session/200-read bounded smoke, QA identity checks and root production build. It did not execute stress, spike, soak, mixed-role, socket scalability, physical operations, or broad concurrency scenarios. See `LOAD_TEST_REPORT.md`, `PERFORMANCE_BASELINE.md`, and `MILESTONE_12C_AUDIT.md`. The overall assessment remains **C — BLOCKED**; no P0/P1 integrity defect was observed by these read/query tests, and they do not close existing P1 evidence blockers.

## Milestone 12C.2 update (2026-12-10)

| ID | New evidence | Status |
|---|---|---|
| AUTHZ-01 | Actual synthetic PostgreSQL/API run `480bfcaed0a3`: wrong-role denials, assigned-hostel scope, cross-student booking/pass read and mutation rejection; no unauthorized booking change. The two-institute, restricted-admin, attachment/report, assignment-revocation and socket subscription matrices were not run. | OPEN — evidence incomplete |
| DEP-01 | Full audit 19→10 advisory nodes (critical 2→0, high 10→5, moderate 7→5); prod-omit audit also 16→10 and remains nonzero. Regression suites and production build pass on updated lockfile. Remaining Prisma/Zod high and spreadsheet/archive moderate advisories are documented without claiming safe reachability or accepting risk. | OPEN — required compatible remediation/review remains |

## Milestone 12C.4 update (2026-12-10)

| ID | New evidence | Status |
|---|---|---|
| OPS-01 | Disposable run `dd0401325244`: DB-backed booking, readiness rejection, concurrent two-staff admission, individual key issue/return, and checkout; 1 admission, 1 checkout, 1 custody, 1 key-return and 1 pass were captured pre-cleanup. Shared keys, turnover, browser, QR and wider operations remain untested. | OPEN — physical lifecycle evidence incomplete |
| TX-01 | `cc3ffb80ac59` immersion suite 13/13 passed (includes hold contention); `dd0401325244` concurrent two-staff admission produced one admission. Key/checkout, waitlist, room change/swap, emergency, expiration and broad last-bed races remain untested. | OPEN — transaction scenario matrix incomplete |
| OPS-02 | `dd0401325244`: committed admission reconciled through authorized supervisor API after assignment revocation; staff lookup/new action denied; committed DB result and supervisor audit verified. UI workflow and uncommitted recovery remain untested. | OPEN — API recovery verified; workflow evidence incomplete |
| AUTHZ-01 / DEP-01 / RTA-01 | No new closure evidence in 12C.4; preserve statuses from 12C.2/12C.3B. | OPEN |

12C.4 corrections: readiness input now requires and authorizes `counterId`; key issuance uses transaction-scoped advisory locks with the correct Prisma raw-query API. Final tests verify readiness scope, admission rejection/commit race, committed supervisor recovery, key issue/return and checkout. Root lint, typecheck, 74/74 unit tests and production build passed. Details: `MILESTONE_12C_4_AUDIT.md`.

## Milestone 12C.5 update — 2026-12-10

| ID | New evidence | Current status |
|---|---|---|
| OFF-01 | Disposable browser run `08068583f552` booked a synthetic student and issued/saved a real backend pass; IndexedDB metadata was checked without logging QR data and the pass reappeared after online reload. Worker was active but did not control the refreshed browser page; offline refresh did not execute. Expiration, remote revocation/replacement, logout/account switch, two-account storage inspection and Cache Storage inspection remain unverified. | OPEN — PARTIAL; offline refresh is a release blocker |
| A11Y-01 | Initial authenticated scan `a83f5e674d9f` failed contrast in all three portals (examples: 4.48:1, 4.34:1, 2.56:1); after slate-token correction and reduced-motion stable scan, run `4a9071eea8ab` passed student/admin/staff axe scans 3/3. Historical admin accessible-name mismatch/login contrast and complete route/state/manual matrix were not proven resolved. | OPEN — PARTIAL; broad and manual evidence missing |
| PUSH-01 | Service worker handles push display and safe route clicks, but no server subscription lifecycle, subscription ownership storage, provider/VAPID setup or authorized sandbox delivery is present. Push settings accurately say not configured; no permission was requested and no message delivered. | BLOCKED / NOT CONFIGURED — no end-to-end delivery |

See `MILESTONE_12C_5_AUDIT.md`, `OFFLINE_PASS_LIFECYCLE_TEST_REPORT.md`, `ACCESSIBILITY_REMEDIATION_REPORT.md` and `WEB_PUSH_DELIVERY_TEST_REPORT.md`. QA runs used disposable databases, captured census before cleanup and verified resource removal. No main or persistent QA database was targeted.
