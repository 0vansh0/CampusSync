import type { Role } from '@campussync/shared'

const totals: Record<Role, number> = { STUDENT: 0, ADMIN: 0, STAFF: 0 }

/** Counts requests only; never stores prompts, account IDs, or tool results. */
export function recordAssistantUsage(role: Role) {
  totals[role] += 1
}

export function assistantUsageSnapshot(): Readonly<Record<Role, number>> {
  return { ...totals }
}
