import { describe, expect, it } from 'vitest'
import { cleanOverviewUpdate, formatOverviewDateTime, safeOverviewUpdateBody } from '../apps/web/src/features/student-overview-utils'

describe('student overview display helpers', () => {
  it('formats date and time without repeating the date', () => {
    const formatted = formatOverviewDateTime('2026-12-20T08:30:00.000Z', 'Asia/Kolkata')
    expect(formatted).toMatch(/^20 Dec 2026, /)
    expect(formatted.match(/20 Dec 2026/g)).toHaveLength(1)
    expect(formatted).toMatch(/2:00/)
  })

  it('replaces raw cancellation test tokens with a safe fallback', () => {
    expect(safeOverviewUpdateBody('luywsd', true)).toBe('An earlier booking was cancelled.')
    expect(safeOverviewUpdateBody('Cancellation submitted · luywsd', true)).toBe('An earlier booking was cancelled.')
    expect(safeOverviewUpdateBody('Your bed reservation was cancelled.', true)).toBe('Your bed reservation was cancelled.')
  })

  it('continues removing known malformed demo strings and sanitizing markup', () => {
    expect(cleanOverviewUpdate('twfdvjhs8')).toBe('')
    expect(cleanOverviewUpdate('<b>Room ready</b>\nnow')).toBe('Room ready now')
  })
})
