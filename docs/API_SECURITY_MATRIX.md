# API security test matrix

Testing was limited to source inspection and non-mutating build/unit checks. No controlled account credentials or disposable PostgreSQL environment were supplied, and the configured DB is an existing non-QA database. Therefore dynamic authorization tests below are **NOT EXECUTED**, not passed.

| ID | Module / threat | Required permission | Test account / environment | Expected | Actual result | Pass/fail | Evidence / severity |
|---|---|---|---|---|---|---|---|
| AUTH-01 | Invalid login must not enumerate users | Anonymous | Not run; no DB | Generic 401 | Not executed; source returns generic credential error | Not run | `modules/auth.ts`; medium |
| AUTH-02 | Valid student login/session | Student | Not run; no DB | Session created | Not executed | Not run | Requires isolated DB; high verification gap |
| AUTH-03 | Refresh token replay | Any authenticated | Not run; no DB | Only one rotation succeeds | Source uses conditional updateMany; concurrency not executed | Not run | `modules/auth.ts`; high verification gap |
| AUTH-04 | Production demo-user rejection | Demo identity | Not run in prod config | Login/refresh rejected | Source rejects `isDemo` when secure mode; no production API run | Not run | `modules/auth.ts`; high verification gap |
| AUTH-05 | CSRF/origin protection | Anonymous/authenticated | Not run | Invalid origin/marker rejected | Source applies origin + custom header middleware | Not run | `modules/auth.ts`; medium verification gap |
| AUTH-06 | Password recovery abuse/enumeration | Anonymous | N/A | Approved secure recovery or absent affordance | No recovery implementation found | Fail (feature absence) | Release/UI correctness gap; medium |
| AUTHZ-01 | Student calls admin route | Student | Not run | 403 | Role middleware found | Not run | Dynamic API test required; high verification gap |
| AUTHZ-02 | Staff accesses admin-only writes | Staff | Not run | 403 | Route-level ADMIN middleware observed on sampled inventory routes | Not run | Full route audit/probe required; high verification gap |
| BOLA-01 | Change student ID in reservation read/write | Student A/B | Not run | Only owner may access | Ownership predicates present in sampled booking service | Not run | Tests required; high verification gap |
| BOLA-02 | Change reservation ID for cancellation | Student A/B | Not run | Other owner denied | Service queries booking by event + student ID | Not run | `booking.ts`; high verification gap |
| BOLA-03 | Change phase/immersion ID | Student | Not run | Eligibility and resource scope enforced | Source includes eligible student/phase predicates in sampled flows | Not run | Full route probes required; high verification gap |
| BOLA-04 | Change hostel/room/bed ID | Staff/admin | Not run | Assignment/scope enforced | Selected code uses `staffHostel`, authorized counters and resource lookup | Not run | Full endpoints not dynamically tested; high |
| BOLA-05 | Access another user's notification ID | Student A/B | Not run | 404/denied | Query combines signed-in user and authorized event predicate | Not run | `router.ts`; source-only review; medium |
| BOLA-06 | Access support ticket / confidential complaint | Student/staff | Not run | Owner and assigned roles only | Not comprehensively tested | Not run | High privacy verification gap |
| ELIG-01 | Student changes phase/eligibility | Student | Not run | Backend rejects unauthorized phase | Eligibility services inspected; no mutation test | Not run | High verification gap |
| BOOK-01 | Duplicate student reservation | Student | Not run | Conflict | Application checks and exclusion constraints exist | Not run | PostgreSQL integration required; high |
| BOOK-02 | Concurrent final-bed claims | Two students | Not run | At most one succeeds | No actual concurrent transaction test in this audit | Not run | Release blocker until isolated DB test |
| BOOK-03 | Protected reserve / maintenance bypass | Student | Not run | Reject | Availability services inspect canonical operational view in sampled code | Not run | Endpoint matrix test required; high |
| INV-01 | Guess/replay another student's room invitation | Student A/B | Not run | Reject unauthorized/expired invite | Token hash, intended/accepted identity and eligibility checks observed | Not run | `roommates.ts`; high verification gap |
| PASS-01 | Altered/expired/revoked QR | Staff | Not run | Reject | Random token hash, active status, expiry and reservation state checked | Not run | `arrival.ts`; no runtime checks |
| PASS-02 | Cross-phase/hostel admission | Staff | Not run | Reject | Assigned counter phase/hostel checks observed | Not run | Source only; high verification gap |
| OPS-01 | Duplicate physical check-in/out | Staff | Not run | Idempotent or conflict, no duplicate occupancy | Not executed | Not run | Requires PostgreSQL/staff assignment; high |
| FILE-01 | Malformed/oversized XLSX/CSV | Admin | Not run | Bounded rejection | Size/type/parser protections present; adversarial corpus not run | Not run | Medium verification gap |
| NOTIF-01 | Read another user's notification | Student | Not run | Deny | Recipient predicate is used by read/update operations | Not run | Source only; medium |
| DEV-01 | Demo clock route in production bundle | Public/admin | Local production build | No route/control code | After fix, `demo-clock` absent from JS bundle | Pass | Build string scan; informational resolved |
| PWA-01 | Authenticated API cached by service worker | Any | Static inspection | Never cached | Worker bypasses `/api/` | Pass (source inspection only) | `public/sw.js`; no browser offline interception |

For all “Not run” rows, no attempt was made against the existing non-QA database. No direct API penetration scan was performed.
