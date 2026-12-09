# Final Mobile Test Report — 11I.7

## Browser emulation performed

Using Playwright Chromium `159.0.8154.6` against the production preview, the public login page was checked at 320, 360, 390, 412, 768, 1024, 1280, 1440, and 1920 CSS px. At each width the page rendered its expected heading with document width equal to viewport width. The 320 px case initially overflowed by 16 px; wrapping the existing login header fixed it.

Screenshots captured after the intro transition:

- 320 px: `../artifacts/11i7/login-mobile-320.png`
- 390 px: `../artifacts/11i7/login-mobile-390.png`
- 1440 px: `../artifacts/11i7/login-desktop-1440.png`

These are browser-emulation screenshots, not physical-device evidence. No Android/iOS device or mobile browser testing was performed. Student booking, QR scanner, admin tables, staff operation, dialogs, safe-area navigation, and offline reconciliation remain untested without an authenticated API environment.
