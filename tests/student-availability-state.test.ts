import { describe, expect, it } from 'vitest'
import { studentBedAvailability } from '../apps/api/src/modules/immersion/availability-state'

describe('student-facing canonical bed state mapping', () => {
  it('prioritizes active holds and confirmed reservations', () => {
    expect(studentBedAvailability({ claim: 'HELD', operational: true, conflict: null }).status).toBe('HELD')
    expect(studentBedAvailability({ claim: 'BOOKED', operational: true, conflict: null }).status).toBe('BOOKED')
  })

  it('maps maintenance, protected inventory, other restrictions and available inventory explicitly', () => {
    expect(studentBedAvailability({ operational: true, conflict: 'Scheduled restriction overlaps this phase' }).status).toBe('MAINTENANCE')
    expect(studentBedAvailability({ operational: true, conflict: 'Bed has protected occupancy' }).status).toBe('PROTECTED')
    expect(studentBedAvailability({ operational: true, conflict: 'Another phase release overlaps this phase' }).status).toBe('UNAVAILABLE')
    expect(studentBedAvailability({ operational: false, conflict: null }).status).toBe('UNAVAILABLE')
    expect(studentBedAvailability({ operational: true, conflict: null })).toEqual({ status: 'AVAILABLE', restriction: null })
  })
})
