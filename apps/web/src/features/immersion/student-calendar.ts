export type StudentCalendarEvent = { id: string; title: string; description: string; startsAt: string; endsAt: string }

function escapeIcs(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;')
}

function utcStamp(value: string): string {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) throw new Error('Calendar event date is invalid.')
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z')
}

export function createStudentCalendar(events: StudentCalendarEvent[], now = new Date()): string {
  const stamp = utcStamp(now.toISOString())
  const records = events.map(event => [
    'BEGIN:VEVENT',
    `UID:${escapeIcs(event.id)}@campussync.example`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${utcStamp(event.startsAt)}`,
    `DTEND:${utcStamp(event.endsAt)}`,
    `SUMMARY:${escapeIcs(event.title)}`,
    `DESCRIPTION:${escapeIcs(event.description)}`,
    'END:VEVENT',
  ].join('\r\n'))
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//CampusSync//Student Stay//EN','CALSCALE:GREGORIAN','METHOD:PUBLISH',...records,'END:VCALENDAR',''].join('\r\n')
}
