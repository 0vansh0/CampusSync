import { describe, expect, it } from 'vitest'
import { canTransitionHousekeeping, intervalsOverlap } from '../apps/api/src/modules/immersion/checkout-rules.js'

describe('checkout and turnover invariants', () => {
  it('uses half-open intervals so adjacent phases do not conflict', () => {
    const start = new Date('2026-12-19T04:30:00.000Z')
    const end = new Date('2026-12-20T08:30:00.000Z')
    expect(intervalsOverlap(start, end, end, new Date('2026-12-29T04:30:00.000Z'))).toBe(false)
    expect(intervalsOverlap(start, end, new Date('2026-12-19T20:00:00.000Z'), new Date('2026-12-20T12:00:00.000Z'))).toBe(true)
  })
  it('allows cleaning submission only from active work and inspection approval only from submitted', () => {
    expect(canTransitionHousekeeping('IN_PROGRESS','SUBMITTED')).toBe(true)
    expect(canTransitionHousekeeping('SUBMITTED','COMPLETED')).toBe(true)
    expect(canTransitionHousekeeping('PENDING','COMPLETED')).toBe(false)
    expect(canTransitionHousekeeping('COMPLETED','IN_PROGRESS')).toBe(false)
  })
})
