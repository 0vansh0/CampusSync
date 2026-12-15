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
| SIM-01 | P1 | Persistent QA census changed during guarded suites: +1 student, +2 hostels, +309 rooms, +1,021 beds, +7 booking rows, +3 invitations/passes, +1 phase. Shared fixtures were not isolated/cleaned per test run. | Per-run DB/role/volume isolation; two auth runs with identical full model census and verified cleanup; auth/inventory/immersion/realtime integration suites executed against disposable targets; authenticated browser smoke passed; manual QA census unchanged. See `archive/MILESTONE_12C_1_AUDIT.md`. | RESOLVED AND VERIFIED — SIM-01 only |
| OPS-01 | P1 | Final synthetic QA census has 0 admissions and 0 custody records. | OPEN — no physical workflow was executed |
| RTA-01 | P1 | Re-ran outbox rollback 1/1 only; browser propagation still not tested. | OPEN |
| TX-01 | P1 | Re-ran database booking/hold subset successfully; full exception/turnover races remain absent. | OPEN |
| AUTHZ-01 | P1 | No new broad direct resource/institute identifier probes. | OPEN |
| OFF-01 | P1 | No full issued offline pass revoke/replace/account-switch browser scenario. | OPEN |
| A11Y-01 | P2 | Reproduced 4 Playwright failures (6/10 pass). | OPEN |

Detailed evidence: `archive/MILESTONE_12B_E2E_REPORT.md`, `SIMULATION_DATASET_MANIFEST.md`, `SIMULATION_DEFECT_REGISTER.md`, and `FINAL_DATA_RECONCILIATION.md`.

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

12C executed only the guarded inventory query benchmark (transaction rolled back), a 10-session/200-read bounded smoke, QA identity checks and root production build. It did not execute stress, spike, soak, mixed-role, socket scalability, physical operations, or broad concurrency scenarios. See `LOAD_TEST_REPORT.md`, `PERFORMANCE_BASELINE.md`, and `archive/MILESTONE_12C_AUDIT.md`. The overall assessment remains **C — BLOCKED**; no P0/P1 integrity defect was observed by these read/query tests, and they do not close existing P1 evidence blockers.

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

12C.4 corrections: readiness input now requires and authorizes `counterId`; key issuance uses transaction-scoped advisory locks with the correct Prisma raw-query API. Final tests verify readiness scope, admission rejection/commit race, committed supervisor recovery, key issue/return and checkout. Root lint, typecheck, 74/74 unit tests and production build passed. Details: `archive/MILESTONE_12C_4_AUDIT.md`.

## Milestone 12C.5 update — 2026-12-10

| ID | New evidence | Current status |
|---|---|---|
| OFF-01 | Disposable browser run `08068583f552` booked a synthetic student and issued/saved a real backend pass; IndexedDB metadata was checked without logging QR data and the pass reappeared after online reload. Worker was active but did not control the refreshed browser page; offline refresh did not execute. Expiration, remote revocation/replacement, logout/account switch, two-account storage inspection and Cache Storage inspection remain unverified. | OPEN — PARTIAL; offline refresh is a release blocker |
| A11Y-01 | Initial authenticated scan `a83f5e674d9f` failed contrast in all three portals (examples: 4.48:1, 4.34:1, 2.56:1); after slate-token correction and reduced-motion stable scan, run `4a9071eea8ab` passed student/admin/staff axe scans 3/3. Historical admin accessible-name mismatch/login contrast and complete route/state/manual matrix were not proven resolved. | OPEN — PARTIAL; broad and manual evidence missing |
| PUSH-01 | Service worker handles push display and safe route clicks, but no server subscription lifecycle, subscription ownership storage, provider/VAPID setup or authorized sandbox delivery is present. Push settings accurately say not configured; no permission was requested and no message delivered. | BLOCKED / NOT CONFIGURED — no end-to-end delivery |

See `archive/MILESTONE_12C_5_AUDIT.md`, `OFFLINE_PASS_LIFECYCLE_TEST_REPORT.md`, `ACCESSIBILITY_REMEDIATION_REPORT.md` and `WEB_PUSH_DELIVERY_TEST_REPORT.md`. QA runs used disposable databases, captured census before cleanup and verified resource removal. No main or persistent QA database was targeted.

## Milestone 12C.5B update — 2026-12-11

| ID | New evidence | Current status |
|---|---|---|
| OFF-01 | Root cause confirmed: `import.meta.env.PROD` evaluated false in the preview build inherited from the API's development `NODE_ENV`, removing worker registration. Registration now follows production build mode. Runs `2adce79a2429`, `a9ffd72177ee`, and `a57942fbb9bf` passed actual booked/issued/saved pass offline navigation and refresh, expiry QR hiding, Cache Storage `/api/` exclusion, and PostgreSQL record assertions. Final run verified script/controller diagnostics and generated QR-masked screenshots. | OPEN — PARTIAL; cancellation/revocation, room-change/swap replacement, same-profile logout/account switch and legacy-cache migration still unverified |
| RTA-01 | After removing offline-pass assertions from the real-time spec, independent run `572276cdcd52` passed booking propagation and observer reconnection without refresh; admin record/metric, assigned staff queue and second-student availability updated; unrelated socket received 0 events. Outbox-created-to-render-assertion proxy was 1,784 ms for **one** sample. | OPEN — hold/cancellation, dispatcher/API interruption, room change/swap, filters and 30-sample latency remain outstanding |
| A11Y-01 | Authenticated student/admin/staff axe scans passed 3/3 in `9fcd3689aa1a`; census unchanged and cleanup verified. Login and administrator accessible-name concerns, broad route/state, keyboard and manual AT checks remain. | OPEN — bounded scan only |
| PUSH-01 | No provider/subscription lifecycle configured; no permission requested and no delivery attempted. | BLOCKED / NOT CONFIGURED |
| SIM-01 | 12C.5B runs used run-owned DB/role/volume; cleanup verified for offline `2adce79a2429`, realtime `572276cdcd52`, and a11y `9fcd3689aa1a`. | RESOLVED AND VERIFIED — unchanged |

Quality gates in this work: root `npm test` passed 17 files / 74 tests; `npm run lint`, `npm run typecheck`, and `npm run build` exited 0. The root build retains existing 485.78 kB entry and 334.64 kB secondary chunk measurements. See `archive/MILESTONE_12C_5B_AUDIT.md`; prior findings and failed attempts remain preserved.

## Milestone 12C.6 update — 2026-12-11

| ID | New evidence | Current status |
|---|---|---|
| PERF-01 | Corrected runner uses ten authenticated synthetic sessions, explicit warm-up, exact 1/10/25/50 in-flight request stages, 100 body-consumed samples per profile/dashboard endpoint per stage and nearest-rank percentiles. Historical 1.36–1.65s p95 is not reproduced at concurrency 1–25. Post-change repeats `33e7274db420` and `2066b7570ba1` had zero HTTP failures and verified run-owned cleanup; at concurrency 50 dashboard p95 was 616.5ms and 399.1ms (profile 358.1ms and 207.3ms). Target compliance is variable. A targeted redundant `/api/profile` `deskPhone` lookup was removed; matched p95 is noisy and causal reduction is not established. | OPEN — dashboard target not consistently met; query/pool telemetry and broader endpoints remain incomplete |
| SIM-01 | Both 12C.6 performance runs had identical baseline/post-test censuses and isolated disposable database/role/volume cleanup verified. | RESOLVED AND VERIFIED — no regression observed |
| Other blockers | No new closure evidence for AUTHZ-01, DEP-01, RTA-01, OPS-01, TX-01, OPS-02, OFF-01, A11Y-01, PUSH-01 or LOAD-01. | Preserve prior statuses |

Root `npm run typecheck`, `npm run lint`, `npm test` (17 files / 74 tests), and `npm run build` passed after final code edits. An attempted auth integration runner (`0ea4e4a4adbf`) failed during immersion fixture seeding with Prisma P2028 after 813222ms, before auth tests began; it is not a passed or failed auth test result. Details and reproducible methodology: `archive/MILESTONE_12C_6_AUDIT.md` and `API_BENCHMARK_METHODOLOGY.md`.

## Milestone 12C.6B update — 2026-12-11

| ID | New evidence | Current status |
|---|---|---|
| A11Y-01 | Production-preview disposable run `15ff52f1c536` passed 3 existing authenticated portal axe scans and the new authenticated mobile navigation test (4/4 total). The mobile test checked 320/360/390/412/768/1024/1280px in browser emulation. The baseline and final synthetic QA census matched and run-owned database cleanup was verified. | OPEN — login contrast, historic admin accessible-name scenario, broader protected routes and states, keyboard/manual AT, Hindi and physical-device evidence remain |
| PERF-01 | Root production build passed: entry 492.13 kB raw / 154.20 kB gzip; CSS 91.79 / 16.26 kB gzip; largest secondary shared vendor chunk 334.64 / 99.92 kB gzip. No Lighthouse, route-transfer, LCP/CLS/INP or field data. | OPEN — no frontend runtime performance target verified here |
| Mobile UX | Four-destination student bottom navigation and 44px shared action buttons were added; automated responsive viewport scenario passed. | PARTIAL — full mobile booking completion and the two-minute human usability objective were not tested; no real-device evidence |
| UI maintainability | Central palette aligned; shared action sizing/radius normalized; route error boundary and 300-line warning added. Baseline counts remain 582 `text-xs`, 67 exact 10/11px classes, 421 `rounded-full` tokens; named large modules remain. | PARTIAL — broad token/typography/component migration and large-file decomposition remain |
| ASSET-01 | Repository has no permission evidence for campus/hostel photography; current public bundle includes those images and landing copy describes them as published institutional imagery. | OPEN — obtain written authorization or replace with neutral licensed imagery before public publication |

The first browser prebuild emitted a 735.87 kB entry because the runner passed its development `NODE_ENV` into Vite. The build-only environment was corrected; production-mode disposable run `15ff52f1c536` emitted the same 492.13 kB entry as the root build and passed the selected browser suite. This is a harness correction, not an application optimization. See `LIGHTHOUSE_PERFORMANCE_REPORT.md` and `archive/MILESTONE_12C_6B_AUDIT.md`.

## Milestone 12C.7 update — 2026-12-11

| ID | New evidence | Current status |
|---|---|---|
| LOAD-01 | Run `86b84507bcd4` completed 10 authenticated API journeys/50 requests with 10 in flight; 4 actual holds and confirmations, 4 passes and published confirmation events, zero conflicting confirmed beds, 0 HTTP failures; run-owned cleanup verified. Read run `9a429921abd0` completed 1/10/25/50 exact-worker profile/dashboard stages, 100 samples per endpoint per stage; at 50 workers p95 was 250.7/404.2 ms, zero HTTP failures. Integration run `12ec2b19510c` passed 32 tests; operations run `b3e22ba86dad` passed 3 tests; realtime browser run `ea3c1c7a998c` passed 1 test. All disposable cleanup verified. | OPEN — actual mutation and bounded read workloads now demonstrated; no sustained mixed load, spike, soak, socket scalability/ramp, 30-sample propagation, or injected API/DB/outbox failure recovery. Host had ~0.79 GiB free RAM; higher traffic was not safe to assert. |
| PERF-01 | Fresh profile/dashboard read benchmark meets proposed 500 ms p95 at the 50-worker local stage (250.7/404.2 ms). Separate from prior repeats and workload details in `archive/MILESTONE_12C_7_AUDIT.md`. | OPEN — independent 12C.6 repeated results were variable and this single run is not equivalent evidence to close PERF-01. |
| TX-01 / OPS-01 | Integration suites and existing operations suite passed; mixed load found no conflicting booked bed pairs. This run did not execute the complete required race/turnover matrices. | OPEN — do not infer closure from a short load smoke. |
| RTA-01 | Realtime browser smoke passed once in this milestone; assertion proxy 2,060 ms, n=1. | OPEN — no 30-sample percentile or required interruption/scalability scenarios. |
| Other blockers | No closure evidence for AUTHZ-01, DEP-01, OPS-02, OFF-01, A11Y-01, PUSH-01, SIM-01. | Preserve prior decisions. |

Failed QA harness attempts (`2d9f2464b4cb`, `77b4ada7cc3b`, `dbd23a8360eb`, `7eb2f155e2c0`, `37461ecaf094`) are retained with census and cleanup evidence; causes were a too-small eligible cohort, an overbroad bed uniqueness check, a stale pass-model field in the benchmark, and suite dispatcher handling. They are not represented as passing runs. See `archive/MILESTONE_12C_7_AUDIT.md` and `FINAL_LOAD_TEST_RECONCILIATION.md`.

## Authoritative current status — Milestone 12C.8 (2026-12-11)

This table supersedes neither historical evidence nor individual audit reports; it is the current consolidated decision. Full outstanding scenarios, remediation and closure conditions are in [`FINAL_RELEASE_BLOCKER_REGISTER.md`](FINAL_RELEASE_BLOCKER_REGISTER.md).

| ID | Severity | Current status | Current evidence / missing closure evidence |
|---|---|---|---|
| SIM-01 | P1 | RESOLVED AND VERIFIED | Per-run DB/role/volume isolation and cleanup repeatedly verified; no regression found. |
| AUTHZ-01 | P1 | OPEN — evidence incomplete | Selected cross-student/role/staff checks passed; institute, restricted-admin, attachment/report, assignment-revocation and full socket matrices remain. |
| DEP-01 | P1 | OPEN | Fresh `npm audit` and `--omit=dev` both: 0 critical, 5 high, 5 moderate; production Zod/ExcelJS and Prisma tooling need applicability/remediation review. |
| RTA-01 | P1 | OPEN — partial | Booking propagation and narrow reconnect evidence exist; required lifecycle, interruption and representative latency samples remain. |
| OPS-01 | P1 | OPEN — partial | Admission, individual key and checkout subset executed; shared-key, turnover and full browser/QR cases incomplete. |
| OPS-02 | P1 | OPEN — partial | One committed operation reconciled by supervisor API after assignment revocation; UI and uncommitted case remain. |
| TX-01 | P1 | OPEN | Booking subset passed; hold/expiry, waitlist, replacement/swap, emergency and key/checkout race matrix incomplete. |
| OFF-01 | P1 | OPEN — partial | Offline refresh and expiry verified; revoke/replacement/account-switch and storage lifecycle scenarios incomplete. |
| A11Y-01 | P2 | OPEN — partial | Three portal scans and responsive navigation passed; login/admin historical findings and broad keyboard/Hindi/manual coverage remain. |
| PUSH-01 | P2 | BLOCKED / NOT CONFIGURED | No subscription lifecycle/provider delivery; scope deferment requires release-owner approval. |
| PERF-01 | P1/P2 | OPEN | Bounded p95 results vary; repeatable acceptance criteria not met. |
| LOAD-01 | P1 | OPEN | Mutation smoke/read burst passed; sustained mixed load, spike, soak, socket ramp and failure recovery remain staging-dependent. |
| ASSET-01 | P2 | PARTIAL | Unapproved photo references removed from landing/login/accommodation source and CSS synthetic illustrations added; final build/archive scan and rights evidence pending. |

12C.8 assessment: **READY FOR CONTROLLED ISOLATED STAGING INFRASTRUCTURE PREPARATION — PUBLIC RELEASE NOT AUTHORIZED.** Free host RAM varied from approximately 0.09 to 0.52 GiB; 12C.8 did not rerun root gates or database-backed suites. See `archive/MILESTONE_12C_8_AUDIT.md` and `STAGING_READINESS_DECISION.md`.

## Milestone 12D.1 update — 2026-12-11

| ID | New evidence | Current status |
|---|---|---|
| CONTAINER-01 | Added fixed-version multi-stage API/web image definitions, isolated staging and inactive production Compose templates, separate bootstrap/app/migrator credentials, controlled Prisma deploy migration, external worker lease/heartbeat, and split API/worker health endpoints. Both Compose manifests parse successfully and modified API files pass scoped ESLint. No image was built or container started. | OPEN — runtime architecture, migration, health, worker recovery, image inspection and synthetic end-to-end smoke remain unverified |
| AUTHZ-01 / DEP-01 | No new security closure evidence. | OPEN — preserve 12C.8 decisions |
| All other blockers | No new closure evidence from static container preparation. | Preserve 12C.8 decisions |

At verification, host RAM was 7,698,792 KiB total / 702,528 KiB free and Docker memory limit 3,756,810,240 bytes. Container builds/startup were deferred due low host headroom. `npm run typecheck` exited 1 during Prisma generation with `EPERM` renaming the Windows query-engine DLL, before TypeScript checks began. The milestone assessment is **B. PARTIAL — INFRASTRUCTURE PREPARED BUT REQUIRED RUNTIME EVIDENCE REMAINS INCOMPLETE.** No deployment or main/persistent-QA database operation was performed. See `archive/MILESTONE_12D_1_AUDIT.md` and `CONTAINER_SMOKE_TEST_REPORT.md`.

## Milestone 12D.1B update — 2026-12-11

| ID | New evidence | Current status |
|---|---|---|
| CONTAINER-01 | Prisma DLL lock was traced to the exact loaded engine in CampusSync API PID 4304; only that child and watcher PID 8216 were stopped. Prisma generation, root typecheck, lint, unit tests (17 files / 74 tests) and root production build now pass. Staging Compose now renders run-specific project/network/volume names. No images, staging DB or services were built/started; database role, worker lease and container runtime verification remain unexecuted. | OPEN — configuration and root source gates verified; images/runtime, migration, role separation, worker ownership/recovery, service health and synthetic smoke still required |
| AUTHZ-01 / DEP-01 | No new security closure evidence. | OPEN — preserve 12C.8 decisions |
| Other blockers | No new blocker closure evidence. | Preserve prior status |

At the final resource check host RAM was 7,698,792 KiB total / 632,760 KiB free (~0.60 GiB); Docker was configured for 3,756,810,240 bytes, and only the pre-existing `campussync-db-1` was running. Disk free on `E:` was ~55.5 GiB. No Docker objects were removed. Staging app workflows remain conditional because AUTHZ-01 and DEP-01 are still open. See `archive/MILESTONE_12D_1B_AUDIT.md`, `PRISMA_WINDOWS_BUILD_FIX.md` and `CONTAINER_BUILD_REPORT.md`.

## Milestone 12D.2 update — 2026-12-12

| ID | New evidence | Current status |
|---|---|---|
| CONTAINER-01 | Nginx route/proxy/cache/header configuration prepared; both staging and production Compose templates parse with their example environment files. No Nginx syntax check, image build, container start, TLS test, runtime network test, or image scan ran. | OPEN — container runtime and network verification remain incomplete |
| AUTHZ-01 | No new authenticated resource-level runtime tests. Private attachments remain API-served by source inspection only. | OPEN — cross-institute/admin/attachment/report/staff/socket cases remain |
| DEP-01 | No new npm audit or dependency remediation was performed. Preserve 12C.8 advisory findings. | OPEN — applicable vulnerable paths still require remediation/review |
| Other blockers | No applicable closure evidence produced by network configuration preparation. | Preserve prior statuses |

The staging Compose configuration remains loopback-only and application exposure remains conditional on the prior gate. Host free memory was approximately 0.56 GiB at this check; no builds or services were started. See `archive/MILESTONE_12D_2_AUDIT.md`, `PRODUCTION_NETWORK_ARCHITECTURE.md` and `NETWORK_SECURITY_TEST_PLAN.md`.

## Milestone 12D.3 update — 2026-12-12

| ID | New evidence | Current status |
|---|---|---|
| DR-01 | Added guarded encrypted logical backup/restore/retention tooling and recovery procedures. No PostgreSQL client tools or `age` were available; no archive, restore, role, attachment, PITR or RPO/RTO test ran. | OPEN — recovery infrastructure prepared; runtime evidence missing |
| CONTAINER-01 | No new container runtime evidence. | OPEN — preserve 12D.1B/12D.2 findings |
| AUTHZ-01 / DEP-01 | No new authorization or dependency audit evidence. | OPEN — staging app exposure remains conditional |
| All other blockers | No applicable closure evidence from backup/recovery preparation. | Preserve existing statuses |

The 12D.3 audit found approximately 0.65 GiB free RAM and no PostgreSQL/age CLI tools; no database, container, or volume was touched. See `archive/MILESTONE_12D_3_AUDIT.md`, `DATABASE_BACKUP_RESTORE_REPORT.md` and the DR-01 row in `FINAL_RELEASE_BLOCKER_REGISTER.md`.

## Milestone 12E.1A update — 2026-12-12

| ID | New evidence | Current status |
|---|---|---|
| CONTAINER-01 | Split Linux source, image, and disposable integration workflows were prepared locally. The GitHub remote is public and no authorized private runner/session was available; nothing was pushed or run. | OPEN — actual Linux image builds, Nginx validation, inspection, and isolated runtime evidence remain absent. |
| DR-01 | A manually gated recovery workflow and 8 local target-guard unit tests were added. No workflow, PostgreSQL service, encrypted archive or restore was executed. The proposed drill verifies an empty migrated schema and empty attachment set only. | OPEN — actual authorized drill and populated attachment/business reconciliation evidence remain required. |
| AUTHZ-01 | Workflow definitions do not fill the outstanding authorization matrix; no new authenticated tests ran. | OPEN — preserve prior missing cross-institute, restricted-admin, attachment/report, revocation, inventory/category and socket cases. |
| DEP-01 | No fresh audit or remediation ran. Existing 12C.8 audit records 0 critical, 5 high and 5 moderate nodes (both full and production audit exited 1). | OPEN — advisory-level review and compatible fixes or explicit approval remain required. |
| Other blockers | No new closure evidence. | Unchanged; see `FINAL_RELEASE_BLOCKER_REGISTER.md`. |

The workflow files and 12E.1A evidence documents are local working-tree changes only. The public remote is not an authorized destination for this dirty source. No Docker build, CI workflow, DB, or browser test was executed in this milestone. See `archive/MILESTONE_12E_1A_AUDIT.md` and `GITHUB_REPOSITORY_SECURITY_REVIEW.md`.

## Milestone 12E.1A source CI follow-up — 2026-12-12

Source validation CI is now scoped to `main` pushes and pull requests targeting `main`, plus manual dispatch. Local YAML/policy validation and 79 unit tests passed, but no GitHub-hosted run occurred. CI configuration itself does not close any application or infrastructure blocker.

| ID | Current decision | 12E.1A follow-up evidence |
|---|---|---|
| AUTHZ-01 | OPEN | No new authenticated authorization matrix tests ran; prior cross-institute and private-resource evidence gaps remain. |
| DEP-01 | OPEN | No fresh audit ran. Existing audit is nonzero; separate dependency workflow does not convert the result to an acceptance. |
| LOAD-01 | OPEN | No load test ran. |
| CONTAINER-01 | OPEN | No hosted build, image scan, Nginx/runtime verification, or Linux source job executed. Container workflow is manual-only. |
| DR-01 | OPEN | No backup/restore workflow executed. |

All other blocker decisions remain unchanged. See `archive/MILESTONE_12E_1A_AUDIT.md` and the five current CI reports. No release authorization follows from the workflow configuration.

## Milestone 12E.1B update — 2026-12-12

| ID | New evidence | Current status |
|---|---|---|
| CI / hosted validation | Two public historical Actions runs (IDs `48338540912`, `48722687772`) of the legacy `CI` workflow failed at `npm run qa:status` before quality gates. Current local source-only workflow remains uncommitted and has no hosted execution. Branch rules/settings could not be inspected. | PARTIAL — current workflow hosted verification and branch protection evidence missing |
| AUTHZ-01 | No new authenticated resource authorization tests. | OPEN — preserve prior evidence gaps |
| DEP-01 | No fresh dependency audit or remediation in 12E.1B; known advisories remain unresolved. | OPEN |
| LOAD-01 | No load verification executed. | OPEN |
| CONTAINER-01 | No image build or runtime verification executed. | OPEN |
| DR-01 | No backup/restore or recovery verification executed. | OPEN |

No existing blocker was closed. No push, PR, merge, workflow dispatch, branch-protection change, deployment, database operation, or new source-level test was performed for this audit. See `HOSTED_CI_VERIFICATION_REPORT.md`, `GITHUB_ACTIONS_SECURITY_AUDIT.md`, `BRANCH_PROTECTION_READINESS.md`, `CI_FAILURE_PATH_REPORT.md`, and `archive/MILESTONE_12E_1B_AUDIT.md`.

## Milestone 12E.2 update — 2026-12-12

| ID | New evidence | Current status |
|---|---|---|
| Observability foundation | Structured request/worker logs, bounded process-local metrics, an admin-authorized diagnostic endpoint, generic liveness/readiness responses, backlog/lease sampling, and privacy tests were added. Root typecheck, lint and 85 unit tests pass. | PARTIAL — no production build, live database/API/worker/realtime verification, external alerting, retention sink, or hosted CI run. This does not close a security or release blocker. |
| AUTHZ-01 / DEP-01 / LOAD-01 / CONTAINER-01 / DR-01 | No independent closure evidence was produced by local observability work. | OPEN — preserve current decisions. |
| Other release blockers | No changes to closure evidence or prior outcomes. | Unchanged. |

Host free RAM was 0.57 GiB at the production-build safety check; the build was not attempted. No database, Docker stack, remote telemetry, notification service, or persistent environment was used. See `archive/MILESTONE_12E_2_AUDIT.md` and its supporting observability reports.
## Milestone 12E.3A — Student Assistant (2026-12-12)

The existing assistant dock now uses authenticated student-owned persisted conversations and fixed read-only student tools. `npm test` passed 20 files / 93 tests; API/web workspace typechecks, API TypeScript build, lint, and Prisma schema validation passed. `npm run db:generate` was blocked by Windows Prisma query-engine DLL EPERM while the CampusSync API process was running; no live service was stopped. The migration was not applied, no database-backed route test or browser test ran, and web asset build was not attempted under approximately 0.62 GiB free RAM. No provider is configured and policy search has no approved corpus. See `archive/MILESTONE_12E_3A_AUDIT.md`.

No existing blocker status is changed by assistant implementation. AUTHZ-01, DEP-01, CONTAINER-01, DR-01 and other unresolved release blockers remain as previously recorded.
## Milestone 12E.3B — Administrator Copilot scope gate (2026-12-12)

Live admin analytics are not implemented. Authenticated `Identity` and the data model lack an admin-to-institute assignment; current admin overview queries are role-authenticated but do not validate an admin's institute scope and are not safe for assistant reuse. Existing assistant admin tool placeholders continue to return a scope-unavailable result without querying data. The dock now states analytics are disabled and shows an accuracy notice. Unit regression tests passed; web typecheck, local production asset build, and root lint passed (with four existing warnings). The production build preceded the final admin-specific intro copy refinement; that final UI change passed typecheck/lint but was not rebuilt under low memory. Admin analytics and admin conversation persistence remain blocked pending a verified scope/authorization foundation and isolated cross-institute tests. AUTHZ-01 remains OPEN; no blocker is closed. See `archive/MILESTONE_12E_3B_AUDIT.md` and `AI_ROLE_PERMISSION_MATRIX.md`.

## Milestone 12E.3A.1 verification update — 2026-12-12

No blocker is closed by this pass. The repository remained on HEAD `f259c5a15e43e825905cb096b03111136446806e`; the current API held the Prisma engine DLL and the generated-client fingerprint was stale for the current schema. Host free memory was approximately 0.39 GiB, with local API/web/development-PostgreSQL services already running. No additional database service, migration, test suite, build, browser test, or process stop was performed. PostgreSQL-backed assistant authorization and browser evidence remain absent. 12E.3A remains **PARTIAL / not closed**; AUTHZ-01 and all other prior release blocker decisions remain unchanged. See the dated section in `archive/MILESTONE_12E_3A_AUDIT.md`.

## Photo restoration update — 2026-12-13

The six original campus/hostel WebP assets were restored from the local review archive to `apps/web/public/images/landing/` and referenced by the landing hero/gallery, login showcase and student accommodation cards. SHA-256 checks matched each public copy to its review-archive source. The requested image files were not present in the inspected Git history, so no historical `git checkout` was possible. Reuse permission remains unconfirmed; ASSET-01 stays OPEN and public redistribution remains blocked pending written permission or replacement with authorized assets. See `asset-permission-register.md`.

## Runtime Bring-Up & Release Readiness verification — 2026-12-15

| Area / blocker | Observed evidence | Current decision |
|---|---|---|
| Local API and web connectivity | Existing listeners were already present on API `localhost:3001` and Vite `localhost:5174` (also Vite `5173`). `GET /api/health/live`, `GET /api/health/ready`, and `GET /api/public/schedule` returned HTTP 200 directly or through the `5174` proxy. No duplicate services were started. | Connectivity verified for these endpoints only; application flows remain unverified. |
| Student login / session | A synthetic login request for `student0003@campussync.example` through the `5174` proxy returned HTTP 500 `INTERNAL_ERROR`; no session cookie was issued. No password or secret was printed. Browser walkthrough could not proceed past authentication. | BLOCKED — student, staff, and admin browser flows not verified. |
| Database / migration safety | Read-only Prisma status identified database `campussync` on `127.0.0.1:5432` and five pending migrations: `20261211120000_background_worker_heartbeat`, `20261212100000_assistant_conversations`, `20261213100000_remove_legacy_group_booking`, `20261213120000_pilot_notifications_privacy_flags`, and `20261215120000_admin_institute_scope`. The legacy group-booking migration drops columns/tables. No migration, `db push`, seed, or database write was run. The seed requires an isolated per-run QA identity and rejects the root development environment. | OPEN — use an authorized disposable database; review the destructive legacy-data migration before applying it anywhere with retained data. |
| Prisma / API build | `npm run build -w @campussync/api` exited 2. Generated-client/schema drift causes errors in `arrival.ts` (nullable phase and floor relation), and `workspace.ts` (missing `User.instituteId` and audit relation filters). Root build was not run because it regenerates Prisma Client while the existing API is running and the Windows engine DLL lock has previously prevented safe generation. | OPEN — reconcile schema, migrations, generated client, and API types in an isolated verification environment. |
| Unit tests and web build | `npm test` passed 22 files / 102 tests. The web workspace production build previously passed with a 155.5 KiB gzipped entry under its 160 KiB budget; this is not a full-stack build or runtime verification. | Unit suite passes; API build and authenticated integration/browser verification remain incomplete. |
| Dependency audit | `npm audit --json` exited 1: 10 findings (0 critical, 5 high, 5 moderate). Reported affected paths include Prisma 6 dependencies, Zod, and ExcelJS dependency paths; remediation may require major or breaking changes. | DEP-01 OPEN — findings require package-by-package review and compatible remediation or explicit risk acceptance. |
| Release blockers | No new evidence closes authorization, dependency, container/runtime, disaster recovery, worker/outbox, offline, operations, transaction, or load/concurrency criteria. External notification and LLM providers remain disabled/unconfigured. | AUTHZ-01, DEP-01, CONTAINER-01, DR-01, RTA-01, OFF-01, OPS-01, TX-01, PERF-01, LOAD-01 and other existing blockers remain OPEN as previously recorded. |

No database writes, migrations, seed operations, deployments, or process termination occurred during this verification. Do not treat the local health endpoints or unit tests as staging or production readiness evidence. A safe next runtime pass requires an owner-authorized isolated QA environment with a unique disposable database/role and enough available resources to generate Prisma Client, apply reviewed migrations, and run authenticated API and browser tests. Preserve historical blocker findings above; this update closes no blocker.

## Runtime recovery follow-up — 2026-12-15

| Check | Evidence | Decision |
|---|---|---|
| API compile | Updated the pass booking type to preserve nullable `phase`, added a safe missing-phase conflict, and read `floor` through `bed.room.floor`. Replaced unsupported audit-log relation filters with scoped scalar ID filters. Stopped the API watcher/server only as part of the requested restart, generated Prisma Client v6.19.3, then `npm run build -w @campussync/api` exited 0. | API TypeScript build passes against the current schema/client. |
| Local database migrations | `node --env-file=.env ./node_modules/prisma/build/index.js migrate deploy --schema apps/api/prisma/schema.prisma` applied the five pending migrations to `campussync` at loopback port 5432. Follow-up `migrate status` reports all 34 migrations applied. Before migration, legacy group tables and `StudentBooking` legacy links were counted and all had zero rows. | Local development schema is current. This does not constitute isolated QA or production migration evidence. |
| Demo account readiness | The requested synthetic student and demo staff/admin accounts already existed; both December 2026 phases were published and the student had Phase 1/2 eligibility. The student had no confirmed booking or active pass. The existing seed defines demo admin institute mapping to `demo-institute`; that institute is the sole demo institute. Only the two exact demo admin rows were assigned to that institute, and the action was audited. No seed command was run. | Demo login and scoped admin access are enabled. QR issuance/printing cannot be verified until a synthetic booking exists. |
| Browser login and routes | Headless Chromium through Vite `127.0.0.1:5174`: Student login succeeded; `/student/overview`, `/student/accommodation`, `/student/bookings`, and `/student/stay/pass` rendered with no route API failures in the route-isolated run. Staff login succeeded; `/staff/gate`, `/staff/turnover`, `/staff/operations`, and `/staff/sync` rendered without API failures or page exceptions. Admin login succeeded; `/admin`, `/admin/students`, and `/admin/pilot` rendered without API failures or page exceptions after demo scope mapping. | Local demo portal smoke checks pass. No booking lifecycle, QR, physical admission, checkout mutation, or responsive/offline test is claimed. |
| Unit suite | `npm test` exited 0: 22 test files, 102 tests passed. | Pass. |
| Remaining release blockers | No evidence here closes AUTHZ-01, DEP-01, CONTAINER-01, DR-01, LOAD-01, PERF-01, OFF-01, RTA-01, OPS-01 or TX-01. Prior `npm audit` findings remain open; external notification and LLM providers are still disabled/unconfigured. | OPEN — no production or staging approval. |

The API and Vite dev servers remain listening on loopback ports 3001 and 5174. No public exposure was enabled. The local migration operation modified the development database as expressly requested; no real institutional records were introduced. The requested browser smoke used existing synthetic demo identities. Student pass/print verification remains blocked by the absence of a confirmed synthetic booking for `student0003`.

## Pre-production hardening follow-up — 2026-12-15

This follow-up records the actual isolated-QA attempt and a static production-configuration review. It does **not** close any release blocker.

| Blocker / area | Evidence from this pass | Decision |
|---|---|---|
| TX-01 — concurrent bed claims / pass idempotency | Ran `npm run qa:run -- run --suite immersion --students 8` against runner-owned PostgreSQL database `campussync_test_3cd6d4afa72d`, role/project scoped to run `3cd6d4afa72d`. Preflight, target identity, migrations, and base synthetic seed completed. Immersion fixture seeding then failed before the test assertions: Prisma error P2028, transaction exceeded its 801,625 ms timeout while `publish()` queried `immersionBatch.deleteMany` (`apps/api/src/modules/immersion/service.ts:123`, called by `apps/api/prisma/seed-immersions.ts:255,264`). Concurrent-claim and pass-reload tests were therefore **not reached**. The QA runner verified cleanup of only its own container and volume; the pre-existing `campussync-db-1` and other services were untouched. | **OPEN — NOT VERIFIED.** Retry on an owner-authorized runner with adequate free memory after fixing or bounding the synthetic immersion seed transaction. |
| AUTHZ-01 — cross-institute admin isolation | The corresponding assistant integration test exists, but no authorization assertions ran because the disposable fixture setup failed before the suite. | **OPEN — NOT VERIFIED.** Require passing database-backed cross-institute requests/assertions on the isolated QA database. |
| DEP-01 — dependencies | Fresh `npm audit --json` and `npm audit --omit=dev --json` each exited 1 and reported 10 findings: 0 critical, 5 high, 5 moderate. High findings: Prisma and `@prisma/config` (Prisma 6.19.3; npm's fix is Prisma 7.10.1, major), `deepmerge-ts` <8.0.0 (GHSA-ggr8-5vv4-36mx; transitive through `@prisma/config`), `effect` <=3.22.0 (GHSA-7589-6fvf-x4pw; transitive through `@prisma/config`), and Zod <4.6.6 (GHSA-mrhx-c7xc-m3w5; installed 3.25.76; npm's fix is Zod 4.6.7, major). No dependency versions or lockfile were changed in this pass; the major upgrades were not applied without a compatibility migration and complete regression verification. | **OPEN — NOT REMEDIATED.** Track a targeted Prisma 7 and Zod 4 compatibility upgrade, advisory-by-advisory validation, and a fresh audit. No residual risk has been accepted. |
| CONTAINER-01 — production configuration | Static inspection found root `.env.example` for development and `.env.production.example` for production file-backed secrets, HTTPS origin, resource limits, and Compose variables. `docker-compose.production.yml` defines internal networking, a separate migration service, independent API and worker services, worker readiness gating, API readiness, and loopback-bound web port defaults. Production env parsing requires HTTPS `APP_ORIGIN`, external worker mode, and file-backed secret support. No production Compose startup, image build/inspection, TLS request, or Nginx runtime test was run. | **OPEN — CONFIGURATION REVIEW ONLY.** Actual Linux image, Nginx, TLS, container identity, network, and runtime checks remain required. |
| OPS-01 — worker / operations | Production Compose statically starts the independent worker before API readiness; worker health is checked on its private health endpoint and the API requires it in external mode. This is configuration evidence only. No worker process, lease, heartbeat, duplicate-worker exclusion, or recovery test ran in a production-like stack. | **OPEN — NOT RUNTIME VERIFIED.** |
| DR-01 — backup / restore | `scripts/db-protection.py` implements guarded `pg_dump` custom archives, age encryption/decryption, OpenSSL manifest-signature verification, `pg_restore`, and attachment consistency checks. The existing drill report remains **NOT RUN**; no backup, encryption/signature round trip, disposable restore, reconciliation, or RTO/RPO measurement was performed. | **OPEN — TOOLING EXISTS, DRILL NOT EXECUTED.** Require an authorized synthetic source, recovery keys/tools, a separately owned target database, and a recorded successful restore/reconciliation. |

The failed QA run's sanitized result and cleanup evidence are in ignored `.qa-runs/3cd6d4afa72d/` artifacts. The host had approximately 0.80 GiB free RAM; because fixture seeding already exceeded its transaction timeout, no second database run was attempted. No production deployment, public exposure, image publication, dependency change, or external service delivery occurred. External production credentials and infrastructure remain separately required; no credentials were added or inspected.

## Targeted hardening follow-up — 2026-12-15

| Area | New changes / verification | Decision |
|---|---|---|
| `publish()` release-write batching | The existing seed and API call sites specify `{ maxWait: 20_000, timeout: 60_000 }`. Reduced transaction round trips in `apps/api/src/modules/immersion/service.ts`: removed inventory allocations now deactivate in one `updateMany`; allocation and eligibility writes remain bounded SQL batches, increased from 1,000 to 5,000 rows per query (below PostgreSQL's bind parameter limit). This does not change the transaction boundary or claim a runtime performance result. | **TX-01 OPEN.** API build passed; no database-backed rerun was safe at the measured host headroom. |
| Student overview strings | `formatOverviewDateTime` now uses one combined medium-date/short-time formatter to avoid repeating the date. Cancellation update bodies containing known raw test tokens (including tokens embedded in a sentence) use the clean cancellation fallback. | Focused tests pass: `node_modules/.bin/vitest run tests/student-overview-utils.test.ts`, 3/3. |
| Dependency audit | `npm audit fix --dry-run --json` exited 1, audited 640 packages, and proposed **zero** changes (`changed: 0`). All listed security fixes require a major upgrade (Prisma 7, Zod 4, or ExcelJS replacement); no non-breaking fix was available to apply. Prisma 7 and Zod 4 remain on the explicit compatibility hold requested for this pass. | **DEP-01 OPEN.** No risk acceptance or dependency changes. |
| Database-backed QA suite | Not rerun. Free physical memory was approximately 0.43 GiB at initial assessment (later 1.61 GiB after the API build), below the project's documented 4 GiB free-RAM target. Docker showed only pre-existing `campussync-db-1`; it was not stopped. The earlier run failed during synthetic immersion seeding before any suite assertions, so TX-01 pass idempotency/concurrency and AUTHZ-01 cross-institute checks remain unverified. | **TX-01 and AUTHZ-01 OPEN.** Retry on an adequately resourced, authorized disposable Linux runner after verifying the updated source snapshot. |
| Backup/restore drill | `Get-Command psql,pg_dump,pg_restore,age,openssl` found none of the required executables on the host PATH. The guarded backup helper additionally requires authorized synthetic DB credentials, a protected PGPASSFILE, reviewed age recipient/identity, signing keys, isolated backup storage, and an independent restore target. No existing database or backup keys were used. | **DR-01 OPEN — DRILL NOT RUN.** Requires a prepared isolated environment and authorized test-only key material. |
| Code checks | `npm run build -w @campussync/api` exited 0; `npm run typecheck -w @campussync/web` exited 0; focused overview utility tests passed 3/3; `git diff --check` passed (with existing LF/CRLF notices). Full QA integration and backup/restore checks were not executed. | Build/typecheck evidence only; no blocker closure. |

No development servers or pre-existing containers were terminated, no database was migrated or modified, and no backup artifact was created. No production deployment, public exposure, or external notifications occurred.

## Production build and deployment readiness check — 2026-12-15

The assertion that the latest immersion QA and DR-01 drill completed is not supported by the current repository evidence. The newest run artifacts were inspected directly:

| Check / blocker | Actual result | Current decision |
|---|---|---|
| API build | `npm run build -w @campussync/api` exited 0 against the current generated Prisma client. | API TypeScript build verified; not a full root/web build. |
| Web/root build | Root `npm run build` was not run: host free RAM was about 0.61 GiB and the full Vite production build could exceed available memory. The Prisma schema fingerprint matched the generated-client marker, so generation would currently skip; the API process was left running. No Vite listener was present on ports 5173/5174, so browser routes `/admin/students`, `/staff`, and `/student` were not checked in this pass. | **NOT VERIFIED.** Do not treat API health as page/browser evidence. |
| Local API | Existing API on `127.0.0.1:3001` returned HTTP 200 for `/api/health/live` and `/api/health/ready`. | Local API health verified only. It does not establish external-worker or production readiness. |
| Production Compose configuration | `docker compose --env-file .env.production.example -f docker-compose.production.yml config --quiet` exited 0. Static source review confirms exact-origin CORS checks, production secure/HttpOnly/SameSite=Strict refresh-cookie settings, 32-character minimum access-token secret validation, login rate limiting, and worker readiness dependency. No production image or service was started. | **CONTAINER-01 OPEN.** Configuration parsing/source review only; image, Nginx/TLS/network, container and runtime evidence remain outstanding. |
| Worker / realtime | No dedicated external worker was started because the only available DB is the pre-existing development database; starting the worker could consume scheduled jobs/outbox records. No lease, heartbeat, duplicate-worker, or realtime runtime smoke was run. | **OPS-01 and RTA-01 OPEN.** |
| Immersion QA / TX-01 | Newest run `1d23b465eeae` used run-owned disposable DB/role/project, completed migrations and fixtures, then ran `tests/immersion.integration.test.ts`: **12 passed, 1 failed**. Failure: “keeps each roommate reservation independent and rejects collective booking APIs”; confirmation expected HTTP 200 and got 500. Cleanup was verified for that run’s container, network, and volume. Earlier run `3cd6d4afa72d` failed in fixture seeding before assertions. | **TX-01 OPEN.** Suite did execute, but failed and does not provide a passing hardening gate. |
| Cross-institute authorization / AUTHZ-01 | Newest assistant run `5ed6b5aa1971` failed during `qa-seed-run-fixtures`: Prisma rejected unknown argument `programmeId` in `apps/api/prisma/qa-run-fixtures.ts:48`; cross-institute fixture was disabled in the immersion run (`assistantCrossInstitute.enabled=false`). Cleanup was verified. | **AUTHZ-01 OPEN — NOT VERIFIED.** No cross-institute assertions ran. |
| DR-01 | `docs/drills/backup-restore-drill-01.md` remains unchanged and says **NOT RUN**. No successful encrypted dump, restore, reconciliation, or RTO/RPO measurement artifact is present. Required `pg_dump`, `pg_restore`, `age`, and `openssl` tools were unavailable in the previously checked host PATH. | **DR-01 OPEN.** Do not represent the drill as complete. |
| DEP-01 | Most recent non-breaking `npm audit fix --dry-run --json` proposed zero package changes. The prior fresh audit remains 5 high and 5 moderate; fixes require major or dependency replacement work. | **DEP-01 OPEN.** No audit finding accepted or closed. |
| Production bootstrap | `.env.production.example` is present and Compose references separate bootstrap/app/migrator roles and file-backed secrets. No production-safe initial institute/admin bootstrap command exists; demo seed is synthetic-only. | **GO-LIVE BLOCKED** until an approved and audited admin/institute provisioning procedure exists. |

### Current blocker disposition

| ID | Status after this check |
|---|---|
| SIM-01 | RESOLVED AND VERIFIED — carry-forward only; no new evidence in this check. |
| AUTHZ-01 | OPEN — cross-institute assertions did not run. |
| DEP-01 | OPEN — advisories remain unresolved. |
| CONTAINER-01 | OPEN — API source build and Compose parse pass; image/runtime verification absent. |
| DR-01 | OPEN — drill report remains NOT RUN. |
| TX-01 | OPEN — 12/13 immersion tests passed; one failed. |
| OPS-01 / OPS-02 | OPEN — dedicated worker and complete operation/recovery matrix not verified. |
| RTA-01 | OPEN — no external worker/outbox/realtime runtime gate in this pass. |
| OFF-01 | OPEN — revocation/replacement/account-switch requirements remain. |
| A11Y-01 | OPEN — broad route/state verification remains. |
| PUSH-01 | BLOCKED / NOT CONFIGURED — external push provider/lifecycle not verified. |
| PERF-01 / LOAD-01 | OPEN — no representative performance, spike, soak, or recovery run. |
| ASSET-01 | PARTIAL — rights and production asset verification remain. |
| Hosted CI / branch protection | PARTIAL — current workflow hosted verification/settings evidence remain absent. |

`docs/DEPLOYMENT.md` records a gated production procedure and explicitly states that the initial production admin/institute bootstrap and DR-01 are not currently verified. No blocker is closed by this readiness check. No worker, web server, production Compose service, or additional database was started, and no database was changed.
