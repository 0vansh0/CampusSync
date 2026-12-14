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
  return <div className={`inline-flex items-center gap-1 rounded-full border p-1 shadow-[0_8px_24px_rgba(15,23,42,0.12)] backdrop-blur-xl ${glass ? 'border-white/20 bg-slate-950/75' : 'border-slate-200 bg-white'} ${compact ? '' : 'shadow-sm'}`} role="group" aria-label={t('language.label')}>
    {(['en', 'hi'] as const).map(value => <button key={value} type="button" lang={value === 'hi' ? 'hi-IN' : 'en'} aria-pressed={language === value} onClick={() => change(value)} className={`min-h-8 cursor-pointer rounded-full px-2 text-[11px] transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:px-3 sm:py-1 sm:text-xs ${language === value ? 'bg-white font-bold text-slate-950 shadow-xs' : glass ? 'font-medium text-white/85 hover:text-white' : 'font-medium text-slate-700 hover:bg-slate-100'}`}>{value === 'en' ? 'EN' : t('language.hindi')}</button>)}
  </div>
}
