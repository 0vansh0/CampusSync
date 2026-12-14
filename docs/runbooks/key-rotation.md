# Key and credential rotation runbook

Perform rotations in an authorized maintenance window with an incident/change owner. Store secrets in protected files or an approved secret manager; never place values in shell history, command arguments, logs, or this repository.

## Database credentials

1. Create a new least-privilege runtime role while the old role remains valid. Grant only application runtime permissions; keep migrator/bootstrap roles separate.
2. Write a new `DATABASE_URL_FILE` secret with URL-encoded credentials and verify file ownership/permissions without printing it.
3. Recreate API and worker containers with the new secret and verify readiness, worker heartbeat, and a synthetic read/write check.
4. Confirm no old sessions remain, then revoke the old role/password. Keep the old secret disabled and remove it from the secret store under policy.

The current Compose topology has one API service; uninterrupted rotation is not proven. If overlap is unavailable, schedule a controlled short maintenance window.

## Access-token signing secret

The current API accepts one `ACCESS_TOKEN_SECRET`; it does not support a dual-key verification ring or key IDs. Changing it invalidates existing access tokens. Coordinate reauthentication, update the file-backed secret, restart API instances, verify login/refresh/logout and session revocation, then confirm the prior value is retired in the secret store. Do not claim zero-downtime JWT rotation with the current implementation.

## Browser push VAPID keys

1. Generate and store a new public/private pair in the approved secret store; do not commit keys.
2. The current delivery path uses one VAPID pair and has no dual-key overlap. Plan for existing subscriptions to require resubscription after key replacement.
3. Update API/worker provider configuration, restart in a controlled window, and verify a synthetic opted-in subscription. Confirm opt-out still deletes the stored subscription and suppresses pending delivery.
4. Revoke/remove old private key material only after the authorized transition and documented resubscription period.

## Email, SMS, and WhatsApp provider secrets

Rotate credentials in the provider console using its supported overlap/revoke process. Update the file-backed deployment secret, restart the owning API/worker processes, verify provider health and a designated synthetic recipient only, then revoke the prior credential. Keep test delivery disabled outside an explicitly approved synthetic check. Never send messages to real students as a key-rotation test.
