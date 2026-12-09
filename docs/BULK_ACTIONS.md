# Bulk actions

Existing inventory generation/import operations have preview/validation and idempotency protections in their inventory domain services. Student imports also have a preview/commit workflow. These are specialized operations, not a general administrative bulk-job engine.

This milestone does not add durable jobs, target snapshots, progress/retry endpoints, permission revalidation during job execution, or general bulk verification/assignment/notification operations. No new bulk database mutation is exposed. Inventory and student-import workflows must continue using their domain services; do not replace them with direct row updates.

