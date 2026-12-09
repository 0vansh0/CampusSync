# Offline Data and Pass Security

## Deliberately restricted offline behavior

The service worker caches only public hashed build assets, the CampusSync mark, the manifest, and its offline explanation page. It bypasses all `/api/` requests and all non-GET requests. It does not cache passes, login/session responses, student records, exports, or staff/admin data.

There is no local saved-pass feature in this checkpoint. Pass credentials are security-sensitive bearer material: a stale local copy could represent a cancelled, revoked, superseded, or reallocated booking. Staff still need authoritative online verification. A user-scoped encrypted-storage/key lifecycle and revocation synchronization model must be designed and tested before adding offline pass storage.

No offline admission, check-in, checkout, or key-custody operation is supported. Browser storage is not treated as an authorization source.

## Cleanup

No private offline records are created, so no service-worker logout cleanup is required for this implementation. When offline passes are designed, required controls include explicit consent, per-account partitioning, purge on logout/account change, expiry/revocation cleanup after synchronization, minimal payload, and an explicit offline-verification warning.
