# Global search architecture

## Implemented

`GET /api/admin/search?q=…` is registered behind authenticated administrator authorization in the workspace router. It accepts 2–80 trimmed characters and returns a maximum of five results per queried resource. Prisma queries run on PostgreSQL and select only short display metadata. The command palette debounces input, cancels stale queries through TanStack Query's `AbortSignal`, scopes its cache to the authenticated user, groups results and supports keyboard navigation and mobile button access.

Search includes students, reservations, hostels, rooms, beds, managed immersions/phases, non-confidential support tickets, maintenance tasks linked to non-confidential tickets, departments, staff, accommodation changes/swaps and waitlist entries. Private email, student academic data, support messages, attachments and invitation secrets are not returned. Search results re-enter existing protected admin routes; route/API authorization remains authoritative.

## Limits and security boundary

The current identity schema has an ADMIN role but no administrator institute scope or resource permission model. Therefore search is restricted to ADMIN accounts, but institute-level separation between administrators is not expressible in the current architecture. This must be addressed before multi-institute production deployment. Some existing destination screens do not consume the selected record query parameter; opening a result may land on its module rather than selecting the exact record. Queries use bounded partial matching and existing indexes; no trigram indexes or dedicated search engine were added, and query latency was not benchmarked.

