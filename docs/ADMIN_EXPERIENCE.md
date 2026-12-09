# Administration experience audit (Milestone 11I.4)

## Current implementation

The administration portal is route-split and contains an immersion command centre, booking management, academic/student management, hostel inventory, arrival configuration, support, accommodation requests and audit views. The existing overview reads the workspace overview API; booking and directory lists use existing paginated APIs. The search UI is debounced and keyboard-operable.

## Corrections made

Global search now links student results to `/admin/students/:id`, bookings to the selected event and exact booking ID, hostels to their detail route, rooms/beds to their hostel-scoped detail route, support cases to an opened ticket, and room-change/swap results to a filtered request record. Booking and request endpoints validate IDs through their existing schemas and authorization paths.

## Remaining gaps

The overview does not establish every requested operational measure (including predicted attendance, emergency requests and SLA state) as a distinct authoritative metric. Capacity controls are phase/hostel scoped only. No end-to-end authenticated administrator browser session was available. The integration suite refused to connect because the configured database name is not a seeded `_qa` or `_test` target; runtime data correctness and direct-route authorization remain unverified.

## Classification

- Core admin portal and existing operations: **IMPLEMENTED BUT NOT VERIFIED** for authenticated runtime.
- Search destinations fixed in source: **IMPLEMENTED BUT NOT VERIFIED**.
- Full 11I.4 administrative analytics and workflows: **PARTIALLY IMPLEMENTED**.
