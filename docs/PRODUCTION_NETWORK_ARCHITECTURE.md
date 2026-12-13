# Production network architecture — 12D.2

**Status:** configuration preparation only. No application endpoint was exposed, no public DNS or certificate was configured, and no container runtime test was performed. The current staging gate remains conditional on AUTHZ-01 and DEP-01.

## Intended boundary

```text
Authorized client
      │ HTTPS (future, approved edge only)
      ▼
Nginx web/edge service ───── /api and /socket.io ───► API + Socket.IO publisher
      │                                                  │
      └── static SPA / service worker                   ├──► private PostgreSQL
                                                         └──► private attachment volume

Worker ─────────────────────────────────────────────────────► private PostgreSQL
Migration job ──────────────────────────────────────────────► private PostgreSQL
```

The Compose templates currently put web, API, worker, migration and PostgreSQL on a run/environment-specific `internal: true` Docker network. Staging publishes only the web container, bound to `127.0.0.1`; production template also defaults its web port to loopback for a separately authorized outer edge. API, worker and PostgreSQL have no published host ports. The API remains the Socket.IO/outbox publisher. The worker does not emit through a separate in-memory Socket.IO server.

This is private Docker-network containment, not per-service network ACLs. The current single internal network permits service-to-service reachability among members. A future exposure review should verify a narrower segmented topology and host firewall rules. Do not publish this Compose project publicly.

## Allowed service communication

| Source | Destination | Purpose |
|---|---|---|
| Web/Nginx | API `api:3001` | `/api` and Socket.IO polling/WebSocket |
| API | PostgreSQL service | Authenticated application data and outbox |
| Worker | PostgreSQL service | Lease and background jobs |
| Migration job | PostgreSQL service | Controlled Prisma deployment migrations |
| Authorized host edge | Loopback-bound web port | Future ingress only, after release gate |

No external egress allowlist is enforced in the current Compose file. Synthetic staging should run with outbound delivery disabled and egress restricted by its host/network boundary. External notification providers remain unconfigured.

## TLS decisions

Staging Nginx is configured for TLS 1.2/1.3 using operator-supplied local cert/key files; its HTTP listener redirects to the local HTTPS origin. No local certificate was generated or tested for this milestone. Production Nginx is an HTTP upstream intended to sit behind an authorized TLS-terminating edge; the template does not select a domain or acquire certificates. Certificate validity, renewal, HSTS and external edge behavior remain unverified.

## Readiness

The concrete Nginx changes are described in `REVERSE_PROXY_CONFIGURATION.md`. Network, TLS, header, cookie, CSRF, attachment, and spoofed-forwarding runtime tests are pending the authorized private synthetic staging gate. No cross-instance Socket.IO capability is claimed.
