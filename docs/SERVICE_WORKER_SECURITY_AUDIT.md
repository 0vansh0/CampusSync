# Service Worker Security Audit — Milestone 12C.5

## Source review

`apps/web/public/sw.js` uses the `campussync-shell-v2` cache. Activation removes older caches with the CampusSync shell prefix. The install list contains the offline document, brand mark and manifest. Navigation uses network-first and falls back to the offline document. Same-origin static hashed assets, the mark and manifest are cached; non-GET requests, cross-origin requests and all `/api/` paths are bypassed.

The offline document is a minimal, read-only view. It checks an owner selector in `sessionStorage`, reads only records for the selected user and institute from the offline-pass IndexedDB store, and never treats local QR data as admission authorization. The selector is not an authentication credential. Logout and account-switch code clears it and requests deletion of that user's stored passes.

## Verification

- Existing service-worker push tests exercise payload bounding and safe same-origin route navigation; they are unit tests, not delivery evidence.
- QA run `733b0474291c` passed the authenticated student profile smoke; no authenticated Cache Storage inspection was part of that test.
- QA run `4a9071eea8ab` passed three authenticated portal axe scans; it did not inspect Cache Storage.
- No private API response caching was found in the service worker fetch handler.
- Service-worker upgrade/deletion behavior and legacy cache contents were source-inspected, not exercised across old/new browser worker versions in this milestone.

## Limitations

Origin storage is not a secure enclave. Device/profile access or same-origin script execution can read the offline pass. Disconnected clients cannot learn remote revocation. The local clock is only a display hint. Do not use the offline copy for physical admission.
