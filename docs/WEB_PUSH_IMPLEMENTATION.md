# Browser Push Implementation Status

The service worker handles `push` and `notificationclick`. It bounds title/body lengths, accepts only same-origin app paths, rejects API paths and external URLs, displays a generic safe icon, and opens/focuses an application window. Existing unit tests cover external destination rejection and same-origin route opening.

This is **not end-to-end web push**. The application has no push subscription registration/ownership API or persistence model, no VAPID/provider configuration, no permission-consent workflow, and no configured QA delivery provider. QA external delivery is disabled. No browser permission was requested and no actual message was delivered. Notification preferences accurately label browser push “Not configured” and say CampusSync will not request permission. Keep that unavailable state until server ownership, explicit consent, provider setup and delivery are implemented and tested.
