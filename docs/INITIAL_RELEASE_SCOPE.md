# Initial release scope recommendation

**Decision requested:** release owner approval is required for scope changes. This document is a recommendation, not approval.

## Candidate pilot scope

Limit any later authorized pilot to synthetic or institution-approved pilot data in a private, access-controlled staging environment. Candidate core flows are individual accommodation booking, student reservation/pass retrieval, administrator inventory/reservation management and assigned staff operations, only after their security, transaction, offline and operational blockers are individually closed.

## Explicitly unavailable or deferred pending approval

- Browser push: not configured; no authorized subscription lifecycle or end-to-end delivery exists. Recommend defer from an initial pilot and retain in-app notifications. PUSH-01 must not be called resolved until the release owner approves deferment or actual delivery is verified.
- Institute SSO: historically deferred; not implemented as a verified authentication provider.
- External email/SMS/WhatsApp: no real delivery evidence; keep disabled/sandboxed until authorized provider setup and consent/privacy review.
- Public production service, real student data and physical institutional operations: not approved by this audit.

## Representation and data boundaries

CampusSync is an independent student-developed prototype for campus immersion accommodation management, not an officially authorized IIT Patna platform. Use synthetic records only until institutional authorization, security conditions and data-processing responsibilities are approved. The public landing facility panels are synthetic illustrations, not factual facility depictions. Institutional photo/mark permissions remain unresolved.

## Release gate

Do not approve scope by inference. AUTHZ-01, DEP-01, TX-01, OPS-01/02, OFF-01, A11Y-01, RTA-01, PERF-01, LOAD-01 and ASSET-01 remain open or partial as listed in `FINAL_RELEASE_BLOCKER_REGISTER.md`. Optional feature deferral does not waive critical security or integrity requirements.
