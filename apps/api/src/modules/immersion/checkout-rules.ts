export function intervalsOverlap(startA: Date, endA: Date, startB: Date, endB: Date) {
  return startA.getTime() < endB.getTime() && startB.getTime() < endA.getTime()
}

const housekeepingTransitions: Record<string, string[]> = {
  PENDING: ['ASSIGNED','BLOCKED'],
  ASSIGNED: ['IN_PROGRESS','BLOCKED'],
  IN_PROGRESS: ['PAUSED','SUBMITTED','BLOCKED'],
  PAUSED: ['IN_PROGRESS','BLOCKED'],
  SUBMITTED: ['COMPLETED','INSPECTION_FAILED'],
  INSPECTION_FAILED: ['ASSIGNED','BLOCKED'],
  COMPLETED: [],
  BLOCKED: [],
}
export function canTransitionHousekeeping(from: string, to: string) {
  return housekeepingTransitions[from]?.includes(to) ?? false
}
