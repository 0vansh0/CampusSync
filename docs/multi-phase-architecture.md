# Multi-phase immersion architecture

## State in this repository

Milestone 5B introduces an `ImmersionEvent → ImmersionPhase` parent/child model. A phase stores its own accommodation interval, registration, group, booking, check-in and checkout schedule fields; structured eligibility rules; policy JSON; lifecycle status; and operational instructions. `StudentProfile.specializationCode` makes specialization part of the verified academic snapshot. Phase eligibility is stored separately from current student academic values so historical decisions can be reviewed.

`PhaseEligibility` rows use OR logic across rules and AND logic within each rule. Rules can constrain programme code, specialization, semester ordinal, batch, cohort, verification and academic status. A rule must explicitly say `UNRESTRICTED`, `ANY` or `SELECTED` for specialization. Manual exclusion and approval override evaluation; publication refuses to continue while a student matches multiple phases.

`PhaseBedAllocation` references the existing physical `Bed` row. No duplicate physical inventory is created. Allocation intervals are half-open `[start, end)`, allowing a bed to be reused after the prior interval ends. PostgreSQL GiST exclusion protects concurrent phase allocations, and advisory-lock triggers coordinate the new ledger with the old event-level allocation ledger. Bed release preview checks permanent status, parent status, scheduled maintenance, protected occupancy, administrative reservations, student holds/claims and other immersion releases.

## Lifecycle currently exposed

| Transition | Result |
| --- | --- |
| `DRAFT → PUBLISHED` | Re-evaluates student rules, refuses multi-phase matches, requires at least one eligible student and one released bed, stores snapshots, sends deduplicated in-app notifications and records an audit entry. |
| Active phase → `CANCELLED` | Refuses cancellation while active phase-linked student claims exist, then notifies eligible students and audits the reason. |
| `DRAFT`, `CANCELLED` or `COMPLETED` → `ARCHIVED` | Sets `archivedAt`; history remains. |

The parent immersion scheduler still owns automatic lifecycle transitions. Automatic phase transitions, phase-level schedule jobs, published-phase date/policy editing, and capacity-aware publication are not implemented. The exposed draft edit route deliberately rejects published phases.

## Compatibility and reservation limitation

The migration backfills one `Legacy phase` for each existing event and links existing bookings, groups and waitlist rows to it without changing their identifiers. Phase-specific student routes now evaluate phase eligibility and registration, list `PhaseBedAllocation` availability, create/confirm/cancel individual or two-member group claims, and manage a phase waitlist. Arrival, pass, check-in and checkout records remain attached to the booking and phase. The older event-level routes remain for compatibility and are not a substitute for the phase-specific routes when testing multi-phase rules.

The legacy and phase allocation tables coexist for backward compatibility. Trigger guards detect cross-event overlaps; copied legacy rows are paired by deterministic migration IDs. These prototype workflows have been smoke-tested against the local development database, not under production-scale concurrent load. Keep real institutional records out of this prototype.

## December 2026 configuration

The development seed publishes Phase 1 (`2026-12-10T08:30:00Z` through `2026-12-19T04:30:00Z`) and Phase 2 (`2026-12-20T08:30:00Z` through `2026-12-29T04:30:00Z`) with a 28-hour gap. Its booking windows open `2026-12-01 00:00 IST` and close at the start of each phase's accommodation interval; registration closes `2026-12-05 23:59 IST`. These are demonstration values, not institutional policy. The development-only virtual business clock can exercise time-gated workflows without changing the accommodation dates. See [the verified configuration report](december-2026-configuration.md).

## Deferred from the full Milestone 5B brief

- Phase-aware individual booking, roommate groups, waitlists and administrative reallocations.
- Hostel/block/floor/room selection tools, CSV/XLSX allocation imports and reserve policies per phase.
- Turnover task APIs and an operational timeline UI.
- Full phase dashboard metrics, phase-specific staff scoping, announcement targeting and scheduled notification jobs.
- Complete academic programme/specialization CRUD normalization and rich eligibility export.
- Full backup, migration preview and post-migration validation run against a live database.

Do not describe these items as implemented based only on phase schema fields or the foundation APIs.
