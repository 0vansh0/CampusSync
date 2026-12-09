export type GateOperation = {
  id: string
  userId: string
  instituteId: string
  counterId: string
  resourceId: string
  idempotencyKey: string
  type: 'CHECK_IN' | 'CHECK_OUT' | 'KEY_ISSUE' | 'KEY_RETURN'
  status: 'INTERRUPTED' | 'RECONCILED' | 'REVIEW'
  createdAt: string
  updatedAt: string
  result?: string
}

export function filterOwnedGateOperations(records: GateOperation[], userId: string, instituteIds: string | string[], counterIds: string[]) {
  const allowedInstitutes = new Set(Array.isArray(instituteIds) ? instituteIds : [instituteIds])
  const allowedCounters = new Set(counterIds)
  return records.filter(item => item.userId === userId && allowedInstitutes.has(item.instituteId) && allowedCounters.has(item.counterId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
}

export function isExpiredResolvedOperation(item: GateOperation, cutoff: number) {
  return item.status === 'RECONCILED' && Date.parse(item.updatedAt) < cutoff
}
