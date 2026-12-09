import { describe, expect, it } from 'vitest'
import { filterOwnedGateOperations, isExpiredResolvedOperation, type GateOperation } from '../apps/web/src/features/immersion/gate-operation-storage.js'

function operation(overrides: Partial<GateOperation> = {}): GateOperation {
  return {
    id: 'user-a:institute-a:idem-1', userId: 'user-a', instituteId: 'institute-a', counterId: 'counter-a', resourceId: 'resource-1',
    idempotencyKey: 'idem-1', type: 'CHECK_IN', status: 'INTERRUPTED', createdAt: '2026-01-01T00:00:00.000Z', updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  }
}

describe('staff offline operation ownership and retention', () => {
  it('returns only records owned by the requested account and institute', () => {
    const records = [operation(), operation({ id: 'user-b:institute-a:idem-2', userId: 'user-b', idempotencyKey: 'idem-2' }), operation({ id: 'user-a:institute-b:idem-3', instituteId: 'institute-b', idempotencyKey: 'idem-3' })]
    expect(filterOwnedGateOperations(records, 'user-a', ['institute-a'], ['counter-a']).map(item => item.idempotencyKey)).toEqual(['idem-1'])
  })

  it('expires only completed records; unresolved recovery references remain available past the normal retention window', () => {
    const cutoff = Date.parse('2026-12-01T00:00:00.000Z')
    expect(isExpiredResolvedOperation(operation({ status: 'RECONCILED' }), cutoff)).toBe(true)
    expect(isExpiredResolvedOperation(operation({ status: 'INTERRUPTED' }), cutoff)).toBe(false)
    expect(isExpiredResolvedOperation(operation({ status: 'REVIEW' }), cutoff)).toBe(false)
  })
})
