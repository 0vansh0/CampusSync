# Physical Admission Testing

The existing flow requires counter assignment, server-side pass/reservation verification or authorized manual lookup, an explicit staff identity confirmation, readiness submission, and a committed server response before showing admission success. Operation identifiers are recorded locally before consequential mutations where IndexedDB is available; the application does not automatically replay them.

The API also enforces counter assignment and server-side booking/readiness restrictions. This report does not claim those guards were exercised against PostgreSQL during this run.

**Result:** unit coverage includes arrival validation; authenticated, concurrent physical admission and lost-response recovery were not run because the integration suite refused the configured non-`_qa`/`_test` database. Marked **BLOCKED** pending isolated PostgreSQL and browser scenarios.
