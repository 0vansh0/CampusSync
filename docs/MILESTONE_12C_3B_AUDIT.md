# Milestone 12C.3B Audit — Real-Time Recovery & RTA-01

Date: 2026-12-10  
Source revision at start: `af83e56ec5579fbf250515ddb2d268f0f2c5d119`  
Working tree: already dirty before this milestone; numerous unrelated changes from prior work were present. Task-specific source changes: `apps/web/src/services/realtime.tsx`, `tests/a11y/realtime-booking.spec.ts`. Documentation changes are listed below. No deployment was performed.

## Assessment

**B. PARTIAL — CORE SYNCHRONIZATION WORKS BUT REQUIRED RECOVERY OR MEASUREMENT EVIDENCE REMAINS INCOMPLETE.** RTA-01 stays open. The successful baseline and one controlled browser reconnect/replay scenario are now demonstrated; the requested recovery matrix and 30 independent latency samples were not completed.

## Isolation and run record

Only `npm run qa:run` disposable run databases were used. External delivery was disabled. The persistent `campussync_qa` and main `campussync` were not targeted. Each run record includes a distinct DB, role, Compose project, artifact directory, census, and cleanup result.

| Run | Purpose | Result | Baseline → post-test | Cleanup |
|---|---|---|---|---|
| `6850a4dfd1ca` | Required pre-change baseline repeat | PASS, browser 1/1 | 15 users / 8 students / 3 hostels / 600 rooms / 1,500 beds / 0 bookings / 0 outbox → 1 booking / 2 outbox | Verified run-owned removal |
| `fb1ed5fbae0f` | First browser offline recovery attempt | FAIL; failure retained | Same baseline → 1 booking / 2 outbox | Verified run-owned removal |
| `470d3a1c60cd` | Recheck after first client change; exposed badge assumption in test | FAIL; student inventory view has no Live badge | Same baseline → 1 booking / 2 outbox | Verified run-owned removal |
| `4a9e86896402` | Corrected reconnection assertion, duplicate and older event replay | PASS, browser 1/1 | 15 users / 8 students / 3 hostels / 600 rooms / 1,500 beds / 0 bookings / 0 outbox → 1 booking / 2 outbox / 1 pass | Verified run-owned removal |
| `6d1d6156f060` | Realtime outbox integration suite | PASS, 1 file / 1 test | 0 bookings / 0 outbox → 1 booking / 2 outbox | Verified run-owned removal |

The failures are retained under `.qa-runs/` locally with error context, censuses, and cleanup logs. They are not public sanitized artifacts and should remain outside publication packages.

## Findings and correction

The existing flow is: browser confirmation → authenticated API → `confirmPhaseBooking` in the PostgreSQL inventory transaction → `enqueueBookingEvent` in that same transaction → API-process outbox polling loop → authenticated/scoped Socket.IO `domain:event` → client ID deduplication → targeted TanStack Query invalidation → authoritative API refetch. The outbox dispatcher is a 350 ms polling loop inside the API process (`apps/api/src/server.ts`), not a separate worker. No worker process interruption could safely be claimed or isolated in this deployment.

Run `fb1ed5fbae0f` showed a genuine reconnect defect. Any Socket.IO `connect_error` called `restoreSession()`. A transient transport outage therefore attempted HTTP refresh while offline; refresh failure cleared the still-valid in-memory authenticated session and the portal displayed its service-unavailable state. The client now performs session restoration only for the server's explicit `Authentication required` rejection. Other transport failures preserve session state and rely on Socket.IO reconnection; `subscriptions:ready` triggers active-query reconciliation. The corrected offline/online scenario passed in `4a9e86896402`.

The duplicate/out-of-order exercise requeued existing persisted `hold.created` and `reservation.confirmed` outbox IDs in the run-owned QA database after their first publication. This redelivered the older hold event and the confirmed event; it did not use a production endpoint. The reservation remained a single row, admin metric remained one, and Student B's bed remained unavailable. This tests one duplicate/old-event UI path, not arbitrary event order permutations or worker crash recovery.

## Scenario matrix

| Requirement | Status | Evidence / gap |
|---|---|---|
| Baseline successful booking propagation before edits | IMPLEMENTED AND VERIFIED | `6850a4dfd1ca`; admin list/metric, assigned staff expected arrival, Student B bed and DB/outbox all observed |
| Observer disconnect, commit, reconnect and recover without refresh | IMPLEMENTED AND VERIFIED (n=1) | `4a9e86896402`; browser contexts network-disconnected during commit, then subscriptions and admin/staff views recovered |
| Duplicate event does not duplicate row/count | IMPLEMENTED AND VERIFIED (n=1) | Existing outbox IDs replayed; row count 1 and metric 1 |
| Older hold-created event cannot reopen confirmed bed | IMPLEMENTED AND VERIFIED (n=1) | Older event replayed after confirmation; bed remained disabled |
| Unrelated student receives no private event | IMPLEMENTED AND VERIFIED in tested case | Zero events in `6850a4dfd1ca` and `4a9e86896402`; broader institute/hostel authorization remains AUTHZ-01 |
| Hold release, expiration, cancellation propagation | NOT VERIFIED | No such browser scenario executed |
| API restart recovery | NOT VERIFIED | No disposable API restart scenario executed |
| Dispatcher/outbox interruption and pending-row recovery | BLOCKED / NOT VERIFIED | Dispatcher is in API process; no isolation seam was added; separate worker is not present |
| Room change and atomic swap propagation | NOT VERIFIED | Not executed |
| Admin filter/sort/search/pagination regression | NOT VERIFIED | Not executed |
| Same-session multi-tab refresh-token rotation | NOT VERIFIED | Not executed; earlier two-admin-context setup issue remains distinguished from actual user multi-tab behavior |
| ≥30 independent booking latency samples | NOT VERIFIED | Three comparable successful single-booking observations only |
| Multi-instance Socket.IO | NOT VERIFIED | One API process only; Redis adapter is configurable, not exercised here |

## Latency

The available timing observations are outbox-row-creation to completion of browser assertions: `79e26dedfbca` 324 ms, `6850a4dfd1ca` 1,039 ms, and `4a9e86896402` 1,724 ms. These use the same test's timing proxy but represent only three independent bookings. The nearest-rank descriptive p50/p95/p99 are 1,039/1,724/1,724 ms for n=3; this is not a representative latency distribution and does not satisfy the requested 30 samples or p95 target evidence. Outbox `createdAt` is not an exact commit timestamp and assertion completion is not an exact paint timestamp.

## Quality gates

| Command | Result |
|---|---|
| `npm run qa:run -- --suite realtime-browser --students 8` | PASS in `4a9e86896402`, 1 Playwright test; fresh migration/seed/census/cleanup verified |
| `npm run qa:run -- --suite realtime --students 8` | PASS in `6d1d6156f060`, 1 Vitest file / 1 test; cleanup verified |
| `npm test` | PASS, 17 files / 74 tests |
| `npm run lint` | PASS, no diagnostics |
| `npm run typecheck` | PASS, Prisma generation skipped as current; API and web workspace checks completed |
| `npm run build` | PASS, API and web production builds completed; Vite still reports a 485.67 kB JS chunk above its 500 kB warning threshold after minification (largest secondary listed 334.64 kB). |

## Files changed in this milestone

- `apps/web/src/services/realtime.tsx` — retain authenticated session through transient socket transport errors; refresh only on explicit socket authentication rejection.
- `tests/a11y/realtime-booking.spec.ts` — offline observer recovery and controlled duplicate/older outbox event replay assertions.
- `docs/REALTIME_BROWSER_TEST_REPORT.md`
- `docs/REALTIME_PROPAGATION_LATENCY.md`
- `docs/REALTIME_RECONNECTION_TESTS.md`
- `docs/REALTIME_EVENT_FAILURE_RECOVERY.md`
- `docs/REALTIME_EVENT_REGISTRY.md`
- `docs/RELEASE_BLOCKERS.md`
- `docs/MILESTONE_12C_3B_AUDIT.md`

## Remaining work and blocker decision

RTA-01 cannot close until release/cancel/expiry propagation, API/dispatcher recovery, relevant room-change/swap and filter coverage, same-session multi-tab behavior, broad event authorization checks, and at least 30 representative independent timing samples are completed. This audit does not close AUTHZ-01, DEP-01, TX-01, OPS-01, OPS-02, OFF-01, PUSH-01, A11Y-01, PERF-01, or LOAD-01. No institutional production readiness is claimed.
