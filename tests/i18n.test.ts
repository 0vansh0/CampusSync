import { describe, expect, it } from 'vitest'
import { resources } from '../apps/web/src/i18n/resources'
import { formatLocalizedDate, localeForLanguage } from '../apps/web/src/i18n/format'
import { guestLanguageKey, preferenceForUser, userLanguageKey } from '../apps/web/src/i18n/index'

function leaves(value: unknown, prefix = ''): Array<[string, unknown]> {
  if (value === null || typeof value !== 'object') return [[prefix, value]]
  return Object.entries(value).flatMap(([key, child]) => leaves(child, prefix ? `${prefix}.${key}` : key))
}

describe('English and Hindi resources', () => {
  it('provide the same non-empty keys in both supported languages', () => {
    const english = leaves(resources.en.translation).sort(([a], [b]) => a.localeCompare(b))
    const hindi = leaves(resources.hi.translation).sort(([a], [b]) => a.localeCompare(b))
    expect(hindi.map(([key]) => key)).toEqual(english.map(([key]) => key))
    for (const [, value] of [...english, ...hindi]) expect(typeof value === 'string' && value.trim().length > 0).toBe(true)
  })

  it('chooses Hindi and English locale formatting without changing the campus time zone', () => {
    expect(localeForLanguage('hi')).toBe('hi-IN')
    expect(localeForLanguage('en')).toBe('en-IN')
  })

  it('formats dateStyle and timeStyle without combining incompatible individual date fields', () => {
    const value = '2026-12-20T08:30:00.000Z'
    expect(() => formatLocalizedDate(value, { dateStyle: 'medium', timeStyle: 'short' }, 'Asia/Kolkata')).not.toThrow()
    expect(formatLocalizedDate(value, { dateStyle: 'medium', timeStyle: 'short' }, 'Asia/Kolkata')).toContain('20')
    expect(() => formatLocalizedDate(value, {}, 'Asia/Kolkata')).not.toThrow()
  })

  it('ignores unsupported runtime date options and safely falls back for invalid timezones', () => {
    const value = '2026-12-20T08:30:00.000Z'
    expect(() => formatLocalizedDate(value, { option: 'invalid' } as Intl.DateTimeFormatOptions, 'Invalid/Zone')).not.toThrow()
    expect(formatLocalizedDate('not-a-date')).toBe('—')
  })

  it('isolates guest language from account preferences and other signed-in accounts', () => {
    const values = new Map([[guestLanguageKey, 'hi'], [userLanguageKey('student-a'), 'en'], [userLanguageKey('student-b'), 'hi']])
    const read = (key: string) => values.get(key) ?? null
    expect(preferenceForUser(null, read)).toBe('hi')
    expect(preferenceForUser('student-a', read)).toBe('en')
    expect(preferenceForUser('student-b', read)).toBe('hi')
    expect(preferenceForUser('new-account', read)).toBe('en')
  })
})
