import type { SupportTicketStatus } from '@prisma/client'

const transitions: Record<SupportTicketStatus, readonly SupportTicketStatus[]> = {
  OPEN: ['ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_STUDENT', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ASSIGNED: ['IN_PROGRESS', 'WAITING_FOR_STUDENT', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  IN_PROGRESS: ['WAITING_FOR_STUDENT', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  WAITING_FOR_STUDENT: ['IN_PROGRESS', 'ESCALATED', 'RESOLVED', 'CLOSED'],
  ESCALATED: ['IN_PROGRESS', 'WAITING_FOR_STUDENT', 'RESOLVED', 'CLOSED'],
  RESOLVED: ['CLOSED', 'REOPENED'],
  CLOSED: ['REOPENED'],
  REOPENED: ['ASSIGNED', 'IN_PROGRESS', 'WAITING_FOR_STUDENT', 'ESCALATED', 'RESOLVED'],
}

export function canMoveSupportTicket(from: SupportTicketStatus, to: SupportTicketStatus) {
  return transitions[from].includes(to)
}
