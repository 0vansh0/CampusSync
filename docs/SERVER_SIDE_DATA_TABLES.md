# Server-side administrative tables audit

Several large lists already use server-side pagination (including students, bookings, audit log and support tickets). The admin accommodation-request list is a verified exception: each of waitlist, room changes and swaps uses `findMany(...take: 500)` and returns arrays without total/page metadata. This is a hard cap, not correct server pagination; records beyond the cap are not navigable. It remains **PARTIALLY IMPLEMENTED** and is a release-quality defect for large datasets.

The shared table components provide paged query patterns, but coverage of every requested dataset (delivery records, background jobs, keys, checkouts, claims and operational histories) was not demonstrated. Sorting/filtering behavior must be checked endpoint by endpoint; browser pagination cannot substitute for server filtering.
