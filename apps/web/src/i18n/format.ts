import i18n from './index'

export const localeForLanguage = (language = i18n.resolvedLanguage ?? i18n.language) => language === 'hi' ? 'hi-IN' : 'en-IN'

const supportedDateTimeOptions = new Set<keyof Intl.DateTimeFormatOptions>([
  'localeMatcher', 'weekday', 'era', 'year', 'month', 'day', 'dayPeriod', 'hour', 'minute', 'second',
  'fractionalSecondDigits', 'timeZoneName', 'formatMatcher', 'hour12', 'timeZone', 'year', 'month',
  'day', 'hourCycle', 'dateStyle', 'timeStyle', 'calendar', 'numberingSystem',
])

/** Keep operational instants in the configured campus zone while formatting them for the selected language. */
export function formatLocalizedDate(value: string | Date, options: Intl.DateTimeFormatOptions = {}, timeZone = 'Asia/Kolkata') {
  const date = value instanceof Date ? value : new Date(value)
  if (!Number.isFinite(date.getTime())) return '—'

  // Ignore unknown runtime keys (including stale callers passing `{ option: ... }`)
  // because Intl throws and can otherwise take down the page during render.
  const safeOptions = Object.fromEntries(Object.entries(options ?? {}).filter(([key]) => supportedDateTimeOptions.has(key as keyof Intl.DateTimeFormatOptions))) as Intl.DateTimeFormatOptions
  // `dateStyle`/`timeStyle` cannot be combined with individual date/time fields.
  const usesDateStyle = safeOptions.dateStyle !== undefined || safeOptions.timeStyle !== undefined
  const defaults: Intl.DateTimeFormatOptions = usesDateStyle ? {} : { day: 'numeric', month: 'short', year: 'numeric' }
  const requestedTimeZone = typeof timeZone === 'string' && timeZone.trim() ? timeZone : 'Asia/Kolkata'
  try {
    return new Intl.DateTimeFormat(localeForLanguage(), { ...defaults, ...safeOptions, timeZone: requestedTimeZone }).format(date)
  } catch {
    // A stale/invalid timezone or malformed option value should not crash a page.
    return new Intl.DateTimeFormat(localeForLanguage(), usesDateStyle
      ? { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }
      : { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(date)
  }
}

export function formatLocalizedNumber(value: number, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(localeForLanguage(), options).format(value)
}
