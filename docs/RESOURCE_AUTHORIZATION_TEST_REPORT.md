# Resource Authorization Test Report — Milestone 12C.2

## Environment and evidence

- QA lifecycle: `npm run qa:run:integration -- --students 8`
- Run ID: `480bfcaed0a3`; disposable DB `campussync_test_480bfcaed0a3`; role matched its run-owned database; PostgreSQL 16.16; 29 migrations.
- Preflight and pre-migration identity checks passed. Run-owned container/volume cleanup was verified. Persistent `campussync_qa` was not the test target.
- Test results: auth 9/9, inventory 9/9, immersion 13/13, real-time outbox 1/1; command exit 0.

## Executed authorization evidence

| Scenario | Authorized baseline | Unauthorized attempt | Observed result / side effect |
|---|---|---|---|
| Private student booking list | Student B retrieves own list (200) | Student B requests list while Student A has a confirmed booking | A's booking ID absent |
| Digital pass metadata | Student A retrieves own pass (200, ACTIVE; no token hash) | Student B requests A's pass | 200 `null`; no private pass fields |
| Pass issuance | Owner pass endpoint exercised by existing route tests | Student B requests issuance for A's booking | 404; no pass issued for B |
| Reservation cancellation | Owner cancellation exercised by existing booking tests | Student B cancels A's booking ID | 404; database status reread as `CONFIRMED` |
| Inventory detail scope | Assigned staff lists assigned Hostel A | Staff substitutes another hostel/room ID | 404; filtered out-of-scope list has total 0 |
| Inventory mutation role | Admin inventory operations pass | Student reads inventory; staff attempts admin creation | 403; no unauthorized creation |
| Immersion role and event scope | Admin/student/staff scoped operations pass | Wrong role accesses admin subrouter; other staff requests unassigned event | 403 / 404 respectively |

The test assertions are in `tests/immersion.integration.test.ts`, `tests/inventory.integration.test.ts` and `tests/auth.integration.test.ts`. Rejected booking mutations were followed by an authoritative PostgreSQL status check. No confirmed authorization defect was established by these bounded scenarios.

## Not tested / remaining AUTHZ-01 evidence

No second synthetic institute is provisioned in this fixture profile. Cross-institute search, dashboard aggregates, exports, reports, notifications and booking operations therefore remain untested. Restricted-admin permission boundaries, private attachment/report download substitution, actual Socket.IO subscription attacks, revoked staff assignment behavior, and direct-ID probes across every resource type also remain untested. This report does not establish comprehensive authorization or close AUTHZ-01.
