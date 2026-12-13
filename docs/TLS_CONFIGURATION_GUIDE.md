# TLS configuration guide — 12D.2

## Isolated staging

`docker-compose.staging.yml` expects operator-provided certificate and private-key file paths from the ignored `.env.staging`; it does not generate keys or certificates. The sample origin is `https://localhost:8443`. Nginx staging configuration accepts TLS 1.2 and 1.3 and redirects its HTTP listener to the local HTTPS origin. Keep the service loopback-bound. For browser tests that require a trusted secure context, use a locally trusted development CA/certificate installed only in the authorized test environment; never disable browser certificate validation.

Example preparation outline (not executed): use an approved local CA tool to issue a localhost certificate with `localhost` and `127.0.0.1` SANs, store the key under ignored `.secrets/`, restrict file permissions, and set `STAGING_TLS_CERT` / `STAGING_TLS_KEY`. Do not commit certificate private keys.

## Future production edge

No domain, DNS record, certificate issuer or public listener is selected here. Before an authorized deployment, assign a controlled domain, obtain a valid certificate chain through the approved certificate process, restrict inbound ports to the selected edge, automate renewal and expiry alerting, and validate renewal/reload behavior. Keep API, worker, migration and PostgreSQL unreachable from public networks. HSTS should be introduced only after HTTPS is stable for the entire chosen domain; preload requires a separate explicit domain decision.

## Not established

No certificate was generated, loaded, or validated. No TLS handshake or certificate-chain test ran. Local TLS configuration does not establish production certificate readiness.
