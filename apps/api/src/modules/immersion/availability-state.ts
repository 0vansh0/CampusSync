export type StudentBedAvailability = 'AVAILABLE' | 'HELD' | 'BOOKED' | 'MAINTENANCE' | 'PROTECTED' | 'UNAVAILABLE'

export function studentBedAvailability(input: { claim?: 'HELD' | 'BOOKED'; operational: boolean; conflict: string | null }): { status: StudentBedAvailability; restriction: string | null } {
  if (input.claim === 'HELD') return { status: 'HELD', restriction: 'A temporary hold is active' }
  if (input.claim === 'BOOKED') return { status: 'BOOKED', restriction: 'A confirmed reservation exists' }
  if (!input.operational) return { status: 'UNAVAILABLE', restriction: 'Bed or hostel inventory is not operational' }
  const conflict = input.conflict?.toLowerCase() ?? ''
  if (conflict.includes('maintenance') || conflict.includes('scheduled restriction')) return { status: 'MAINTENANCE', restriction: 'Scheduled maintenance overlaps this stay' }
  if (conflict.includes('protected')) return { status: 'PROTECTED', restriction: 'This bed is protected inventory' }
  if (input.conflict) return { status: 'UNAVAILABLE', restriction: 'This bed is not available for this stay' }
  return { status: 'AVAILABLE', restriction: null }
}
