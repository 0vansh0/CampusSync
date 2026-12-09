# Browser storage inventory (Milestone 11I.6)

This is a source-code inventory. Actual authenticated-device storage contents were not inspected because this run did not have a signed-in browser/API test environment.

| Store | Current purpose / sensitivity | Ownership and retention | Cleanup / assessment |
|---|---|---|---|
| Zustand session (memory) | Access token and account identity; sensitive | Current in-memory session | Reset on logout/session loss; no persistence middleware found |
| localStorage `campussync.language` | Language selection; low sensitivity | Guest/device preference | Persists across logout by design |
| localStorage `campussync_student_prefs_v2:<userId>` | Two boolean UI preferences only | Account-keyed; persists locally | Legacy unscoped v1 record removed on profile read |
| localStorage `campussync_admin_prefs_v2:<userId>` | Boolean admin UI preferences | Account-keyed; persists locally | Legacy unscoped v1 record removed on profile read |
| localStorage `campussync.local-logout` | Logout tombstone; no identity/token | Device-wide until next successful login | Prevents failed/offline logout from silently restoring the old cookie session in this UI |
| localStorage `campussync.auth-event` | Transient cross-tab signal, no credential | Removed immediately after storage event dispatch | Fallback when BroadcastChannel is unavailable |
| sessionStorage | No app-owned use found by source search | — | — |
| IndexedDB `campussync-gate-operations-v1/operations` | Minimal staff recovery references: operation type, user/institute/counter/resource IDs, idempotency key, timestamps, state, user-facing result | Query now uses `byUserId`, and view filters by institute and currently assigned counter. Resolved records expire after 30 days; unresolved references are retained | No student name, roll, QR token, password, or session token in the record type. Browser storage is not tamper-proof |
| Cache Storage `campussync-shell-v1` | Offline HTML fallback, approved mark, manifest, content-hashed same-origin assets | Public resources only | Previous `campussync-shell-*` versions removed on activate; `/api/` bypasses SW fetch handling |
| Persisted TanStack Query cache | None configured | In-memory keys include account IDs on common resource hooks | Query cache is cancelled/cleared on logout and cross-tab account changes |
| Saved offline pass | No explicit IndexedDB/localStorage saved-pass implementation found | — | The page offers online pass display/print/PDF; downloaded PDFs/screenshots are outside application cleanup control |

Browser local storage remains readable by same-origin scripts and by someone with access to an unlocked browser profile. Account scoping is not encryption or protection against device compromise.
