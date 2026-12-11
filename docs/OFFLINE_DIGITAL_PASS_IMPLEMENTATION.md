# Offline Digital Pass Implementation

## Implemented in this audit

- Added a dedicated IndexedDB database `campussync-offline-passes-v1`; no pass data is placed in Cache Storage or localStorage.
- Pass copy creation requires an explicit **Save for offline use** action after the server returned an active pass and QR image.
- Stored fields are limited to user/institute/booking/pass identity, version/status, QR image, reference, hostel/room/bed/phase, stay timestamps, saved timestamp, and expiry. It excludes name, roll number, programme, password, and session token.
- Owner-scoped retrieval prevents another authenticated account from retrieving the copy through the application API. Account logout/change cleanup deletes that owner’s copy best-effort. Expired copies are removed when read or enumerated.
- On online reconciliation from the My Stay route, saved records are compared against authoritative booking and pass metadata; missing, cancelled, revoked, superseded, or mismatched records are removed. Network/auth failures preserve the record but do not claim validity.
- UI labels offline copies as validity-unverified and states that they cannot authorize admission. The server still verifies every gate credential online.

## Milestone 12C.5 changes

Expired records are retained for an explanatory expired state and the QR is hidden; authoritative online reconciliation prunes them. A static offline-shell view is available at `/student/stay/pass` after network loss, selected by a tab-scoped user/institute hint. This identifier selector is not authentication; logout/account-switch paths clear it and request owner-record cleanup. Service-worker cache version is now v2 so activation removes the earlier shell cache.

## Evidence and limits

Prior browser-backed IndexedDB exercises passed eight checks covering store/read/list, cross-user scoping, persistence across refresh, owner cleanup, and expiry cleanup. Those used synthetic QR data. The authenticated offline refresh scenario and revocation/replacement status are tracked in `OFFLINE_PASS_LIFECYCLE_TEST_REPORT.md`; no revocation or replacement result is inferred without a recorded runtime run. The encoded QR image contains a bearer credential and is readable by scripts or a person controlling the same browser profile/device. IndexedDB is origin storage, not encryption or device security. Printed PDFs and screenshots cannot be remotely erased.
