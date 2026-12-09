import { describe, expect, it } from 'vitest'
import { resolvePageTitle } from '../apps/web/src/routes/metadata'

describe('route metadata', () => {
  it('keeps booking views distinct when deriving page titles', () => {
    expect(resolvePageTitle('student', '/student/bookings')).toBe('My booking')
    expect(resolvePageTitle('student', '/student/bookings', '?view=bookings')).toBe('My booking')
    expect(resolvePageTitle('student', '/student/bookings', '?view=passes')).toBe('Digital pass')
    expect(resolvePageTitle('student', '/student/bookings', '?view=arrival')).toBe('Arrival and departure')
    expect(resolvePageTitle('student', '/student/bookings', '?view=history')).toBe('Booking history')
    expect(resolvePageTitle('student', '/student/stay/pass')).toBe('Digital pass')
    expect(resolvePageTitle('student', '/student/accommodation/hostel-id')).toBe('Book accommodation')
  })

  it('resolves immersion and inventory subsections before their parent paths', () => {
    expect(resolvePageTitle('admin', '/admin/immersions/demo/phases')).toBe('Phases')
    expect(resolvePageTitle('admin', '/admin/hostels/generate')).toBe('Generate rooms')
    expect(resolvePageTitle('admin', '/admin/hostels/maintenance')).toBe('Maintenance')
  })

  it('names the gate workspace and its reconciliation queue distinctly', () => {
    expect(resolvePageTitle('staff', '/staff/gate')).toBe('Gate operations')
    expect(resolvePageTitle('staff', '/staff/gate/queue')).toBe('Synchronization queue')
  })

  it('keeps public section titles tied to the active hash', () => {
    expect(resolvePageTitle('public', '/', '', '#schedule')).toBe('Schedule')
    expect(resolvePageTitle('public', '/', '', '#hostels')).toBe('Hostels')
    expect(resolvePageTitle('public', '/')).toBe('CampusSync')
  })
})
