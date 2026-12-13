# Disaster recovery runbook — 12D.3

**Proposed procedure; no incident or restore drill was executed.** RPO 15 minutes and essential-service RTO 60 minutes are proposed targets, pending owner approval and actual timing.

The repository restore helper is restricted to synthetic disposable recovery targets and rejects production-source manifests. It is not a production incident restore mechanism. Any future recovery involving production records requires a separately approved provider/DBA procedure, authorized custodians, and a target-specific change/incident approval; do not adapt the synthetic helper by removing its guard.

1. **Detect/classify:** identify availability, corruption, credential compromise, operator error or regional loss; appoint incident and recovery owners.
2. **Contain writes:** stop ingress/API and worker processing through authorized controls; disable external notification delivery. Preserve logs, transaction evidence and the affected storage/db state. Do not reset or overwrite a database.
3. **Choose recovery point:** locate latest checksum-valid backup and last restore-verified backup; verify manifest, encryption key access, age, WAL continuity if PITR exists, and paired attachment archive. If no verified point exists, stop and escalate.
4. **Prepare isolation:** create a unique recovery server/database and private storage with restricted access. Match PostgreSQL major version and reviewed extension/role requirements. Never use `campussync` or persistent `campussync_qa` for a drill.
5. **Restore:** decrypt/verify and restore database and support files into new targets. Preserve failed targets/evidence; do not auto-delete partial restores.
6. **Validate schema/data:** run post-recovery reconciliation, migration compatibility review, attachment checksums and role privilege checks. Do not run migrations blindly on restored records.
7. **Reconcile security state:** invalidate possibly resurrected sessions, confirm suspensions and staff assignments, reconcile passes/revocations and keep physical admission online-only.
8. **Reconcile work queues:** keep workers/outbox publishing and external messages disabled until reviewed. Reconcile outbox, scheduled jobs, hold expirations and idempotency before enabling any processor.
9. **Authorize recovery:** recovery lead and data owner approve the chosen point, measured data-loss window and isolated test results. This runbook does not promote a database.
10. **Resume essential services:** only under separate change approval, enable dependencies in reviewed order, initially with limited access and synthetic smoke, monitor integrity and backlog.
11. **Document:** record actual RPO/RTO, commands, identities, checksum, data-loss decisions, authorizations, unresolved items and cleanup. Alerting/monitoring deployment is outside this milestone.
