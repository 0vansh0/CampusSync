import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'
import { resources } from './resources'

export type Language = 'en' | 'hi'
export const guestLanguageKey = 'campussync.language.guest.v1'
export const userLanguageKey = (userId: string) => `campussync.language.user.${encodeURIComponent(userId)}.v1`
export function validLanguage(value: string | null | undefined): value is Language { return value === 'en' || value === 'hi' }

export function readPreference(key: string): string | null {
  try { return typeof localStorage === 'undefined' ? null : localStorage.getItem(key) } catch { return null }
}
export function writePreference(key: string, value: Language) {
  try { if (typeof localStorage !== 'undefined') localStorage.setItem(key, value) } catch { /* Storage can be disabled; current-session switching still works. */ }
}
export function preferenceForUser(userId: string | null, read: (key: string) => string | null = readPreference): Language {
  const stored = read(userId ? userLanguageKey(userId) : guestLanguageKey)
  return validLanguage(stored) ? stored : 'en'
}

void i18n.use(initReactI18next).init({
  resources,
  lng: validLanguage(readPreference(guestLanguageKey)) ? readPreference(guestLanguageKey)! : 'en',
  fallbackLng: 'en',
  supportedLngs: ['en', 'hi'],
  defaultNS: 'translation',
  interpolation: { escapeValue: false },
  returnEmptyString: false,
  saveMissing: import.meta.env.DEV,
  missingKeyHandler: import.meta.env.DEV ? (_languages, _namespace, key) => console.warn(`[i18n] Missing translation: ${key}`) : undefined,
})

i18n.on('languageChanged', language => {
  if (typeof document !== 'undefined') {
    document.documentElement.lang = validLanguage(language) ? (language === 'hi' ? 'hi-IN' : 'en') : 'en'
    document.documentElement.dir = 'ltr'
    document.documentElement.dataset.language = validLanguage(language) ? language : 'en'
  }
})

export default i18n
