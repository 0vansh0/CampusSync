# Mobile usability report — 12C.6B

## Implementation

Added a persistent student bottom navigation with four destinations: Overview, Book accommodation, My Stay and Help. It is visible below the `sm` breakpoint, uses a 44px+ touch area, uses the current English/Hindi localization keys, indicates the active destination, includes bottom safe-area padding and increases main content bottom padding to avoid overlap. Staff and administrator navigation are unchanged.

The shared `Button` action target is at least 44px. Existing shared inputs already meet that height. Accommodation inventory retains its existing accessible bed buttons and selectable list/grid rather than a fabricated floor plan. Its sticky booking summary was not changed in this pass.

## Verification status

Production-preview disposable browser run `15ff52f1c536` passed `npm run qa:run -- --suite authenticated-a11y --students 8`: 4/4 tests passed (student, administrator and staff portal axe scans, plus the student mobile navigation scenario). An earlier run `757b940884bb` passed the same tests on the initially misconfigured development bundle. The mobile scenario authenticated the synthetic student through the application login and checked navigation, touch bounds, active route, axe and responsive visibility at 320, 360, 390, 412, 768, 1024 and 1280px. It is browser viewport emulation, not physical-device testing.

The run's baseline and post-test census matched: 15 users, 8 students, 3 hostels, 600 rooms, 1,500 beds, 0 bookings and 0 outbox rows. Run-owned database containers and volume were removed; the manual QA project was untouched. No screenshots were retained by this test.

No first-time human usability study was performed. The two-minute unaided booking completion objective is **NOT VERIFIED**. This run did not exercise the full booking workflow or measure booking completion time. Android/iOS devices, VoiceOver, TalkBack and NVDA were not used.
