# Post-recovery reconciliation — 12D.3

Run against the inactive isolated recovery database before enabling API or worker processes. Record SQL/result counts and sanitized evidence. This is an executable checklist, not evidence of a completed drill.

1. Confirm PostgreSQL version, database identity, schema migration count/latest migration and role ownership/grants.
2. Verify foreign keys/constraints are valid; compare booking/bed allocations for overlapping confirmed claims and incompatible institute/phase/accommodation categories; check for stale holds and orphaned inventory claims using the current canonical booking services/schema.
3. Verify `PhysicalAdmission.bookingId` uniqueness, current admission/checkout state, occupancy/readiness and key custody/return consistency. Do not derive physical admission from a reservation.
4. Verify `DigitalAllotmentPass` rows reference the intended current booking; specifically identify passes whose revoked/superseded state may have been rolled back. Keep physical QR verification online and disable admission until credentials reconcile.
5. Reconcile `RefreshSession`, account suspension and staff/counter assignment state against changes since the recovery target. Rotate signing configuration as needed and invalidate all restored refresh sessions before reauthentication if revocation history may be lost. Reconcile role/permission changes; session invalidation alone does not restore later assignment revocations.
6. Inspect `RealtimeOutbox`, `NotificationDelivery`, `ScheduledJob`, `ImmersionCommand` and `WorkerHeartbeat`. Keep worker loops and external delivery disabled. Mark/replay only after an authorized operator determines the authoritative state and idempotency behavior; do not blindly resend external communications or consequential actions.
7. Compare support attachment metadata against restored UUID files and their checksums. Keep downloads disabled for missing/mismatched objects; quarantine orphan files pending review.
8. Review audit history and known committed operations after the recovery target. Record unavoidable data loss, obtain incident/release-owner approval, and only then enable limited synthetic validation and separately authorize any service resumption.

After every checklist item has been actually completed and reviewed for the isolated synthetic restore, an authorized operator may record the signed manual attestation (the command prompts for the exact backup ID):

```sh
python3 scripts/db-protection.py attest-reconciled \\
  --backup-root /secure/offhost/campussync-backups \\
  --backup-id <backup-id> \\
  --verify-key /secure/backup-keys/campussync-manifest-public.pem \\
  --signing-key /secure/backup-keys/campussync-manifest-signing-key \\
  --operator-id qa-recovery-reviewer
```

This is an operator attestation, not automated proof that every invariant passed. Do not run it unless the reconciliation evidence is complete; no attestation was created in 12D.3.

Required business checks should be implemented as safe read-only SQL or application health/reconciliation commands for the actual schema. No such complete automated reconciliation command has been verified in this milestone.
