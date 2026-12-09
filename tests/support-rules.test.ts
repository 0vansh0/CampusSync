import { describe, expect, it } from 'vitest'
import { canMoveSupportTicket } from '../apps/api/src/modules/support-rules.js'
import type { SupportTicketStatus } from '@prisma/client'

describe('support ticket lifecycle', () => {
  it('allows supported forward transitions', () => {
    const transitions: Array<[SupportTicketStatus, SupportTicketStatus]> = [
      ['OPEN','ASSIGNED'], ['ASSIGNED','IN_PROGRESS'], ['IN_PROGRESS','WAITING_FOR_STUDENT'],
      ['WAITING_FOR_STUDENT','IN_PROGRESS'], ['IN_PROGRESS','ESCALATED'], ['ESCALATED','RESOLVED'],
      ['RESOLVED','CLOSED'], ['CLOSED','REOPENED'], ['REOPENED','IN_PROGRESS'],
    ]
    for (const [from,to] of transitions) expect(canMoveSupportTicket(from,to)).toBe(true)
  })

  it('rejects invalid and same-state transitions', () => {
    expect(canMoveSupportTicket('OPEN','OPEN')).toBe(false)
    expect(canMoveSupportTicket('CLOSED','RESOLVED')).toBe(false)
    expect(canMoveSupportTicket('RESOLVED','ASSIGNED')).toBe(false)
  })
})
