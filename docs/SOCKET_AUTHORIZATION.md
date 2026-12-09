# Socket authorization

- Handshake requires an access token signed with the API's existing HS256 secret, issuer and audience.
- The `sid` and `sub` claims must match a non-expired `RefreshSession` row. Production demo accounts are rejected consistently with REST authentication.
- Access-token expiry disconnects the socket; a deleted/expired session is rechecked every 30 seconds. The client then uses the existing serialized refresh path before reconnecting.
- Every connection joins a server-generated user room. Admin rooms are derived from the institute records the current admin API exposes. Students join only eligible, active phase rooms for their own authoritative accommodation category. Staff join only their assigned hostel and counter hostels.
- Clients cannot request arbitrary room names, phase IDs, institute IDs, roles, or category scopes.
- Outbox events fan out only to the relevant institute, owning user, eligible phase/category and assigned hostel rooms. Payloads are minimal invalidation notices.
- REST authorization remains authoritative for all refreshed data and booking mutations.

The current API authorization model grants `ADMIN` access across all institutes; socket institute scopes mirror that existing backend behavior. More granular institute-admin role assignments should be reflected here if the REST authorization model is narrowed.
