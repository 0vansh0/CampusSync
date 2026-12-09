# Synthetic student-to-staff-to-admin workflow

This rehearsal uses only `isDemo` student, staff, hostel, counter, and reservation records. The development virtual business clock affects immersion workflows only; authentication/session expiry continues to use wall-clock time. Restore **Use live clock** after the rehearsal.

## Accounts and fixture

- Student: `student0004@campussync.example` (`DEMO-0004`, Phase 1 eligible)
- Staff: `staff03@campussync.example` (assigned to the demonstration girls' hostel Phase 1 counter)
- Admin: use the Administrator quick role preview
- In the localhost Vite development server only, Login's role buttons fill the demo email and local `DEMO_PASSWORD` from `.env`. The Vite dev-only transform does not run for production builds or preview, and the API still verifies the configured password normally. Never use these fixtures in production.

The run recorded booking reference `CS-72930A7BAE81` for Demonstration Girls' Hostel, Ground, Room `0-001`, Bed `B1`. The account's earlier cancelled claim remains in history.

## Rehearsal sequence

1. Sign in as `DEMO-0004` and open **Book accommodation**. Select the Phase 1 released hostel, floor, room and one available bed. Acknowledge the accommodation instructions and confirm the individual reservation. The booking page should then show the student's current reservation and booking reference instead of the bed picker.
2. Open **Digital pass**, reserve an available Phase 1 arrival slot, and issue the QR pass. The pass is synthetic and should not be used for real access.
3. Sign in as `staff03@campussync.example`. On **Check-in desk**, select the Phase 1 GRL demonstration desk, enter the booking reference, review the student and assigned bed, record `Ready` room status, attest identity, and complete check-in.
4. Sign in as Admin and open **Operations centre**. The Phase 1 / all-phase occupancy count should include the new check-in.
5. Set the development clock to `2026-12-19T10:00` in the Immersions development clock. Return to Staff **Turnover**, choose the Phase 1 girls' hostel counter, attest physical vacancy, enter the actual departure time, and confirm checkout.
6. Return to Admin **Operations centre**. In-house occupancy should return to zero and checkout records should increase. Restore **Use live clock** from the Immersions page.

## Rehearsal result (2026-12-05)

- Individual Phase 1 booking: completed through the existing hold-and-confirm API; one bed was reserved for the authenticated student.
- Arrival appointment and digital QR pass: created successfully.
- Staff reference lookup, room readiness, and check-in: completed at the Phase 1 virtual arrival time. The admin Operations centre then showed `1 in-house` and `1` completed check-in.
- Staff checkout: completed at the Phase 1 virtual checkout time. The resident left the live checkout queue; admin Operations showed `0 in-house` and `2` checkout records across the selected scope.
- The Phase 1 preview account was already checked out, so the rehearsal used `DEMO-0004`; its earlier cancelled reservation was preserved.
- The staff action used the existing exact-reference manual fallback. QR issuance was verified in the student page, but QR camera scanning was not verified on a physical device. The application has no offline admission/recovery mode; if service is interrupted, staff must not assume a write succeeded and should re-check server state before retrying.

This runbook is a manual demo procedure, not an automated integration test. Database concurrency, physical device scanning, offline recovery, real identity verification, external notifications, and real institutional records are outside this rehearsal.
