# Mobile student experience verification — 11I.2

## Executed

Headless Chromium production preview at 320, 390, 768 and 1440 CSS pixels loaded `/login` with HTTP 200, displayed “Welcome back” and produced no page JavaScript errors. At 390, 768 and 1440 the document width equaled the viewport. At 320 the login page measured 336 CSS pixels wide (16 pixels overflow); the authentication layout is protected from redesign and this issue was not modified in this accommodation task.

Direct navigation to `/student/accommodation` reached the recoverable “CampusSync is temporarily unavailable” screen because the local authenticated API/session restore was unavailable. No authenticated student booking screenshot was captured. Browser emulation was not represented as physical-device verification.

## Not verified

- Hostel detail and room deep links with eligible inventory.
- Bed selection and booking review at 320/360/390/412 widths.
- Touch/keyboard booking interactions and safe-area overlap.
- Roommate invitation sharing and independent booking.
- Direct Digital Pass route, PDF download and ICS calendar import.
- iOS/Android physical-device behavior.

Run these against an isolated seeded `_qa` or `_test` database and authenticated synthetic accounts before release.
