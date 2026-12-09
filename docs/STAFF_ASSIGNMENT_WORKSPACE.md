# Staff Assignment Workspace

The staff command home reads the authenticated account's own staff profile, department, primary hostel and active counter assignments from `/staff/dashboard` and `/staff/check-in/counters`. Counter actions are rendered from server-returned permissions; the API remains authoritative when an action is submitted.

The home links gate/reception staff to scan/lookup and checkout, hostel-assigned staff to hostel operations, and department-assigned staff to maintenance. No assignment or permission is inferred from a client-selected role. A staff profile with no operational assignment receives an explicit empty state.

**Verification:** web/API typechecks and production builds are run for this change. Account-specific assignment rendering and role/hostel authorization require an authenticated isolated database and remain **BLOCKED** in the current environment.
