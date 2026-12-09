# Secure logout and account switching

## Changes

- Logout now sets a credential-free local logout tombstone and clears the in-memory session before attempting the server logout. If the server is unreachable, private UI still closes; the tombstone prevents a later refresh from silently restoring the old refresh cookie in this browser. A successful explicit login removes the tombstone.
- `BroadcastChannel` synchronizes logout and account-change signals across open tabs. A storage-event fallback contains only event type and random nonce. No bearer or refresh credential is broadcast.
- The root `AuthIsolation` listener cancels active queries, clears the query client, resets session state, and refreshes a session changed in another tab. `pageshow` from browser back-forward cache triggers session restoration and clears cached query data first.
- A request that receives 401 is not retried using a restored session belonging to a different user.
- Admin/student local preference keys are user-scoped. Legacy global preference records are removed; student contact details are no longer persisted by these local preferences.

## Limits

Remote session invalidation is only as immediate as browser messaging plus server enforcement. In-flight mutations cannot be forcibly recalled once sent; the server still authorizes them under the original credential and account. Cross-tab/logout flows, offline logout and back-forward cache behavior have not been verified in independent authenticated browser contexts. If localStorage itself is unavailable, the tombstone fallback cannot persist across reloads; server-side session revocation remains required.
