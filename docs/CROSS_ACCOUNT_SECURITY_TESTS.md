# Cross-Account Security Test Results

## Verified in browser storage

Actual Chromium browser contexts exercised the IndexedDB pass module: an owner could read/list its pass; a different account saw none; data persisted across refresh; owner cleanup removed it; and expired data was pruned. Eight assertions across two runs passed.

The saved record is keyed and queried by authenticated user identity and institute. Auth logout and account-switch flows now invoke owner cleanup, best-effort. Service worker fetch logic excludes `/api/` from Cache Storage; the Playwright cache inspection passed.

## Limits

Earlier helper tests used a synthetic QR data URL, not a real issued pass. 12C.5 adds a tab-scoped owner selector containing identifiers only, cleared on logout/account switch, and advances the shell cache version. Actual two-account browser verification remains open unless recorded in `OFFLINE_PASS_LIFECYCLE_TEST_REPORT.md`. Browser storage is readable by scripts executing on the origin and by people controlling the device. Multi-tab races, delayed old-account API responses during switch, staff queue cross-account behavior and institute-level browser isolation remain open evidence gaps.
