# Offline Digital Pass Lifecycle — Milestone 12C.5

## Scope and environment

Tests use the disposable QA runner only. The runner creates a unique database, role, volume and app ports, captures census before/after each suite, disables external delivery, and removes the run-owned resources. Main `campussync` and persistent `campussync_qa` were not targets.

| Run | Suite | Result | Census / cleanup |
|---|---|---|---|
| `733b0474291c` | `browser-smoke`, 8 synthetic students | PASS, 1/1 | 8 students before/after; zero bookings; run-owned volume cleanup verified |
| `4a9071eea8ab` | `authenticated-a11y`, 8 synthetic students | PASS, 3/3 | census unchanged; run-owned volume cleanup verified |
| `a9e41ca98284` | `realtime-browser`, 8 synthetic students | FAILED at test assertion | Booking/confirmation and 2 outbox events committed; pass endpoint returned HTTP 201 but the test incorrectly expected 200; cleanup verified |
| `e7a17ba813e8` | `realtime-browser`, 8 synthetic students | FAILED | Booking and pass issue steps reached the explicit save stage; the app did not expose an active worker within the test; cleanup verified |
| `08068583f552` | `realtime-browser`, 8 synthetic students | FAILED | Actual booking, pass issue, explicit save and IndexedDB record check passed; an activated worker was found, online refresh restored the saved-pass control, but the page remained uncontrolled after refresh; cleanup verified |

Fixture version was `12c1-v1`; source revision recorded by the runner was `af83e56ec5579fbf250515ddb2d268f0f2c5d119`; working tree was dirty. External delivery was disabled.

## Implementation inspected and changed

- The student Digital Pass card already requires an explicit “Save for offline use” action and has an explicit remove action. The saved record is restricted to pass/booking identity, institute/user ownership, stay identifiers/dates, saved/expiry times and the QR image data URL. It does not store authentication credentials or academic records.
- The UI labels an offline copy as unverified and explicitly says it cannot authorize admission. An expired copy is now retained for an explanatory state, its QR is hidden, and the text says expiration is determined by the device clock. Online owner reconciliation still removes expired or superseded snapshots.
- The service worker cache moved to `campussync-shell-v2`, deleting older CampusSync shell caches on activation. It continues to bypass `/api/` and serves the cached offline document on navigation failure.
- The offline document now conditionally displays the latest saved pass only on `/student/stay/pass`, and only when a matching user+institute owner hint exists in tab-scoped `sessionStorage`. The hint contains identifiers, not an authentication token; logout/account-switch paths clear it, and logout/account switch also request IndexedDB owner cleanup. Offline display remains readable by someone controlling the browser profile/device.

## Runtime evidence and limits

The general authenticated profile smoke passed 1/1 in `733b0474291c`. The authenticated booking extension reached backend booking confirmation and actual pass issuance. In run `08068583f552`, it verified the explicitly saved pass in IndexedDB using sanitized metadata (owner, institute, booking/pass IDs, saved/expiry timestamps; QR payload omitted). It also verified that the active pass card returned after online refresh. However, after that refresh `navigator.serviceWorker.controller` remained null, so the browser was not intercepted by the worker and the offline refresh assertion was not executed. Runs `a9e41ca98284`, `e7a17ba813e8`, and `08068583f552` all performed run-owned cleanup; final disposable DB censuses retained one synthetic booking and two outbox events before removal where the booking had committed. No mutation targeted persistent QA or the main database.

The offline shell uses the local device clock for display expiration and makes no authoritative validity claim. It cannot learn about remote revocation while disconnected. Downloaded PDFs, screenshots and QR images outside the app's storage cannot be remotely erased.

## Remaining OFF-01 closure requirements

OFF-01 remains OPEN. Although save and IndexedDB persistence are now verified with an issued synthetic pass, the service worker did not control the refreshed page; no offline refresh, expiration, revocation, replacement, logout, account-switch, or actual Cache Storage inspection result is claimed. The failure means the implemented offline shell viewer remains unverified in-browser. See `MILESTONE_12C_5_AUDIT.md` and `RELEASE_BLOCKERS.md`.
