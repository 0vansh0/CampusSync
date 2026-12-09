# Administration global search

## Endpoint

`GET /api/admin/search?q=<term>` requires an authenticated administrator. The query is trimmed and must contain 2–80 characters. The endpoint returns up to five matches in each supported category: `student`, `booking`, `hostel`, `room`, `bed`, `immersion`, and `support`.

Each result contains a type, stable record id, display title, short description, and an in-app destination. Student results match partial names or an exact uppercased registration number. Reservation results match a booking reference or exact student registration number. Hostel results match name/code; room and bed results match their identifiers; immersion results match managed event names.

Support search excludes `confidential=true` tickets. Student emails and academic details beyond the registration number are not returned. Results are bounded in SQL and do not expose a full directory.

## UI

The admin workspace exposes a Search records button and `Ctrl+K`/`Cmd+K`. Results are debounced, grouped by category, keyboard navigable, and open the associated admin route. Loading, empty, and error messages are provided.

## Limitations

This is not yet a paginated search service; each category is capped at five. Hostel/phase-specific admin authorization is not modeled in the current `User`/`ADMIN` schema, so the endpoint follows the existing broad administrator authorization boundary. The destination pages do not all yet consume the search result id, so some results navigate to the relevant list instead of selecting a specific record. Browser and privacy regression tests remain outstanding.
