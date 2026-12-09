# Roommate matching algorithm

Matching is deterministic and runs in the API; no AI provider is used. The initial demonstration weights are:

| Preference | Weight |
| --- | ---: |
| Sleep schedule | 25% |
| Study environment | 25% |
| Cleanliness | 20% |
| Communication language | 15% |
| Social interaction | 10% |
| Room temperature | 5% |

For each dimension, exact agreement scores 1, a different non-flexible answer scores 0, and flexible, no-preference, unset, or missing on either side is excluded. The language pair Hindi/English versus Hindi-and-English receives 0.75. The result is the weighted sum divided by applicable weight. A percentage is returned only when applicable dimensions total at least 50% of all weights; otherwise the UI says there is insufficient preference information. Equivalent scores sort by stable student profile ID. The API returns at most 20 recommendations after bounded eligibility/candidate reads.

The displayed explanation lists matching dimensions and unknown/flexible dimensions; labels are translated in the web client. This score is a comparison aid, not a scientific prediction or guarantee of compatibility. It never enters eligibility, booking, waitlist, reserve inventory, or room assignment calculations. The weights are code-level demonstration defaults today, not administrator-configurable institutional policy.

Unit coverage is in `tests/roommate-matching.test.ts`; it tests determinism, normalization, insufficient coverage, partial language compatibility, input validation, and NPS arithmetic. It does not establish database query performance or API authorization.
