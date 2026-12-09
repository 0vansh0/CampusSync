# Frontend functional control audit (11I.5 scope)

| Surface/control | Result | Integration/evidence |
|---|---|---|
| Sign-in help | Existing link retained | Links to `/#help`; there is no recovery service or reset route |
| Profile external-channel preferences | Added to profile | Existing authenticated GET/PATCH preference API; does not imply delivery |
| In-app notification channel | Existing | Existing notification interface; unchanged |
| Email/SMS/WhatsApp delivery | Unavailable | No provider adapter registered; preference view states this |
| Browser push | Unavailable | No push subscription or worker push implementation |
| Admin integration health | Added | Admin-only health API and lazy route; runtime authorization test pending |
| Feedback summary and filters | Existing | Existing summary API; scoped phase/hostel UI |
| Feedback comments | Added | Admin API, minimum-sample suppression, paginated text display |
| Feedback exports | Not verified | No export action added absent verified Reports Centre integration |

This inventory is limited to the 11I.5 surfaces. It does not assert all controls across all portals were re-audited.
