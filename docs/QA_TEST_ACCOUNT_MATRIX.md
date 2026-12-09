# QA Test Account Matrix

All identities below are synthetic local-demo accounts created by the existing seeders. Their shared local-only password exists only in ignored `.env.qa` and is never printed in this document. Authentication integration verified student, administrator, and staff login/session restoration and role denial.

| Account group | Seeded | Current verified use | Limitation |
|---|---:|---|---|
| Students | 1,000 | Auth suite signed in as `student0001` and `student0003`; synthetic Phase 2 and Phase 1 profiles are set up by immersion seed | Not a complete gender × phase fixture matrix; female Phase 2 and dedicated incomplete/unverified cases are not durable dedicated accounts |
| Administrators | 2 | `admin01` used in auth, inventory and immersion suites | The seed does not distinguish accommodation and restricted administrator permission sets |
| Staff | 5 | `staff01` used in tests; `staff02` used in immersion scope test | Seeded as hostel coordinators, not dedicated gate/reception/housekeeping/maintenance/supervisor roles |
| Waitlist student | Not a dedicated identity | Waitlist paths exist in integration scenarios and data model | No deterministic standalone account fixture |
| Incomplete / unverified / ineligible students | Test-mutated/demo records | Import and eligibility cases exercised by immersion suite | Existing suites mutate shared demo profiles; test isolation cleanup remains a known issue |

Fixture refresh command: `npm run qa:seed`. It is guarded and idempotent for base users and physical inventory, but repeated seed output showed phase allocation counts changing from 1,330 to 1,421 after integration activity. Treat fixture reset/reconciliation as incomplete until that drift is understood. Never use these local passwords outside this isolated QA environment.
