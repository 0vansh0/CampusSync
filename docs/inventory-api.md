# Inventory API

All routes below are relative to `/api/inventory`. Send the signed-in account's bearer access token in the Authorization header. ADMIN can access all inventory routes. STAFF can read records, statistics, and maintenance history for the assigned hostel and receives a 404 for out-of-scope details. Student accounts receive 403. Staff responses omit room and bed notes.

## Resource endpoints

Use `hostels`, `blocks`, `floors`, `rooms`, or `beds` in place of `{resource}`.

| Method | Path | Access | Behaviour |
| --- | --- | --- | --- |
| GET | `/{resource}` | Admin, assigned staff | Returns `{ items, total, page, limit }` with saved and effective states |
| GET | `/{resource}/:id` | Admin, assigned staff | Returns a record and its effective state. Admin also receives the number of affected protected beds |
| POST | `/{resource}` | Admin | Creates a record and returns 201 |
| PATCH | `/{resource}/:id` | Admin | Updates editable fields. Parent references stay fixed |
| DELETE | `/{resource}/:id` | Admin | Safely archives the record or retires the bed. Optional JSON body `{ "acknowledgeProtected": true }` |
| GET | `/institutes` | Admin | Returns institutes for inventory setup |
| GET | `/stats` | Admin, assigned staff | Returns physical totals and hostel, room-capacity and category distributions. Optional `instituteId` or `hostelId` |

List query parameters include `page` (default 1), `limit` (default 25, maximum 100), `q`, `status`, and `sort` (`name`, `newest`, or `oldest`). Filter hostels by `instituteId`. Scope descendants by `hostelId`, and floors/rooms/beds by `blockId`. Use `blockId=unblocked` for floors with no block. Rooms and beds can be filtered by `floorId` and `roomId`. Rooms also support `capacity` and `effective`. Use `current=true` on bed lists to exclude retired beds. Saved statuses and effective statuses are separate fields.

| Resource | Create fields | Additional editable fields |
| --- | --- | --- |
| Hostels | `instituteId`, `name`, `code`, `audience` | `description`, `location`, `coverImage` (HTTPS), `facilities`, `contact`, `status` |
| Blocks | `hostelId`, `name`, `code` | `status` |
| Floors | `hostelId`, nullable `blockId`, `label`, `level` | `status` |
| Rooms | `floorId`, `number`, `capacity` | `wing`, `type`, `facilities`, `accessibility`, `photos` (HTTPS), `notes`, `status`, `bedLabels` for new beds, `retireBedIds` for an explicit reduction |
| Beds | `roomId`, `label` | `notes`, `status` |

Room capacity ranges from 1 to 32. A new room generates the specified number of physical beds. Creating a bed increases its room's capacity. Retiring a bed reduces capacity. The last physical bed is retained when a room is archived.

Hostel statuses are `ACTIVE`, `TEMPORARILY_CLOSED`, `MAINTENANCE`, and `ARCHIVED`. Use `BLOCKED` for a saved restriction on descendant records. Beds use `ACTIVE`, `MAINTENANCE`, `BLOCKED`, or `RETIRED`. Send `acknowledgeProtected: true` only after reviewing any protected-bed impact.

## Bulk operations

Admin only. The API accepts confirmation keys formatted as UUIDs. Pass the same key, input and preview token to retry a confirmation.

| Method | Path | Payload or response |
| --- | --- | --- |
| POST | `/generator/preview` | `{ hostelId, floors }`. Each floor has `blockId` or null, `label`, `level`, `prefix`, `suffix`, `start`, `digits`, `count`, `capacities`, and optional `bedLabels` |
| POST | `/generator/confirm` | `{ input, token, key }` from the generator preview |
| GET | `/generator/progress/:key` | Current stage and staged bed count for the administrator's operation |
| POST | `/imports/file` | Raw CSV or XLSX body, content type `text/csv` or `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`. Returns source headers and row-addressed cells |
| GET | `/imports/template/:format` | Downloads the `csv` or `xlsx` template |
| POST | `/imports/preview` | `{ instituteId, mode, rows }`, with mode `CREATE`, `SKIP`, or `UPDATE` |
| POST | `/imports/confirm` | `{ input, token, key }` from an import preview |
| GET | `/imports/progress/:key` | Current stage and staged bed count for the administrator's operation |
| POST | `/imports/errors` | Accepts preview `issues` as an array of `{ line, message }` and exports formula-safe CSV |
| GET | `/imports/history` | Paginated committed imports and result counts |

A mapped import row contains `line`, `hostelCode`, `hostelName`, optional `blockCode`, `floorLabel`, optional `level`, `roomNumber`, `capacity`, `roomType`, `status`, and optional `bedLabels`. A preview returns `token`, `summary`, `issues`, and planned rows. Confirmation returns 201 with `id` and `summary`; an identical replay returns 200.

## Maintenance and audit

| Method | Path | Access | Behaviour |
| --- | --- | --- | --- |
| GET | `/maintenance` | Admin, assigned staff | Paginated restrictions with optional `hostelId` |
| POST | `/maintenance` | Admin | Accepts `kind`, `targetId`, `state` (`BLOCKED` or `MAINTENANCE`), `reason`, ISO 8601 `startsAt`, nullable `endsAt`, and optional `acknowledgeProtected` |
| DELETE | `/maintenance/:id` | Admin | Cancels a restriction and retains its history |
| GET | `/activity` | Admin | Paginated mutation information and optional `hostelId` filter |

Errors follow the existing `{ error: { code, message } }` format. Common statuses are 400 for invalid fields and files, 401 for missing sessions, 403 for role restrictions, 404 for missing or out-of-scope targets, 409 for conflicts and stale previews, 413 for oversized uploads, 415 for compressed HTTP request bodies, and 429 for rate-limited operations.
