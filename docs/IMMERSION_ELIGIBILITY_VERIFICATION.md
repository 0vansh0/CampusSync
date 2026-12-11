# Immersion Eligibility Verification — Milestone 12B

## Database configuration observed

A read-only Prisma query against the QA database confirmed published event `December 2026 Campus Immersion` with:

| Phase | Start / check-in opens (IST) | End / checkout deadline (IST) | Turnover setting |
|---|---|---|---:|
| Phase 1 | 10 Dec 2026, 2:00 PM | 19 Dec 2026, 10:00 AM | 1,680 minutes |
| Phase 2 | 20 Dec 2026, 2:00 PM | 29 Dec 2026, 10:00 AM | 1,680 minutes |

The intervals are half-open and the configured gap is 28 hours. No official booking deadline is inferred. The stored eligibility JSON contains synthetic codes `DEMO-BSMS`, `DEMO-BS`, `DEMO-BSC`, `DEMO-BBA`, and `DEMO-BBA-MBA`, with the requested semester/specialization sets and verified/active requirements. This is synthetic test configuration, not proof that real institutional programmes are mapped correctly.

## Runtime evidence

The 13/13 guarded immersion API suite passed, including server-side eligibility, booking windows, incompatible category/pool behavior, and phase release conflict scenarios. It did not run all supplied rules through individual browser accounts, ambiguity/overlap/missing-rule matrices, or a real enrollment cohort audit. No frontend fallback assignment was used in the tested API cases.

## Configuration concern

The queried phase JSON also had `groupsEnabled: true`. Collective proposals, holds and confirmation endpoints are tested as HTTP 410 and individual roommate bookings remain separate; nevertheless, this legacy flag permits historical group-coordination endpoints and needs explicit policy review before simulation. No collective booking was performed.

Status: exact test schedule and stored rule JSON **VERIFIED**; complete student-by-student eligibility assignment and all rule edge cases **NOT VERIFIED**.
