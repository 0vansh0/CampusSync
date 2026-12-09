import { describe, expect, it } from 'vitest'
import { createStudentCalendar } from '../apps/web/src/features/immersion/student-calendar'

describe('student calendar export', () => {
  it('writes stable UTC event records and escapes iCalendar text', () => {
    const result = createStudentCalendar([{ id: 'booking-1-arrival', title: 'IIT Patna, Phase 2; Arrival', description: 'Room 205\nCheck in safely', startsAt: '2026-12-20T08:30:00.000Z', endsAt: '2026-12-20T09:00:00.000Z' }], new Date('2026-01-01T00:00:00.000Z'))
    expect(result).toContain('UID:booking-1-arrival@campussync.example')
    expect(result).toContain('DTSTART:20261220T083000Z')
    expect(result).toContain('SUMMARY:IIT Patna\\, Phase 2\\; Arrival')
    expect(result).toContain('DESCRIPTION:Room 205\\nCheck in safely')
    expect(result.endsWith('END:VCALENDAR\r\n')).toBe(true)
  })

  it('rejects invalid event timestamps rather than producing a corrupt calendar', () => {
    expect(() => createStudentCalendar([{ id: 'bad', title: 'Invalid', description: '', startsAt: 'invalid', endsAt: '2026-12-20T09:00:00Z' }])).toThrow('Calendar event date is invalid.')
  })
})
