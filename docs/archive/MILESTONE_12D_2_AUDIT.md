# Milestone 12D.2 audit — Production networking and proxy hardening

**Assessment: B. PARTIAL — NETWORK SECURITY CONFIGURATION PREPARED BUT RUNTIME VERIFICATION REMAINS INCOMPLETE.**

## Scope and decision

This milestone prepared controlled source/configuration changes only. No public deployment, public DNS, public certificate issuance, paid infrastructure, real institutional data, or staging application exposure occurred. The 12C.8 readiness decision remains: isolated staging infrastructure preparation is allowed, but synthetic application exposure is conditional; AUTHZ-01 and DEP-01 remain open prerequisites. CONTAINER-01 remains open because image/runtime evidence is missing.

## Audited source baseline

- Git HEAD: `f259c5a15e43e825905cb096b03111136446806e`.
- Worktree was already substantially dirty before this milestone. Existing modified/untracked files span API, frontend, QA infrastructure, container files, and historical milestone reports. This audit does not attribute the entire dirty tree to 12D.2. Current additions/edits attributable to this milestone are the two Nginx server configs, two proxy snippets, `apps/web/Dockerfile`, this report, and the 12D.2 network/TLS/security docs plus the appended release-blocker update.
- Host memory at check: 7.34 GiB total, approximately 0.56 GiB free. Docker CLI was present (29.9.3). Nginx executable was not found on the host.
- Prior 12D.1B source gates are recorded in `MILESTONE_12D_1B_AUDIT.md`; they were not rerun here.

## Findings and changes

1. Existing staging Compose publishes only the Nginx web port on loopback; API, worker and PostgreSQL are not host-published. Production template also defaults its web bind address to loopback. Services use an internal Compose network. This is configuration evidence, not proof of runtime reachability.
2. Existing API Express setup leaves `trust proxy` disabled. The Nginx proxy had previously extended caller-supplied XFF and used incoming XFP for API requests. Proxy snippets now overwrite forwarding metadata with the immediate Nginx peer and the Nginx-observed scheme; Express remains fail-closed and does not trust those fields. A future outer TLS proxy must be explicitly modeled and tested before app trust is changed.
3. Bare `/api` and `/socket.io` could fall through the old SPA location. Exact routes now proxy to the API. Unknown `/api` routes therefore remain backend API responses, not `index.html`.
4. Static caching is scoped to `/assets/` (assumed Vite hashed assets); HTML, service worker, offline document and web manifest revalidate. No Nginx proxy cache is configured. API sets `Cache-Control: no-store` in Express. Runtime cache headers remain unverified.
5. Added static response headers: `nosniff`, `strict-origin-when-cross-origin`, frame denial, and a Permissions-Policy allowing same-origin camera access for the staff scanning flow while denying unused features. CSP remains unenforced pending a report-only browser review; HSTS is not configured at this local layer.
6. Existing staging TLS config uses TLS 1.2/1.3 and supplied local certificate paths; HTTP now redirects to the configured local HTTPS hostname. No certificate or TLS handshake was tested. Production is intended behind a future authorized HTTPS edge.
7. Existing private attachment storage is not mapped as an Nginx static directory and remains retrieved through the API. Cross-account/institute/staff runtime access checks remain part of AUTHZ-01.

## Validation actually executed

| Command | Result |
|---|---|
| `docker compose --env-file .env.staging.example -f docker-compose.staging.yml config --quiet` | Exit 0 |
| `docker compose --env-file .env.production.example -f docker-compose.production.yml config --quiet` | Exit 0 |
| `git diff --check` | Exit 0; Git emitted existing LF/CRLF working-copy notices |
| `docker version --format '{{.Client.Version}}'` | Client version 29.9.3 returned; no service was started |
| Host `nginx` executable lookup | Not available; no Nginx syntax test was run |

Root build/test suites, `nginx -t`, image builds, image scanning, TLS/client tests, header inspection, WebSocket tests, network probes, cookie/CSRF tests, proxy spoofing, attachment authorization and Service Worker runtime checks were not run. Host free RAM was ~0.56 GiB; no resource-heavy build or stack startup was attempted. No database or Docker volume was modified.

## Current blocker decisions

- `CONTAINER-01`: **OPEN** — compose syntax and configuration changes do not establish image/runtime/migration/worker evidence.
- `AUTHZ-01`: **OPEN** — cross-institute, restricted-admin, attachment/report, assignment-revocation, protected inventory/category and complete socket cases remain.
- `DEP-01`: **OPEN** — existing 12C.8 report records 0 critical, 5 high and 5 moderate advisories requiring continued investigation/remediation; no new dependency audit or fix was performed here.
- All other blocker statuses carry forward from `RELEASE_BLOCKERS.md`; this milestone provides no closure evidence for them.

The exact private runtime verification plan and staged Linux procedure are in `NETWORK_SECURITY_TEST_PLAN.md` and `ISOLATED_LINUX_BUILD_GUIDE.md`. No public deployment is authorized.
