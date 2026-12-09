import { useEffect, useState, type FormEvent } from 'react'
import { ArrowLeft, Eye, EyeOff, ShieldCheck } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Link, Navigate } from 'react-router-dom'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { loginSchema } from '@campussync/validation'
import { Button } from '@/components/ui/button'
import { Card, Input } from '@/components/ui/surfaces'
import { Brand, roleHome } from '@/layouts/workspace'
import { CampusSyncBrand } from '@/components/branding/CampusSyncLogo'
import { login, restoreSession, useSession } from '@/services/api'
import { useTranslation } from 'react-i18next'
import { LanguageSelector } from '@/i18n/LanguageSelector'

const demos = import.meta.env.DEV ? [
  ['Student · Phase 1', 'student0003@campussync.example', 'BSc · CSDA · Semester 5'],
  ['Student · Phase 2', 'student0001@campussync.example', 'BS-MS · AICS · Semester 3'],
  ['Admin', 'admin01@campussync.example', 'Immersion & phase control'],
  ['Staff', 'staff01@campussync.example', 'Hostel gate & turnover'],
] : []
const demoPassword = import.meta.env.DEV ? '__CAMPUS_DEMO_PASSWORD__' : ''
type LoginSchedule = { items: Array<{ name: string; location: string | null; timezone: string; phases: Array<{ number: number; name: string; status: string; accommodationStart: string; accommodationEnd: string }> }> }
const loginShowcaseSlides = [
  { src: '/images/landing/hostel-mess.webp', caption: 'Campus courtyard' },
  { src: '/images/landing/campus-sunset.webp', caption: 'Bihta campus' },
  { src: '/images/landing/hostel-exterior.webp', caption: 'Hostel exterior' },
  { src: '/images/landing/mess.webp', caption: 'Hostel mess' },
]
const loginShowcaseSteps = [
  '1 · Confirm your phase and roommates',
  '2 · Book your bed',
  '3 · Show your digital pass at the gate',
]

function phaseWindow(start: string, end: string, timezone: string) {
  const format = (value: string) => new Intl.DateTimeFormat('en-GB', { timeZone: timezone, day: '2-digit', month: 'short' }).format(new Date(value))
  return `${format(start)}–${format(end)}`
}

export function Login() {
  const { t } = useTranslation()
  const reduceMotion = useReducedMotion()
  const session = useSession(state => state.session)
  const authStatus = useSession(state => state.status)
  const authStatusMessage = useSession(state => state.statusMessage)
  const setSession = useSession(state => state.setSession)
  const client = useQueryClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [validation, setValidation] = useState('')
  const [selectedDemo, setSelectedDemo] = useState<string | null>(null)
  const [showcaseSlide, setShowcaseSlide] = useState(0)
  const scheduleQuery = useQuery<LoginSchedule>({ queryKey: ['public-schedule'], queryFn: async ({ signal }) => {
    const response = await fetch('/api/public/schedule', { signal, credentials: 'same-origin' })
    if (!response.ok) throw new Error('Published phase dates are unavailable.')
    return response.json() as Promise<LoginSchedule>
  }, staleTime: 60_000 })
  useEffect(() => {
    if (reduceMotion) return
    const timer = window.setInterval(() => setShowcaseSlide(current => (current + 1) % loginShowcaseSlides.length), 6_000)
    return () => window.clearInterval(timer)
  }, [reduceMotion])
  const mutation = useMutation({
    mutationFn: login,
    onSuccess: result => {
      client.clear()
      setSession(result)
    },
  })
  if (session) return <Navigate to={roleHome(session.user.role)} replace />

  function submit(event: FormEvent) {
    event.preventDefault()
    setValidation('')
    const result = loginSchema.safeParse({ email, password })
    if (!result.success) {
      setValidation(t('auth.invalid'))
      return
    }
    mutation.mutate(result.data)
  }

  const cardMotion = reduceMotion ? { initial: false as const, animate: { opacity: 1 } } : { initial: { opacity: 0 }, animate: { opacity: 1 } }
  const schedule = scheduleQuery.data?.items.find(item => item.phases.length) ?? scheduleQuery.data?.items[0]
  const publicPhases = (schedule?.phases ?? []).filter(phase => !['DRAFT', 'CANCELLED', 'ARCHIVED'].includes(phase.status)).sort((a, b) => a.number - b.number)
  const activeDemoPhase = selectedDemo === demos[0]?.[1] ? 1 : selectedDemo === demos[1]?.[1] ? 2 : null
  const formatTime = (value: string, timezone: string) => new Intl.DateTimeFormat('en-US', { timeZone: timezone, hour: 'numeric', minute: '2-digit' }).format(new Date(value))
  return <main className="login-screen grid min-h-screen w-full grid-cols-1 lg:grid-cols-2">
    <section className="flex min-h-screen flex-col justify-between bg-white px-8 py-10 sm:px-14 lg:px-20">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/" aria-label="CampusSync home"><CampusSyncBrand markSize={38} textClassName="text-lg text-[#052C65]" /></Link>
        <LanguageSelector compact />
      </header>
      <motion.div {...cardMotion} transition={{ duration: reduceMotion ? 0 : 0.4 }} className="my-auto w-full max-w-[400px] self-center py-8">
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-[34px]">{t('auth.welcome')}</h1>
        <p className="mt-2 text-sm leading-relaxed text-slate-500 sm:text-[15px]">{t('auth.subtitle')}</p>
        {authStatus === 'SERVICE_UNAVAILABLE' && <div role="alert" className="mt-4 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700"><span>{authStatusMessage ?? t('auth.serviceUnavailable')}</span><Button type="button" variant="outline" className="min-h-8 shrink-0 rounded-full border-rose-200 bg-white px-3 text-xs text-rose-700" onClick={() => void restoreSession()}>{t('common.retry')}</Button></div>}
        <form className="mt-6 space-y-4" onSubmit={submit}>
          <div><label htmlFor="email" className="text-xs font-semibold text-slate-800">{t('auth.identity')}</label><Input id="email" type="text" autoComplete="username" placeholder={t('auth.identityPlaceholder')} required maxLength={254} value={email} onChange={event => { mutation.reset(); setValidation(''); setEmail(event.target.value); setSelectedDemo(null) }} className="mt-1.5 h-auto w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#052C65] focus:ring-2 focus:ring-[#052C65]/10" /></div>
          <div><div className="flex items-center justify-between gap-3"><label htmlFor="password" className="text-xs font-semibold text-slate-800">{t('auth.password')}</label><a href="/#help" className="text-xs font-medium text-[#1D63DC] underline hover:text-[#1449A8]">{t('auth.help')}</a></div><div className="relative mt-1.5"><Input id="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" required maxLength={128} value={password} onChange={event => { mutation.reset(); setValidation(''); setPassword(event.target.value); setSelectedDemo(null) }} className="h-auto w-full rounded-xl border border-slate-200 bg-white px-4 py-3 pr-10 text-sm text-slate-900 focus:border-[#052C65] focus:ring-2 focus:ring-[#052C65]/10" /><button type="button" className="absolute inset-y-0 right-1 flex min-w-10 items-center justify-center rounded-full text-slate-500 hover:text-slate-900" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')} aria-pressed={showPassword}><span className="sr-only">{showPassword ? t('auth.hidePassword') : t('auth.showPassword')}</span>{showPassword ? <EyeOff size={18} aria-hidden="true" /> : <Eye size={18} aria-hidden="true" />}</button></div></div>
          {(validation || mutation.error) && <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">{validation || (mutation.error?.message.includes('incorrect') || mutation.error?.message.includes('Invalid') ? t('auth.failure') : mutation.error?.message) || t('auth.failure')}</div>}
          <Button className="mt-2 w-full rounded-xl bg-[#052C65] py-3.5 text-sm font-semibold text-white transition-all hover:bg-[#07377E] active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#052C65]" type="submit" disabled={mutation.isPending}>{mutation.isPending ? t('auth.signingIn') : t('auth.signIn')}</Button>
        </form>
        {import.meta.env.DEV && <div className="mt-7">
          <div className="flex items-center gap-3"><span className="h-px flex-1 bg-slate-200" /><span className="bg-white px-1 text-[11px] font-semibold tracking-wider text-slate-400">DEMO ACCOUNTS</span><span className="h-px flex-1 bg-slate-200" /></div>
          <p className="mt-3 text-xs text-slate-500">{demoPassword ? 'Choose a role to fill its email and local development password.' : 'Demo sign-in needs DEMO_PASSWORD in your local .env; restart the development server after setting it.'}</p>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2">{demos.map(([name, address]) => { const selected = selectedDemo === address; return <Button key={address} type="button" variant="outline" className={`h-auto rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${selected ? 'border-[#052C65] bg-[#052C65]/5 text-[#052C65]' : 'border-slate-200 bg-white text-slate-800 hover:border-[#052C65] hover:bg-slate-50'}`} disabled={mutation.isPending || !demoPassword} aria-pressed={selected} onClick={() => { mutation.reset(); setValidation(''); setSelectedDemo(address); setEmail(address); setPassword(demoPassword) }}>{name}</Button>})}</div>
        </div>}
      </motion.div>
      <p className="max-w-sm text-xs leading-relaxed text-slate-500"><ShieldCheck size={15} className="mr-1 inline-block align-[-2px]" aria-hidden="true" />{t('auth.unofficial')}</p>
    </section>
    <aside className="relative hidden min-h-screen flex-col justify-center overflow-hidden bg-[#052C65] px-14 text-white lg:flex xl:px-20">
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
        <AnimatePresence initial={false} mode="wait">
          <motion.img key={loginShowcaseSlides[showcaseSlide].src} src={loginShowcaseSlides[showcaseSlide].src} alt="" aria-hidden="true" initial={reduceMotion ? false : { opacity: 0, scale: 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={{ duration: reduceMotion ? 0 : 1.2, ease: 'easeInOut' }} className="absolute inset-0 h-full w-full object-cover" />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-b from-[#0A2B66]/70 via-[#0A2B66]/75 to-[#071F4D]/88" />
      </div>
      <motion.div {...cardMotion} transition={{ duration: reduceMotion ? 0 : 0.5, delay: reduceMotion ? 0 : 0.08 }} className="relative z-10 max-w-lg">
        <span className="inline-flex items-center rounded-full bg-white/15 px-3.5 py-1 text-xs font-semibold text-white/95 backdrop-blur-md">December 2026 · IIT Patna</span>
        <h2 className="mt-5 text-4xl font-bold leading-[1.12] tracking-tight text-white xl:text-[46px]">Your hostel, sorted before you arrive.</h2>
        <div className="mt-6 min-h-[28px] text-base font-medium text-white/95 xl:text-[17px]" aria-live="polite">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p key={showcaseSlide % loginShowcaseSteps.length} initial={reduceMotion ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} transition={{ duration: reduceMotion ? 0 : 0.25 }}>{loginShowcaseSteps[showcaseSlide % loginShowcaseSteps.length]}</motion.p>
          </AnimatePresence>
        </div>
        <div className="mt-8 grid max-w-lg grid-cols-2 gap-3.5">
          {[1, 2].map(number => {
            const phase = publicPhases.find(item => item.number === number)
            const highlighted = activeDemoPhase === number
            const timing = phase && schedule ? `Arrive ${formatTime(phase.accommodationStart, schedule.timezone)} · Leave ${formatTime(phase.accommodationEnd, schedule.timezone)}` : 'Published dates unavailable'
            return <div key={number} className={`rounded-2xl border px-5 py-4 text-white backdrop-blur-md transition-all ${highlighted ? 'border-white/45 bg-white/18 shadow-lg' : 'border-white/25 bg-white/10'}`}>
              <div className="flex items-center gap-2"><span className="size-2 rounded-full bg-[#38BDF8]"/><p className="text-[11px] font-bold tracking-wider text-white/80">PHASE {number}</p></div>
              <p className="mt-1.5 text-xl font-bold text-white">{phase ? phaseWindow(phase.accommodationStart, phase.accommodationEnd, schedule?.timezone ?? 'Asia/Kolkata') : 'Dates unavailable'}</p>
              <p className="mt-1 text-xs text-white/75">{timing}</p>
            </div>
          })}
        </div>
        {scheduleQuery.isError && <p className="mt-3 text-sm text-white/80">Published phase dates could not be loaded.</p>}
        {!scheduleQuery.isError && !scheduleQuery.isPending && publicPhases.length === 0 && <p className="mt-3 text-sm text-white/80">No published phase dates are available.</p>}
      </motion.div>
      <p className="absolute bottom-6 right-7 z-10 text-xs font-semibold tracking-wide text-white/90">{loginShowcaseSlides[showcaseSlide].caption}</p>
    </aside>
  </main>
}

export function PublicNotice({ forbidden = false }: { forbidden?: boolean }) {
  const session = useSession(state => state.session)
  return <main className="mx-auto max-w-xl px-4 py-12">
    <Brand />
    <Card className="mt-8 p-7">
      <h1 className="text-2xl font-semibold">{forbidden ? 'Access restricted' : 'Page not found'}</h1>
      <p className="mt-3 text-sm text-slate-600">{forbidden ? 'This page is restricted to a different workspace role.' : 'The address may have changed or the page may have been removed.'}</p>
      <Button variant="outline" asChild className="mt-6"><Link to={session ? roleHome(session.user.role) : '/'}><ArrowLeft />{session ? 'Back to workspace' : 'Back to home'}</Link></Button>
    </Card>
  </main>
}

