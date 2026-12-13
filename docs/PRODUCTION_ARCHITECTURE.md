# Container architecture (12D.1)

## Status

Prepared for controlled, synthetic-only staging. The images and running topology have **not** been built or smoke-tested. This is not production approval. See [`STAGING_READINESS_DECISION.md`](STAGING_READINESS_DECISION.md): staging application exposure remains conditional while AUTHZ-01 and DEP-01 are open.

## Process topology

```mermaid
flowchart LR
  Browser -->|HTTPS, loopback in staging| Web[Nginx static SPA]
  Web -->|/api and /socket.io| API[API + Socket.IO]
  API -->|PostgreSQL| DB[(Private PostgreSQL)]
  Worker[Independent job worker] -->|PostgreSQL lease and jobs| DB
  Migrate[One-shot Prisma migrate deploy] -->|migrator role| DB
  API -->|transactional event creation / local publisher| API
```

API and worker use the restricted application role. A one-shot migration process uses a separate migrator role. PostgreSQL initialization uses a bootstrap role only to create the two application roles. Production-oriented Compose keeps all services on a private network; web is loopback-bound for a separately managed reverse proxy. Staging adds local TLS at Nginx and is also loopback-bound.

The realtime outbox publisher remains in the API because its Socket.IO server is process-local. The worker owns immersion scheduled jobs and communication outbox delivery. No multi-instance Socket.IO adapter or cross-instance delivery is claimed.

## Persistence and limitations

Compose declares separate named database and private attachment volumes for staging and production. The application image creates `/app/var/private/support-attachments`; reports and export storage were not identified as an implemented storage subsystem. Named local volumes do not provide backup, high availability or disaster recovery. Production storage and database topology require separate review.

Compose CPU and memory limits are configurable defaults, not capacity guarantees. Defaults are not validated production sizing.
