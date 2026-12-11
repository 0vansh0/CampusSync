# Admission and Checkout Test Report — 12C.4

**Status: PARTIALLY VERIFIED.** In disposable run `dd0401325244`, an authorized synthetic staff member performed physical identity confirmation using the reservation reference, checked current readiness, and committed physical admission. A NOT_READY attempt returned 409 and left no admission. Two authorized staff requests raced; one effective active admission row was present afterward. The same student was checked out after key return; one checkout record committed and admission state became CHECKED_OUT.

This was an API integration scenario, not an authenticated browser workflow. QR pass, wrong-phase/wrong-hostel, revoked pass, room maintenance, late checkout, roommate occupancy, and checkout concurrency scenarios were not run. OPS-01 remains OPEN.
