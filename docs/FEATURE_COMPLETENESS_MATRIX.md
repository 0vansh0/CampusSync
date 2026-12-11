# Feature Completeness Matrix — Milestone 12A

Status describes evidence in this checkout, not feature claims from older reports. “Implemented but not verified” means source paths exist but adequate current runtime evidence is absent.

| Feature | Frontend / route | Backend / persistence | Authorization and current evidence | Status |
|---|---|---|---|---|
| Authentication/session | `/login`, portal guards | `modules/auth.ts`, `User`, `RefreshSession` | Role-aware API auth; auth integration 9/9 | IMPLEMENTED AND VERIFIED (covered auth cases) |
| Student enrollment/import | Admin student/academic routes | immersion student import; `StudentProfile`, `Batch`, `Semester` | ADMIN route; import scenarios partial | PARTIALLY IMPLEMENTED |
| Academic eligibility/phase | student overview/phase | academic/phase engine; eligibility/phase models | Backend calculation; immersion integration 13/13 subset | IMPLEMENTED BUT NOT VERIFIED end-to-end |
| Attendance | student immersion flow | immersion registration models/routes | Authenticated student; no full browser journey | IMPLEMENTED BUT NOT VERIFIED |
| Immersion administration | `/admin/immersions/*` | immersion router/services | ADMIN; integration subset | IMPLEMENTED BUT NOT VERIFIED |
| Hostel/inventory administration | `/admin/hostels/*` | inventory router/core; hostel/room/bed | ADMIN/staff scopes; inventory 9/9 subset | IMPLEMENTED BUT NOT VERIFIED |
| Hostel category eligibility | accommodation discovery | centralized accommodation eligibility | Server checks exist; adversarial complete matrix not run | IMPLEMENTED BUT NOT VERIFIED |
| Individual booking/holds | `/student/accommodation*` | booking/claims/pass/outbox | PostgreSQL integration covers subset; no full browser flow | IMPLEMENTED BUT NOT VERIFIED |
| Roommate invitations/discovery | student roommate views | roommates/social/invitation services | Eligibility checks exist; privacy probes incomplete | PARTIALLY IMPLEMENTED |
| Historical group routes/models | staff group route, legacy API | `groups.ts`, historical group tables | Proposal/hold/confirm APIs return 410; other historical endpoints remain | PARTIALLY IMPLEMENTED; policy requires follow-up audit |
| Waitlist | student requests/admin accommodation requests | waitlist service/models | Some DB tests; offer races not run | IMPLEMENTED BUT NOT VERIFIED |
| Room changes/swaps | student requests/admin requests | accommodation requests services/models | Source transactional paths; full runtime transaction tests absent | IMPLEMENTED BUT NOT VERIFIED |
| Emergency accommodation | admin operations | protected inventory/allocation services | Authorization/path not run end-to-end | IMPLEMENTED BUT NOT VERIFIED |
| Digital Pass | `/student/stay/pass`, staff gate | arrival/pass services | Token metadata test; full issue/revoke/scan journey absent | PARTIALLY IMPLEMENTED |
| Arrival/physical admission | `/staff/check-in`, `/staff/gate` | arrival/admission/counter models | Integration subset; no physical operation test | BLOCKED |
| Checkout/departure | `/staff/check-out` | checkout/occupancy records | Not exercised end-to-end | BLOCKED |
| Key custody | staff workflows | key custody/return records | Not exercised under concurrent operations | BLOCKED |
| Housekeeping/inspection/readiness | `/staff/hostel*` | inventory maintenance/operations models | Source exists; turnover sequence not run | IMPLEMENTED BUT NOT VERIFIED |
| Maintenance/support | student help/staff maintenance | support/ticket/attachment modules | Unit tests only; attachment IDOR/content tests incomplete | PARTIALLY IMPLEMENTED |
| Communications/notifications | notification/admin communications screens | communication/outbox/worker | External providers disabled; delivery is not verified | PARTIALLY IMPLEMENTED |
| Real-time cross-portal | student/admin/staff pages | realtime server/outbox | Rollback test 1/1 only; no measured delivery | BLOCKED |
| Feedback/analytics | student feedback/admin reports | feedback models/summary | No authenticated analytics/a11y evidence | IMPLEMENTED BUT NOT VERIFIED |
| Admin search/bulk/report | admin routes | workspace/inventory/report endpoints | Source and unit coverage; scoped exports unverified | IMPLEMENTED BUT NOT VERIFIED |
| PWA shell/cache isolation | service worker | static shell; offline vault helper | SW API cache test and helper tests; full lifecycle absent | PARTIALLY IMPLEMENTED |
| Offline pass revocation | `/student/stay/pass` | online reconciliation helper | No actual issued-pass revoke/account-switch browser scenario | PARTIALLY IMPLEMENTED |
| Browser push | service worker notification handlers | no configured subscription/provider flow | Unit handler tests; no delivery infrastructure | NOT IMPLEMENTED (delivery) |
| Localization | English/Hindi UI | translation resources | unit tests passed; critical authenticated content checks incomplete | IMPLEMENTED BUT NOT VERIFIED |
| Accessibility | all portals | axe tests | 6/10 browser tests pass; four fail | FAILED (current automated gate) |
| Password recovery | sign-in help affordance | no verified end-to-end recovery flow | no current PostgreSQL/browser recovery evidence | NOT VERIFIED / likely incomplete |
| Institute SSO | none | deferred | explicitly deferred | DEFERRED |

This matrix is intentionally not converted into a completion percentage. See per-feature route and endpoint references in `API_SECURITY_MATRIX.md` and the evidence register in `RELEASE_BLOCKERS.md`.
