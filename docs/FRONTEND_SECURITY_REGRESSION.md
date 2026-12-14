# Frontend Security Regression — 11I.7

## Checks performed

- Inspected frontend route guards in `apps/web/src/routes/app.tsx`: route groups require `STUDENT`, `ADMIN`, or `STAFF`; initialization and unavailable-session states are distinct; wrong-role paths go to `/unauthorized`. This is source review, not API authorization proof.
- Public Playwright test inspected Cache Storage and asserted that no cached URL path starts `/api/`; passed.
- Production JS asset scan returned no matches for the known demo password placeholder, `CampusDemo:2026`, `student0001@campussync.example`, or `admin01@campussync.example` literals. The scan was limited to these indicators and current JS output.
- Reviewed `docs/archive/MILESTONE_11I_6_AUDIT.md`: API cache bypass, account-scoped preference changes, cross-tab logout signals, and user-scoped IndexedDB queue were previously source-audited/unit-tested; authenticated runtime isolation remained unverified.
- `.env` is ignored via `.gitignore`; it was not read into output and no secret values are recorded here.

## Not tested

No authenticated BOLA/role/institute checks, attachment access, URL token leakage, socket room authorization, account switch with populated IndexedDB, cross-tab session revocation, backend headers/cookie behavior, production source-map exposure, or pass lifecycle test was run. A local DB named `campussync` was not used for these tests because it is not verified as an isolated synthetic QA database.

## Assessment

No frontend security regression was confirmed in the narrow checks run. Security readiness remains **BLOCKED / NOT VERIFIED** for protected resources until API and database tests run in isolated infrastructure.
