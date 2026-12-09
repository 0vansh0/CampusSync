# Database changes for Milestone 6

New enums: DigitalPassStatus, ArrivalCounterStatus, ArrivalSlotStatus, AdmissionState, IdentityVerificationOutcome, RoomReadinessStatus, KeyAssetStatus and AssistanceStatus.

New models: DigitalAllotmentPass, CheckInCounter, CounterStaffAssignment, ArrivalSlot, ArrivalSlotReservation, ArrivalDelay, PhysicalAdmission, RoomReadiness, KeyAsset, KeyCustody and AssistanceCase. ImmersionPhase gains an optional arrival scheduling deadline. Existing booking, inventory, academic, identity and audit models use restrictive foreign keys to preserve history.

The custom migration adds checks for positive slot capacity and valid slot ranges; a room-or-bed readiness XOR check; partial unique indexes for one active slot per booking, one current checked-in occupant per bed, and one active custodian per exclusive key; and a GiST exclusion constraint for overlapping active slots on a counter. These constraints are PostgreSQL-specific.

Apply after a verified backup: npm run db:generate then npm run db:migrate. Roll back by restoring a verified pre-migration backup or applying a separately reviewed forward migration. Do not delete rows or edit _prisma_migrations manually. The migration is not applied in this workspace because PostgreSQL is unavailable and no verified backup exists.
# Milestone 7 additive schema note

The schema adds `SupportTicketStatus`, `SupportTicket`, `SupportMessage`, and `SupportTicketHistory`. Ticket ownership and optional booking/event/phase/hostel/staff references use foreign keys with restrictive deletion. Queue and conversation indexes support student, phase/hostel, assignment/status and message-history lookups. Ticket public references are unique. The migration is `apps/api/prisma/migrations/20261202130000_support_tickets/migration.sql` and has not been applied by this change. Run Prisma validation/generation and then `npm run db:migrate` against the intended database. Other Milestone 7 data models are not yet implemented; see [coverage](milestone-7-completion-audit.md).

