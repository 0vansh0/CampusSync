# Security headers audit — 12D.2

## Prepared static response policy

Nginx now configures:

| Header | Prepared value | Reason / limitation |
|---|---|---|
| `X-Content-Type-Options` | `nosniff` | Prevent MIME sniffing |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | Limit cross-origin referrer detail |
| `X-Frame-Options` | `DENY` | Disallow framing; app embedding is not an approved requirement |
| `Permissions-Policy` | camera allowed for same origin; microphone, geolocation, payment, USB denied | Preserves same-origin staff camera scanning |

The directives are duplicated into locations that set their own `add_header`, because Nginx location-level `add_header` directives otherwise change inheritance. This behavior has not been checked with the target Nginx binary.

## CSP, HSTS and Helmet

Express applies Helmet defaults (`apps/api/src/app.ts`). Nginx static responses do not yet have a CSP. No CSP or HSTS is claimed verified. CSP requires a report-only browser pass covering Google Fonts, Vite assets, inline bootstrap, service worker, local QR display, camera, and `ws:`/`wss:` connections; no broad wildcard or `unsafe-eval` should be introduced. HSTS must be configured only at an authorized HTTPS production edge after domain-wide HTTPS readiness. No preload is configured.

## Required runtime checks

Inspect actual headers for frontend HTML/assets, API JSON, health, attachment downloads, errors and service-worker resources. Verify frame denial, camera permissions, correct CSP violations, HTTPS-only HSTS at the approved edge, no sensitive caching, and no duplicate/conflicting headers. These checks were not run in 12D.2.
