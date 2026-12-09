# Student Digital Pass route

The existing booking/pass screen is directly available at `/student/stay/pass`. Older `/student/bookings?view=passes` links remain supported. Student account navigation, profile access and booking success now point to the stable route.

The route reuses existing authenticated booking and pass APIs. It does not synthesize a QR credential; issuing, retrieving and PDF generation remain backend-owned. The view filters to confirmed bookings and reports the empty state when no confirmed stay is available. The existing QR is rendered on a light surface for readability.

Production-preview direct authenticated navigation, PDF download and pass revocation lifecycle were not verified in this checkpoint because the local API/session service was unavailable. No offline-pass storage behavior changed.
