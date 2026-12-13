# Point-in-time recovery guide — 12D.3

## Current status

PITR is **not configured or tested**. The repository has a PostgreSQL 16.16 container template and named volumes, but no base-backup schedule, `archive_mode`, `archive_command`, WAL archive destination, restore target procedure, timeline selection, or WAL retention monitoring. `pg_dump` custom archives are logical backups and cannot restore to an arbitrary point in time.

## Future self-managed PostgreSQL requirements

Before accepting this topology, define a protected off-host WAL destination and credentials, configure PostgreSQL supported continuous archiving, schedule/verify base backups, track timelines and WAL segment continuity, bound archive retention, alert on archive failures/lag/storage capacity, and test target-time recovery on a separate isolated server. A restore must verify that committed transactions before the chosen time exist and later transactions do not. Never point a recovery command at the active or persistent development/QA database.

## Managed PostgreSQL equivalent

If a managed database is selected later, document provider backup frequency, PITR window, encryption/key ownership, region, recovery target granularity, export/restore compatibility, access controls, and a timed synthetic restore drill. Provider configuration alone is not recovery evidence.

The proposed 15-minute RPO requires measured archive lag within that threshold. No RPO or RTO is currently achieved or claimed.
