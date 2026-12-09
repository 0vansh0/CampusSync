import { useEffect } from 'react'
import { useSession } from '@/services/api'
import i18n, { preferenceForUser } from './index'

/** Keeps browser-local language preference isolated by authenticated account. */
export function LanguagePreferenceSync() {
  const userId = useSession(state => state.session?.user.id ?? null)
  useEffect(() => {
    // Preferences are isolated: a guest choice must not silently become an
    // authenticated user's preference (or leak across account switches).
    const language = preferenceForUser(userId)
    void i18n.changeLanguage(language)
    document.documentElement.lang = language === 'hi' ? 'hi-IN' : 'en'
    document.documentElement.dir = 'ltr'
    document.documentElement.dataset.language = language
  }, [userId])
  return null
}
