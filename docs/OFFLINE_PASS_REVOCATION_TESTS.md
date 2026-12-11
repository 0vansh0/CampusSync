# Offline Pass Revocation Tests

The My Stay screen revalidates saved pass identities against server booking/pass metadata when online and removes copies that are missing, non-active, or have a different pass ID/version. Expiration shown offline uses the device clock and is explicitly non-authoritative; online owner reconciliation removes expired copies. Logout and account switching clear that account’s stored copies best-effort and clear the tab owner selector.

**Verified:** browser IndexedDB owner isolation and expiry cleanup (four assertions); server integration confirms pass metadata exposes institute scope, active status, and no token hash.

**Not verified:** end-to-end revocation after cancellation, room change, or room swap; offline → reconnect transition with a real saved pass; service worker upgrade with saved passes; multi-tab synchronization. A download, screenshot, or copied QR image cannot be revoked remotely. Offline display never constitutes admission authorization.
