# Final Browser Test Report — 11I.7

## Environment

- Production Vite preview at `http://127.0.0.1:4173`.
- Playwright `@playwright/test` suite, Chromium `159.0.8154.6`, headless desktop context.
- The API later responded at `127.0.0.1:3001`; read-only health and public schedule endpoints returned 200. The unauthenticated session refresh returned 401. No authenticated portal route was exercised.

## Executed browser tests

`npm run test:a11y` passed **7 tests**:

1. Axe WCAG scan `/login`.
2. Axe WCAG scan `/`.
3. Assert service-worker Cache Storage has no `/api/` entries.
4. Keyboard reaches login controls with visible focus.
5. Login reflows without horizontal overflow at 320 CSS px.
6. Guest language switch persists through refresh.
7. Reduced-motion preference skips intro splash.

The axe results apply only to the scanned public pages and tested states; they are not an application-wide WCAG claim.

## Additional preview sweep

`/login` returned HTTP 200 and displayed “Welcome back” at 320, 360, 390, 412, 768, 1024, 1280, 1440, and 1920 px. No uncaught page errors were observed. After the fix, page `scrollWidth` equaled viewport width at all seven widths measured in the final screenshot sweep (320, 390, 768, 1024, 1280, 1440, 1920).

Authenticated navigation, role authorization, back/forward, private data loading, Socket.IO, browser account switching, and operational flows were not tested. The configured `campussync` database is not verified as isolated test infrastructure. Those are blocked, not passed.
