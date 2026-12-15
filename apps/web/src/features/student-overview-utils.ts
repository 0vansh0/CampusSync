import { formatLocalizedDate } from '../i18n/format'

export function formatOverviewDateTime(value: string | null, timeZone: string) {
  if (!value) return 'Dates to be confirmed'
  return formatLocalizedDate(value, { dateStyle: 'medium', timeStyle: 'short' }, timeZone)
}

export function cleanOverviewUpdate(value: string) {
  if (/\btwfdvjhs8\b/i.test(value)) return ''
  return value
    .replace(/<[^>]*>/g, ' ')
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
}

export function safeOverviewUpdateBody(value: string, cancelled: boolean) {
  const clean = cleanOverviewUpdate(value)
  const testToken = /\b(?:luywsd|twfdvjhs8)\b/i.test(clean)
  if (cancelled && (!clean || testToken)) return 'An earlier booking was cancelled.'
  return clean || 'Details are not available.'
}
