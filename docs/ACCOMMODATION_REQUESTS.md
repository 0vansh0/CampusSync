# Accommodation requests centre

## Student routes

`/student/requests` provides waitlist preferences/offers, room-change request submission and tracking, swap invitation creation/preview/consent, and request timelines. It is linked within the existing My Stay secondary navigation and does not add a primary navigation section. The UI refreshes request and immersion queries after mutations.

All student endpoints derive the actor from the authenticated session. Booking ownership, student profile, eligibility, phase, category, offer ownership and invitation validity are checked in the service layer. Invitation tokens are only sent to the intended share-link recipient; student contact information is not exposed in lookups.

## Administrator route

`/admin/accommodation-requests` has phase, request-type, status, category, search and hostel-preference filters; database counts; queue priority/closure actions; offer-next; room-change proposal/review/execute actions; and consent-aware room-swap decisions. Mutations require the existing administrator route permission and write reasons/history.

## Notifications

The existing in-app `Notification` table is used for request submission, proposed alternatives, offer lifecycle, consent, decisions and completion. This milestone does not claim that external email, SMS or WhatsApp providers are configured or that messages were delivered.

## Browser verification

Typechecking and production compilation cover route and component integration. No authenticated end-to-end browser run or screenshots were captured in this environment; the request workflows are not described as browser-verified.
