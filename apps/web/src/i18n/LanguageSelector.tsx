import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/services/api'
import i18n, { guestLanguageKey, userLanguageKey, writePreference, type Language } from './index'

export function LanguageSelector({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation()
  const userId = useSession(state => state.session?.user.id ?? null)
  const [language, setLanguage] = useState<Language>(i18n.resolvedLanguage === 'hi' ? 'hi' : 'en')
  useEffect(() => {
    const update = (value: string) => setLanguage(value === 'hi' ? 'hi' : 'en')
    i18n.on('languageChanged', update)
    return () => { i18n.off('languageChanged', update) }
  }, [])
  const change = (next: Language) => {
    writePreference(userId ? userLanguageKey(userId) : guestLanguageKey, next)
    void i18n.changeLanguage(next)
  }
  return <div className={`inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 ${compact ? '' : 'shadow-sm'}`} role="group" aria-label={t('language.label')}>
    {(['en', 'hi'] as const).map(value => <button key={value} type="button" lang={value === 'hi' ? 'hi-IN' : 'en'} aria-pressed={language === value} onClick={() => change(value)} className={`min-h-9 rounded-full px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D63DC] ${language === value ? 'bg-[#052C65] text-white' : 'text-slate-700 hover:bg-slate-100'}`}>{value === 'en' ? t('language.english') : t('language.hindi')}</button>)}
  </div>
}
