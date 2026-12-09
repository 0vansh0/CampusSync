# Frontend Defect Register — 11I.7

| ID | Severity | Reproduction | Expected | Actual before correction | Root cause | Fix | Regression evidence | State |
|---|---|---|---|---|---|---|---|---|
| 11I7-01 | P2 | Open `/login` at 320 CSS px; inspect document width | No horizontal page overflow | `innerWidth=320`, `scrollWidth=336`; language selector extended to x=336 | Header used a non-wrapping flex row for brand and compact bilingual selector | Added `flex-wrap` to the existing header; no structural redesign | New Playwright test passes; production-preview widths 320, 390, 768, 1024, 1280, 1440, 1920 all match document and viewport widths | Resolved |
| 11I7-02 | P1 release blocker | Exercise authenticated workflows / API / DB | Verify booking and operational state against isolated data | Not run; configured DB name is `campussync`, not isolated `_qa`/`_test`; API listener absent | No verified isolated test environment | No unsafe DB writes; requires isolated QA DB and seeded synthetic accounts | Not available | Open / BLOCKED |
| 11I7-03 | P1 release blocker | Student reservation while admin/staff views remain open | Live update after commit | No independent authenticated contexts or running API | Runtime services/accounts unavailable | Requires isolated DB/API and browser contexts | Not available | Open / BLOCKED |
| 11I7-04 | P2 verification gap | Keyboard/screen-reader private portal workflows | Accessible workflows and announcements | Only public/login axe and login keyboard test ran | No authenticated browser session or screen-reader test evidence | Requires authenticated fixture and AT test run | 7 public tests pass, but private routes untested | Open / BLOCKED |

No P0 was demonstrated by this limited test set. The P1 items are verification/release blockers, not claims of a confirmed code vulnerability.
