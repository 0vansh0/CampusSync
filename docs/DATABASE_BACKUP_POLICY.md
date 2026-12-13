# Database backup policy — proposal, 12D.3

This is a proposed policy for release-owner/institutional review, not an approved retention mandate.

## Proposed schedule and objectives

- Proposed daily encrypted logical recovery point, plus a pre-migration point before each approved schema change.
- Proposed retention selector in `scripts/db-protection.py`: keep newest point for each day within 7 days; one per ISO week for the following 28 days; one per month through 365 days; retain pre-migration points indefinitely until an owner-approved retention process exists.
- Always preserve the newest checksum-valid set and the latest signed, manually business-reconciled set. A technical restore receipt alone is insufficient. If no set has a completed and attested business reconciliation, retention is fail-closed and deletes nothing.
- Deletion is preview-only by default. Actual deletion requires `--apply`, a second exact typed confirmation, a verified dedicated namespace marker, and only removes regular backup sets selected by the policy. The helper never removes pre-migration sets.
- Private attachment archives follow the same backup-set retention as the paired database archive. Orphan cleanup is not automatic.

## RPO/RTO

Proposed goals: **RPO 15 minutes**, **RTO 60 minutes for essential application services**. Both require release-owner approval. Daily logical backups imply a potential near-24-hour data-loss window and cannot satisfy that RPO. WAL/PITR archive lag and end-to-end restore duration must be measured before either target can be claimed.

## Storage and key controls

Store encrypted backup sets off the database host in an approved restricted destination. The repository tool supports an explicit absolute local/mounted backup root only; no cloud/object-store provider is configured. Keep the age private identity in an approved secret manager or separately controlled recovery escrow, never alongside archives. At least two authorized recovery custodians should have a tested access procedure. Rotate recipients by producing new backups to the new recipient and verifying a restore before retiring the old identity.

For a future authorized environment, generate an age identity with `age-keygen`, restrict the private identity file to its recovery custodians, derive the public recipient with `age-keygen -y`, and keep the identity separate from the archive destination. Separately generate a manifest-signing private key, for example with OpenSSL RSA 3072 (`openssl genpkey -algorithm RSA -pkeyopt rsa_keygen_bits:3072 -out <private-key>`), derive its public verifier with `openssl pkey -in <private-key> -pubout -out <public-key>`, and set restrictive permissions on the private file. Do not reuse the age identity as the signing key. Before signing-key rotation, retain the old public verifier to validate old archives and sign new backup manifests/receipts only with the approved active key; update retention verifiers only after compatibility review. These commands are guidance only and were not executed; manage key passphrases/escrow through the approved secret process, not shell history.

## Approval still required

Institutional retention requirements, legal holds, archive geography, off-host provider, encryption key escrow, backup role provisioning, WAL retention, alert delivery, and deletion authorization have not been approved or implemented. Alerting/monitoring infrastructure is deferred to Milestone 12E.2.
