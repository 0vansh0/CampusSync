# Digital pass security

DigitalAllotmentPass stores a monotonically increasing version per booking, status, timestamps, reason and SHA-256 hash of a 256-bit cryptographically random base64url token. The raw token appears only in the QR returned at issuance and is never persisted or logged. The QR contains only a version and opaque token, with no identity or room information. Verification requires authenticated STAFF plus an assigned counter with canVerify permission.

Issuance requires the authenticated owner and a confirmed, non-cancelled booking linked to a non-terminal immersion phase. Re-issuance marks previous active credentials SUPERSEDED and increments the version. Booking cancellation revokes active credentials. Verification checks hash, current status, expiry, booking status, cancellation and phase state. A pass is not admission authorization; staff must verify institute identity and submit a separate admission request. A future pass can be issued, but admission is restricted to active accommodation and check-in windows.

The PDF endpoint currently reissues before rendering because raw tokens are not recoverable from their hashes. A later PDF download therefore supersedes the previously displayed QR. Current reservation details are loaded from server data at generation. Treat QR and PDF as bearer credentials and do not share them.

Controls and limitations:
- Cross-hostel checks compare reservation hostel with counter hostel and staff profile hostel.
- Cross-phase verification and admission require the counter's exact phase.
- QR verification and manual lookup are rate limited.
- Idempotency keys and a unique booking relation prevent repeated physical admission.
- Cancellation hooks revoke active credentials; reallocation integration is not verified across every legacy/group path.
- Pass expiration is checked server-side, but lifecycle cleanup to persist EXPIRED is not implemented.
- QR/PDF scanning was not validated with an independent decoder or physical camera.
- No institutional identity provider is connected; staff identity confirmation is an attestation over synthetic profiles.
