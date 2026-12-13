# Assistant Role and Permission Matrix

Effective role comes only from the authenticated server-side session. The client can choose a display language but cannot select a role, identity, institute, or tool.

| Tool | Student | Staff | Admin | Scope and status |
| --- | --- | --- | --- | --- |
| `getMyProfile` | Yes | No | No | `StudentProfile.userId` equals authenticated user ID; selected academic summary only. |
| `getMyBooking` | Yes | No | No | Own linked student profile; bounded to five recent/current records; expired holds omitted without mutating them. |
| `getMyDigitalPassStatus` | Yes | No | No | Own confirmed booking and pass metadata; no raw QR credential; explicitly not admission authority. |
| `getEligibleAccommodation` | Yes | No | No | Canonical phase eligibility and availability services for the authenticated student. |
| `getAssignedArrivals` | No | Yes | No | Active arrival-counter assignments with current `canVerify`; counts only in assigned phase/hostel scopes. |
| `getRoomReadiness` | No | Yes | No | Active assignment with current readiness permission; exact assigned phase/hostel pairs. |
| `getTurnoverSchedule` | No | Yes | No | Current assigned hostel and phase assignments; phase dates only because `TurnoverTask` has no Prisma `Room` relation for safely filtering task detail by hostel. |
| `getImmersionSummary` | No | No | Yes | Fails closed: no explicit administrator institute scope is present in the current authorization model. |
| `getInventorySummary` | No | No | Yes | Fails closed for the same missing institute-scope reason. |
| `getPendingApprovals` | No | No | Yes | Fails closed for the same missing institute-scope reason. |
| `searchApprovedPolicies` | Yes | Yes | Yes | Empty approved knowledge source; returns an unavailable notice. |

Admin tools are currently placeholders only: they return the authorization-policy unavailable response without querying operational data because neither `Identity` nor an admin-to-institute assignment supplies a verified institute scope. Existing `/api/admin/overview` is role-authenticated but accepts arbitrary event IDs and does not derive institute scope from the admin identity; it is not safe to reuse as Copilot authority. Do not add institute IDs from the client as a workaround.

Tools are read-only. The role allowlist is enforced in the execution function, independently of intent matching and UI text. This matrix documents application code and unit-test evidence; it is not a substitute for authenticated PostgreSQL authorization tests. AUTHZ-01 remains unchanged and open. Administrator Copilot analytics and admin-owned assistant conversations remain unavailable pending an approved, verified scope model.
