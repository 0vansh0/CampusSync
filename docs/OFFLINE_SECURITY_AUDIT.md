# Offline Security Audit — Milestone 12A

## Observed implementation

The service worker caches a limited application shell/static resources and bypasses `/api/`. A recent 11I.9 change adds an IndexedDB offline-pass helper scoped by owner, institute and booking; explicit save/remove controls and online reconciliation are present in source. Browser helper assertions covered owner scope, cross-account denial, cleanup and expiry. The service worker push handler has unit tests but no subscription backend/provider.

## Unverified behavior and limitations

No full authenticated browser scenario saved an actually issued pass, disconnected, refreshed, observed the offline screen, revoked/replaced the pass, reconnected, switched users and inspected IndexedDB/Cache Storage. Browser origin storage is readable to code executing in that origin and may remain on shared devices until cleanup; downloaded PDFs/screenshots cannot be remotely erased. No offline pass authorizes admission, checkout or key custody. Push provider configuration and end-to-end delivery are absent/unavailable.

## Status

Offline shell/cache handling: partially verified. Offline Digital Pass lifecycle: **PARTIALLY IMPLEMENTED, NOT VERIFIED end-to-end**. Web push delivery: **NOT IMPLEMENTED**. Cross-account runtime storage isolation is an open P1 security evidence item until the authenticated browser lifecycle is completed. Do not describe offline physical operations as available.
