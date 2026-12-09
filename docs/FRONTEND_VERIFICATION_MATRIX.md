# Frontend Verification Matrix — 11I.7

Status is evidence-based. **PASS** means the stated test actually ran; **BLOCKED** means it did not run because the required safe environment was unavailable. Source presence alone is not a pass.

| Feature / route | Expected outcome | Actual observed result | Automated | Manual | Remaining severity |
|---|---|---|---|---|---|
| Public landing `/` | Loads, accessible and responsive | HTTP render and axe scan pass; no axe violations | PASS | Partial | — |
| Login `/login` | Loads, keyboard and language controls work | Rendered at 320–1920; no overflow after fix; keyboard focus, guest language persistence, reduced motion pass; no page errors | PASS | Chromium only | — |
| Student identity/profile/eligibility | Current backend profile and state | API reachable; no authorized synthetic student session exercised | BLOCKED | BLOCKED | P1 gate |
| Hostel eligibility / Asima restrictions | Category rules enforced in UI and API | No API/database test | BLOCKED | BLOCKED | P1 gate |
| Discovery, room/bed state, hold recovery | Correct authoritative availability and original hold expiry | No synthetic authenticated account | BLOCKED | BLOCKED | P1 gate |
| Booking, retries, concurrency | One valid allocation; safe recovery | No PostgreSQL integration run | BLOCKED | BLOCKED | P1 gate |
| Admin updates and real-time sync | Committed reservation appears without reload | No API/Socket.IO runtime | BLOCKED | BLOCKED | P1 gate |
| Roommate / waitlist / change / swap | Compatible individual workflows | No authenticated test data | BLOCKED | BLOCKED | P1 gate |
| Digital Pass / offline | Current pass, privacy isolation, revocation | Public SW cache check only; offline vault was previously reported absent | PARTIAL / BLOCKED | BLOCKED | P1/P2 |
| Arrival, QR, check-in, key, checkout | Backend-confirmed physical operations | No staff account/device/API | BLOCKED | BLOCKED | P1 gate |
| Housekeeping / inspection / maintenance | Correct assigned task, privacy and readiness | No operational test database | BLOCKED | BLOCKED | P1 gate |
| Admin dashboard, tables, reports, search | Server-authoritative and paginated | No authenticated runtime/DB comparison | BLOCKED | BLOCKED | P1 gate |
| Communication/provider health | Sandbox delivery and real status | No worker/provider sandbox | BLOCKED | BLOCKED | P2 |
| Cache privacy | Private API records excluded from SW caches | Playwright Cache Storage assertion passes on public preview | PASS (limited) | — | — |
| Account isolation/logout/offline queue | No cross-account data; pending actions recover | Unit tests pass; authenticated IndexedDB migration/switch tests absent | PARTIAL | BLOCKED | P1 gate |
| Accessibility | WCAG 2.2 AA workflows | axe passes only `/` and `/login`; 320px login keyboard focus passes | PARTIAL | Screen reader unavailable/not run | P2 gate |
| Production web assets | Build succeeds, heavy routes split | Web production build passes with measured chunks | PASS | — | — |
| Production API artifacts | TypeScript/API compilation succeeds | API build and typecheck pass; no deployed API runtime test | PASS (build only) | — | — |

## Test totals in this checkpoint

- `npm test`: 66 passed across 15 files; 0 failures.
- Public Playwright: 7 passed; 0 failures.
- Axe scans: 2 pages; 0 reported violations on the two tested pages.
- Authenticated integration/browser/DB scenario cases: 0 run; blocked, not passed.
- Browser console: no uncaught page errors on seven login viewports; unauthenticated refresh returned 401, public schedule was reachable. No protected API behavior was covered.
