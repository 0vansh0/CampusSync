# Staff Operation Recovery Tests — 12C.4

In disposable run `dd0401325244`, a committed synthetic check-in was recovered through `GET /api/immersion/admin/gate/operations/:idempotencyKey` after removing the admitting staff member's counter assignment. The revoked account's staff recovery lookup and a new check-in were both rejected (403). The operation remained committed in PostgreSQL, the administrator response identified the reservation as COMMITTED, and an administrator-attributed `STAFF_OPERATION_SUPERVISOR_RECONCILED` audit row was verified. The run census captured one PhysicalAdmission before owned cleanup.

This verifies committed-operation recovery at the authenticated API/database layer. The supervisor UI route, authorized recovery disclosures across different administrator scopes, and a genuinely uncommitted operation recovery after revocation were not tested. OPS-02 remains OPEN pending that evidence.
