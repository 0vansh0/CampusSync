# Waitlist architecture

## Scope and data flow

The waitlist extends the existing `BookingWaitlistEntry` and canonical `StudentBooking` reservation engine. It does not make a second inventory ledger. Each entry is scoped to one student, immersion event, phase and accommodation category. Preferences are stored as JSON and validated against phase-released inventory before use.

`WaitlistOffer` points to one exact bed and one canonical individual booking hold. The hold prevents another booking from taking the bed while the offer is valid. Active offer uniqueness is scoped to `(phaseId, bedId)` so independent non-overlapping phases are not blocked. `WaitlistEntryHistory` records transitions. Offer creation, notifications and scheduled expiry/reminder jobs are persisted as part of the same database work as the hold.

## State model

Entry states are `WAITING`, `OFFER_PENDING`, `OFFER_ACCEPTED`, `OFFER_DECLINED`, `OFFER_EXPIRED`, `ALLOCATED`, `CANCELLED`, `INELIGIBLE` and `CLOSED`. Offer states are `PENDING`, `ACCEPTED`, `DECLINED`, `EXPIRED` and `CANCELLED`. Only the owning student can leave or respond to their offer; eligibility and ownership are rechecked on every consequential action.

On acceptance, the backend checks the server expiry, offer owner, canonical hold, phase eligibility, attendance and inventory again, then confirms the individual booking and updates the pass and notifications. Acceptance is guarded against repeat execution. Decline, cancellation and expiry release the canonical hold and can start the next compatible offer.

## Triggers and recovery

Allocation is evaluated after cancellation, hold expiry, waitlist offer decline/expiry, newly released inventory, maintenance clearance and selected room-change events. Scheduled expiration is server-side and is safe to retry through guarded status transitions. External email/SMS/WhatsApp are not treated as delivery guarantees; in-app notifications remain the baseline.

## Limitations

Queue position is not displayed because preferences and categories mean a single numeric position could mislead. Room-change proposals do not hold a second bed; execution revalidates availability and preserves the original if the replacement is no longer available. A production-like concurrency test is still required before relying on capacity claims.
