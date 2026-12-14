# Database protection architecture — 12D.3

## Current topology

The existing Compose definitions use a PostgreSQL 16.16 image template, a run/environment-specific named database volume in staging, a separate private support-attachment volume, a restricted application role, a separate migration role, and a one-shot `prisma migrate deploy` service. Those templates were parsed previously, but container startup, role grants, migrations, and persistence were not runtime-verified. See `archive/MILESTONE_12D_1B_AUDIT.md` and `DATABASE_ROLE_VERIFICATION.md`.

`scripts/db-protection.py` now provides guarded primitives for an encrypted custom-format logical dump, paired encrypted support-attachment archive, signed metadata/restore receipts, isolated non-overwriting restore, manual reconciliation attestation, and explicitly gated retention. It requires a marked backup namespace, absolute target paths, explicit database identities, libpq `PGPASSFILE`, matching pg client/server major versions, age encryption and a separately protected OpenSSL signing key. Production logical backup has an additional interactive confirmation. Restore is limited to a newly created `campussync_restore_*` target and requires exact typed confirmation; it rejects production-source backup sets, never drops an existing database, and does not promote the recovered copy. Retention requires a separate signed operator attestation after the post-recovery checklist; restore exit status alone cannot mark a recovery point usable.

Backup output should be directed to a separately managed off-host mount after that destination is authorized and tested. No off-host provider is configured. Encryption recipients/identities and database credentials must be managed separately from the archive. This local tool is not a managed backup service and does not provide HA or automatic failover.

## Data and dependency inventory

| Domain | Actual Prisma models | Dependency / recovery importance |
|---|---|---|
| Identity and authorization | `User`, `RefreshSession`, `StaffProfile`, `CounterStaffAssignment`, `Institute` | Session/user links and current staff assignments govern access; after point-in-time recovery, invalidate sessions and reconcile permission changes made after the recovery target. |
| Academic scope | `Programme`, `Batch`, `Semester`, `AcademicYear`, `AcademicSession`, `Cohort`, `StudentProfile`, `StudentAcademicHistory`, `ImmersionEligibility`, `PhaseEligibility`, `PhaseRegistration`, `ImmersionRegistration` | Student eligibility depends on institute/programme/cohort/phase associations. |
| Accommodation | `Hostel`, `HostelBlock`, `Floor`, `Room`, `Bed`, `ImmersionPhase`, `ImmersionBedAllocation`, `BedReservation`, `InventoryProtection`, `Maintenance` | Inventory hierarchy and phase/category/pool records feed booking eligibility and physical readiness. |
| Booking and requests | `StudentBooking` (including hold/booking state), `BookingWaitlistEntry`, `WaitlistOffer`, `RoomChangeRequest`, `RoomSwapRequest`, their history models, `ImmersionCommand`, `InventoryOperation` | Booking references student, phase, bed and operation/pass state; restore requires overlap, category, active-claim and idempotency reconciliation. There is no Prisma model named `InventoryClaim`; the actual claim-related state is represented by the schema's booking/allocation structures and constraints. |
| Pass and physical operations | `DigitalAllotmentPass`, `PhysicalAdmission`, `RoomReadiness`, `CheckoutRecord`, `KeyAsset`, `KeyCustody`, `KeyReturnEvent`, `HousekeepingTask`, `RoomConditionReport`, `TurnoverPlan`, `TurnoverTask` | Passes reference bookings; admission references booking, bed, pass, counter and staff; key custody references key, booking, admission, student and issuing staff. |
| Support and private files | `SupportTicket`, `SupportMessage`, `SupportAttachment`, `MaintenanceTask`, `SupportTicketHistory` | Attachment metadata holds a UUID storage key while file bytes live separately under `SUPPORT_ATTACHMENT_DIR`; neither store alone is a complete recovery. |
| Audit and delivery | `AuditLog`, `RealtimeOutbox`, `Notification`, `NotificationDelivery`, `ScheduledJob`, `WorkerHeartbeat` | Outbox and jobs may replay work after recovery; external delivery and workers must remain disabled until reconciliation. |

The schema contains no RLS enable/force/policy statements in the inspected Prisma schema or migrations. If RLS or large objects are introduced, backup-role permissions and completeness checks must be re-reviewed; `pg_dump` should fail closed rather than silently produce a partial backup.

## Recovery target

Proposed only: RPO 15 minutes and essential-service RTO 60 minutes, pending release-owner approval and measured drills. A daily logical dump alone does not meet a 15-minute RPO. Achieving it needs a verified base backup plus continuous WAL archiving (or another explicitly approved provider recovery feature) with observed archive lag at or below the target. RTO requires timed restore, attachment recovery, business reconciliation, application startup and authorized resumption; no such timing exists yet.

## Component boundaries

- Logical dumps recover schema/data to an isolated DB. They are not base backups and do not provide PITR.
- Physical PostgreSQL backups plus archived WAL are required for PITR on self-managed PostgreSQL. No WAL archive is configured here.
- Attachment archive and database dump must be captured while writes are quiesced. The script requires an explicit quiescence acknowledgement, but cannot verify that all writers are stopped or make the two filesystems transactionally atomic.
- Compose named volumes are persistence, not backup or disaster recovery.
- Prisma migrations remain forward-applied through the separate migrator workflow. No schema reset or `db push` is added.
