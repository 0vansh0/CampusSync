import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSession } from '@/services/api'
import i18n, { guestLanguageKey, userLanguageKey, writePreference, type Language } from './index'

export function LanguageSelector({ compact = false, glass = false }: { compact?: boolean; glass?: boolean }) {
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
  return <div className={`inline-flex items-center gap-1 rounded-full border p-1 backdrop-blur-md backdrop-saturate-150 ${glass ? 'border-slate-900/10 bg-white/70 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)]' : 'border-slate-200 bg-white shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)]'} ${compact ? '' : 'shadow-sm'}`} role="group" aria-label={t('language.label')}>
    {(['en', 'hi'] as const).map(value => <button key={value} type="button" lang={value === 'hi' ? 'hi-IN' : 'en'} aria-pressed={language === value} onClick={() => change(value)} className={`min-h-8 cursor-pointer rounded-full px-2 text-[11px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:px-3 sm:py-1 sm:text-xs ${language === value ? 'bg-white/90 font-bold text-slate-900 shadow-xs' : 'font-medium text-slate-900 hover:bg-white/90'}`}>{value === 'en' ? 'EN' : t('language.hindi')}</button>)}
  </div>
}
