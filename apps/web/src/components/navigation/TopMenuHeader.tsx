import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowRight, Bell, Check, ChevronDown, Menu as MenuIcon, Moon, Search, Sparkles, Sun, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CampusSyncMark } from '@/components/branding/CampusSyncLogo'
import { InstallCampusSyncAction } from '@/components/pwa/InstallCampusSyncAction'
import { getData, useSession } from '@/services/api'
import { portalNavigation, publicNavigation, resolvePageTitle, roleHomePath, type NavGroup, type PageLink, type Portal } from '@/routes/metadata'
import { useTranslation } from 'react-i18next'
import { LanguageSelector } from '@/i18n/LanguageSelector'
import { AssistantDock } from '@/features/assistant/AssistantDock'
import { useAssistantState } from '@/features/assistant/state'

type Props = { portal: Portal; signOut?: () => void | Promise<void>; pending?: boolean; unreadCount?: number }
type StudentProfile = { student?: { registrationNo?: string } }
type NoticeSummary = { unread: number; items: Array<{ id: string; title: string; body: string; readAt: string | null; createdAt: string }> }

const pathForRole = roleHomePath
function routeItemIsActive(targetTo: string, currentLocation: { pathname: string; search: string; hash: string }, activeHash = '') {
  const target = new URL(targetTo, window.location.origin)
  if (currentLocation.pathname !== target.pathname) return false
  const searchMatches = target.search
    ? currentLocation.search === target.search
    : currentLocation.search === '' || currentLocation.search === '?view=bookings'
  const hashMatches = !target.hash || currentLocation.hash === target.hash || activeHash === target.hash
  return searchMatches && hashMatches
}

function activeParent(group: NavGroup, currentLocation: { pathname: string; search: string; hash: string }, activeHash = '') {
  if (group.hash) return routeItemIsActive(`/${group.hash}`, currentLocation, activeHash)
  if (group.label === 'Book accommodation' && currentLocation.pathname.startsWith('/student/accommodation/')) return true
  const groupPath = group.to ? new URL(group.to, window.location.origin).pathname : undefined
  if (group.to && routeItemIsActive(group.to, currentLocation, activeHash)) return true
  if (group.children?.length && groupPath && currentLocation.pathname.startsWith(`${groupPath}/`)) {
    if (group.label === 'Immersions' && currentLocation.pathname.startsWith('/admin/immersions/arrival')) return false
    return true
  }
  const { pathname } = currentLocation
  if (group.label === 'Check-in desk' && pathname === '/staff/check-in') return true
  if (group.label === 'Turnover' && pathname === '/staff/check-out') return true
  if (group.label === 'Occupancy' && pathname === '/staff/hostel') return true
  return !!group.children?.some(child => child.to && routeItemIsActive(child.to, currentLocation, activeHash))
}

export function TopMenuHeader({ portal, signOut, pending = false, unreadCount = 0 }: Props) {
  const { t } = useTranslation()
  const location = useLocation()
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const session = useSession(state => state.session)
  const assistantOpen = useAssistantState(state => state.isOpen)
  const toggleAssistant = useAssistantState(state => state.toggle)
  const rootRef = useRef<HTMLElement>(null)
  const progressRef = useRef<HTMLSpanElement>(null)
  const drawerRef = useRef<HTMLDivElement>(null)
  const studentId = useSession(state => portal === 'student' ? state.session?.user.id : undefined)
  const profileQuery = useQuery({ queryKey: [studentId, 'top-menu-profile'], enabled: !!studentId, queryFn: ({ signal }) => getData<StudentProfile>('/profile', signal), staleTime: 60_000 })
  const noticeQuery = useQuery({ queryKey: [studentId, 'top-menu-notices'], enabled: !!studentId, queryFn: ({ signal }) => getData<NoticeSummary>('/immersion/student/notifications?page=1', signal), staleTime: 30_000 })
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [accountOpen, setAccountOpen] = useState(false)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [activePublic, setActivePublic] = useState(typeof window === 'undefined' ? '' : window.location.hash)
  const [copied, setCopied] = useState(false)
  const [nightTheme, setNightTheme] = useState(() => {
    try { return typeof window !== 'undefined' && window.localStorage.getItem('campussync.staff-theme') === 'night' } catch { return false }
  })
  const groups = portal === 'public' || portal === 'login' ? publicNavigation : portalNavigation[portal]
  const profilePath = portal === 'admin' ? '/admin/profile' : portal === 'student' ? '/student/profile' : '/staff/profile'
  const currentPage = resolvePageTitle(portal, location.pathname, location.search, activePublic || window.location.hash)
  const accountTarget = pathForRole(session?.user.role ?? null)
  const accountLabel = portal === 'admin' ? t('portal.admin') : portal === 'staff' ? t('portal.staff') : t('portal.student')
  const studentIdentifier = profileQuery.data?.student?.registrationNo ?? session?.user.email ?? ''
  const unread = portal === 'student' ? noticeQuery.data?.unread ?? 0 : unreadCount
  useEffect(() => {
    let frame = 0
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const scrollable = document.documentElement.scrollHeight - window.innerHeight
        const progress = scrollable > 0 ? Math.min(1, Math.max(0, window.scrollY / scrollable)) : 0
        if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [])
  useEffect(() => {
    if (portal !== 'staff') { delete document.documentElement.dataset.staffTheme; return }
    if (nightTheme) document.documentElement.dataset.staffTheme = 'night'
    else delete document.documentElement.dataset.staffTheme
    try { window.localStorage.setItem('campussync.staff-theme', nightTheme ? 'night' : 'day') } catch { /* Theme remains active for this page session. */ }
    return () => { delete document.documentElement.dataset.staffTheme }
  }, [portal, nightTheme])
  const notificationPath = portal === 'student' ? '/student/notifications' : portal === 'admin' ? '/admin/support' : portal === 'staff' ? '/staff/support' : '/login'
  const localizedLabel = (label: string) => {
    const keys: Record<string, string> = {
      'Overview':'nav.overview','Book accommodation':'nav.book','My booking':'nav.booking','My roommates':'nav.roommates','Accommodation requests':'nav.requests','Digital pass':'nav.pass','Digital Allotment Pass':'nav.pass','Arrival and departure':'nav.arrival','Help and support':'nav.help','Booking history':'nav.history','Settings':'nav.settings','My profile':'nav.profile','Gate operations':'nav.gate','Check-in desk':'nav.checkin','Turnover':'nav.turnover','Occupancy':'nav.occupancy','Hostels':'nav.hostels','Students':'nav.students','Immersions':'nav.immersions','Support':'nav.support','Student feedback':'admin.feedback','Integration health':'integrationHealth.title','Status & Pilot Telemetry':'pilot.title','Roommate safety reports':'roommate.reportsTitle','Phase Closure Check':'admin.phaseClosure','Hostel Maintenance':'admin.maintenance','Reports':'admin.reports','Audit log':'admin.audit','Sign out':'nav.signOut','Notifications':'nav.notifications',
    }
    return keys[label] ? t(keys[label]) : label
  }

  useEffect(() => {
    if (portal !== 'public' || location.pathname !== '/') return
    const targets = publicNavigation.filter(group => group.hash).map(group => ({ hash: group.hash!, node: document.getElementById(group.hash === '#schedule' ? 'timeline' : group.hash!.slice(1)) })).filter((item): item is { hash: string; node: HTMLElement } => item.node instanceof HTMLElement)
    if (!('IntersectionObserver' in window)) return
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0]
      if (visible) setActivePublic(targets.find(item => item.node === visible.target)?.hash ?? '')
    }, { rootMargin: '-15% 0px -70% 0px', threshold: 0 })
    targets.forEach(item => observer.observe(item.node))
    return () => observer.disconnect()
  }, [location.pathname, portal])

  useEffect(() => {
    if (!drawerOpen && !notificationsOpen && !accountOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (drawerRef.current?.contains(target)) return
      if (!rootRef.current?.contains(target)) { setDrawerOpen(false); setNotificationsOpen(false); setAccountOpen(false) }
    }
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === 'Escape') { setDrawerOpen(false); setNotificationsOpen(false); setAccountOpen(false) } }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => { document.removeEventListener('pointerdown', onPointerDown); document.removeEventListener('keydown', onKeyDown) }
  }, [drawerOpen, notificationsOpen, accountOpen])

  useEffect(() => {
    const onSearchShortcut = (event: KeyboardEvent) => {
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== 'k') return
      const target = event.target
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return
      if (portal === 'admin') { setDrawerOpen(false); setNotificationsOpen(false); setAccountOpen(false); return }
      event.preventDefault()
      setDrawerOpen(false); setNotificationsOpen(false); setAccountOpen(false)
      if (session) toggleAssistant()
      else navigate('/login')
    }
    window.addEventListener('keydown', onSearchShortcut)
    return () => window.removeEventListener('keydown', onSearchShortcut)
  }, [portal, session, toggleAssistant, navigate])

  useEffect(() => {
    setDrawerOpen(false)
    setNotificationsOpen(false)
    setAccountOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    const active = groups.find(group => group.children && activeParent(group, location))
    if (drawerOpen && active) setExpanded(active.label)
  }, [drawerOpen, groups, location.pathname, location.search])

  const closeOverlays = () => { setDrawerOpen(false); setNotificationsOpen(false); setAccountOpen(false) }
  const motionTransition = reduceMotion ? { duration: 0 } : { duration: 0.22, ease: [0.2, 0.7, 0.2, 1] as const }
  const renderMenuToggle = (extraClass = '') => <button type="button" aria-label="CampusSync menu" aria-expanded={drawerOpen} aria-controls="top-menu-drawer" onClick={() => { setDrawerOpen(value => !value); setNotificationsOpen(false); setAccountOpen(false) }} className={`relative z-[102] flex min-h-11 shrink-0 cursor-pointer items-center gap-2.5 rounded-full border border-slate-900/10 bg-white/70 py-1.5 pl-2 pr-3 text-slate-900 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 transition-all hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${extraClass}`}>
    <span className="grid h-7 w-7 shrink-0 place-items-center overflow-hidden rounded-xl bg-white shadow-2xs"><CampusSyncMark size={25} alt="" /></span><span className="text-sm font-semibold tracking-tight text-slate-900">CampusSync</span><span className="relative grid h-5 w-5 place-items-center"><AnimatePresence mode="wait" initial={false}>{drawerOpen ? <motion.span key="close" initial={reduceMotion ? false : { opacity: 0, rotate: -45 }} animate={{ opacity: 1, rotate: 0 }} exit={reduceMotion ? undefined : { opacity: 0, rotate: 45 }} transition={motionTransition}><X className="h-4 w-4 text-slate-600" aria-hidden="true" /></motion.span> : <motion.span key="menu" initial={reduceMotion ? false : { opacity: 0, rotate: 45 }} animate={{ opacity: 1, rotate: 0 }} exit={reduceMotion ? undefined : { opacity: 0, rotate: -45 }} transition={motionTransition}><MenuIcon className="h-4 w-4 text-slate-600" aria-hidden="true" /></motion.span>}</AnimatePresence></span>
  </button>

  async function copyIdentifier() {
    if (!studentIdentifier) return
    try { await navigator.clipboard.writeText(studentIdentifier); setCopied(true); window.setTimeout(() => setCopied(false), 1500) }
    catch { setCopied(false) }
  }

  async function switchRole() {
    await signOut?.()
    closeOverlays()
    if (!useSession.getState().session) navigate('/login')
  }

  function renderPageLink(item: PageLink, isActive = false) {
    const cls = `block rounded-full px-3.5 py-1.5 text-sm transition-colors ${isActive ? 'bg-slate-100/80 font-medium text-slate-950' : 'text-slate-700 hover:bg-slate-100/70'}`
    if (item.hash) {
      const local = portal === 'public' && location.pathname === '/'
      const href = local ? item.hash : `/${item.hash}`
      return <a key={item.label} href={href} className={cls} onClick={event => {
        closeOverlays()
        if (!local) return
        event.preventDefault()
        setActivePublic(item.hash!)
        window.history.pushState(null, '', item.hash!)
        document.getElementById(item.hash === '#schedule' ? 'schedule' : item.hash!.slice(1))?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
      }}>{localizedLabel(item.label)}</a>
    }
    return <Link key={item.label} to={item.to!} className={cls} onClick={closeOverlays}>{localizedLabel(item.label)}</Link>
  }

  function isItemActive(item: PageLink) {
    if (item.hash) return routeItemIsActive(`/${item.hash}`, location, activePublic || window.location.hash)
    if (!item.to) return false
    return routeItemIsActive(item.to, location, activePublic || window.location.hash)
  }

  const pinned: PageLink[] = portal === 'admin' ? [
    { label: 'Immersions', to: '/admin/immersions' },
    { label: 'Phase Closure Check', to: '/admin/operations' },
    { label: 'Hostel Maintenance', to: '/admin/hostels/maintenance' },
  ] : portal === 'student' ? [
    { label: 'Book accommodation', to: '/student/accommodation' },
    { label: 'Digital Allotment Pass', to: '/student/bookings?view=passes' },
    { label: 'My roommates', to: '/student/roommates' },
  ] : portal === 'staff' ? [
    { label: 'Gate operations', to: '/staff/gate' },
    { label: 'Check-in desk', to: '/staff/check-in' },
    { label: 'Turnover', to: '/staff/turnover' },
    { label: 'Occupancy', to: '/staff/occupancy' },
  ] : [
    { label: 'Check my phase', hash: '#schedule' },
    { label: 'Student Portal Login', to: session ? accountTarget : '/login' },
  ]

  const quickActions: PageLink[] = portal === 'admin' ? [{ label: '+ New immersion', to: '/admin/immersions/new' }, { label: '+ New hostel', to: '/admin/hostels' }, { label: 'My profile', to: '/admin/profile' }]
    : portal === 'student' ? [{ label: 'My profile', to: '/student/profile' }, { label: 'Support', to: '/student/support' }]
      : portal === 'staff' ? [{ label: 'My profile', to: '/staff/profile' }, { label: 'Support', to: '/staff/support' }]
        : [{ label: 'Student sign in', to: session ? accountTarget : '/login' }]

  const menuMeta: Record<string, string> = {
    'December 2026 Schedule': '10 – 29 Dec',
    'Where You’ll Stay': 'Hostels',
    'How It Works': '4 steps',
    'Before You Travel': 'Checklist',
    'FAQ & Help': '6 questions',
    'Student Sign In': 'Portal',
  }
  const rowVariants = {
    closed: reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 },
    open: { opacity: 1, y: 0, transition: { duration: reduceMotion ? 0 : 0.24, ease: [0.2, 0.7, 0.2, 1] as const } },
  }
  function triggerMenuSearch() {
    closeOverlays()
    if (portal === 'admin') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }))
    else if (session) toggleAssistant()
    else navigate('/login')
  }

  return <>
    <header ref={rootRef} className="campussync-sticky-header pointer-events-none fixed top-0 left-0 right-0 z-50 w-full px-4 pt-4 sm:px-8">
      <span ref={progressRef} aria-hidden="true" className="campussync-scroll-progress" />
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2.5">
          {renderMenuToggle()}
          <span className="hidden max-w-48 items-center gap-2 truncate rounded-full border border-slate-900/10 bg-white/70 px-4 py-2 text-xs font-medium text-slate-900 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 sm:inline-flex"><span aria-hidden="true" className="h-2 w-2 shrink-0 rounded-full bg-[#6366F1]" />{localizedLabel(currentPage)}</span>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {portal === 'staff' && <button type="button" aria-label={nightTheme ? t('common.switchToDayTheme') : t('common.switchToNightTheme')} aria-pressed={nightTheme} onClick={() => setNightTheme(value => !value)} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-slate-900/10 bg-white/70 px-2.5 text-sm font-medium text-slate-900 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:min-h-10 sm:px-3">{nightTheme ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}<span className="hidden sm:inline">{nightTheme ? t('common.dayTheme') : t('common.nightTheme')}</span></button>}
          <button type="button" aria-label={session ? (portal === 'admin' ? 'Toggle Administrator Copilot' : 'Toggle CampusSync Assistant') : 'Sign in to use CampusSync Assistant'} title={session ? (portal === 'admin' ? 'Administrator Copilot' : 'CampusSync Assistant') : 'Sign in to use CampusSync Assistant'} aria-pressed={!!session && assistantOpen} onClick={() => { if (!session) { navigate('/login'); return } toggleAssistant() }} className={`flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-900/10 text-[#6366F1] shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:h-10 sm:w-10 ${assistantOpen ? 'bg-white/90 ring-2 ring-[#6366F1]' : 'bg-white/70 hover:bg-white/90'}`}><Sparkles className="h-[18px] w-[18px]" aria-hidden="true" /></button>
          <LanguageSelector compact glass />
          <div className="relative">
            <button type="button" aria-label={unread ? t('accessibility.notifications', { count: unread }) : t('nav.notifications')} aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen(value => !value); setDrawerOpen(false); setAccountOpen(false) }} className="relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-slate-900/10 bg-white/70 text-slate-900 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 transition-all hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:h-10 sm:w-10"><Bell className="h-[18px] w-[18px]" aria-hidden="true" />{unread > 0 && <span className="absolute right-2.5 top-2.5 h-2 w-2 rounded-full bg-[#6366F1] ring-2 ring-white" />}</button>
            <AnimatePresence>{notificationsOpen && <motion.div initial={reduceMotion ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} transition={motionTransition} className="absolute right-0 top-full z-[60] mt-2 w-72 rounded-2xl border border-slate-100 bg-white p-4 text-slate-900 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{t('common.notifications')}</h2>{unread > 0 && <span className="rounded-full bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700">{t('common.unread', { count: unread })}</span>}</div>{portal === 'student' && noticeQuery.data?.items?.length ? <ul className="mt-3 space-y-2">{noticeQuery.data.items.slice(0, 3).map(notice => <li key={notice.id} className="rounded-xl bg-slate-50 p-3"><p className="text-sm font-medium">{notice.title}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{notice.body}</p></li>)}</ul> : <p className="mt-3 text-sm text-slate-600">{unread ? t('common.updatesToReview') : t('common.caughtUp')}</p>}<Link to={notificationPath} onClick={closeOverlays} className="mt-3 inline-flex text-sm font-medium text-slate-900 underline underline-offset-4">{portal === 'student' ? t('common.viewAllNotifications') : portal === 'public' || portal === 'login' ? t('common.signInForUpdates') : t('common.viewSupportUpdates')}</Link></motion.div>}</AnimatePresence>
          </div>

          {portal === 'public' || portal === 'login' ? <Link to={session ? accountTarget : '/login'} onClick={closeOverlays} className="pointer-events-auto inline-flex min-h-9 items-center rounded-full border border-slate-900/10 bg-white/70 px-3 py-2 text-[11px] font-semibold text-slate-900 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 transition-colors hover:bg-white/90 sm:min-h-10 sm:px-5 sm:text-sm">Student sign in</Link> : <div className="relative">
            <button type="button" aria-expanded={accountOpen} onClick={() => { setAccountOpen(value => !value); setNotificationsOpen(false); setDrawerOpen(false) }} className="flex min-h-9 max-w-36 cursor-pointer items-center gap-1 rounded-full border border-slate-900/10 bg-white/70 px-3 py-2 text-[11px] font-semibold text-slate-900 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.08)] backdrop-blur-md backdrop-saturate-150 transition-colors hover:bg-white/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 sm:min-h-10 sm:max-w-48 sm:gap-1.5 sm:px-5 sm:text-sm"><span className="truncate">{accountLabel}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></button>
            <AnimatePresence>{accountOpen && <motion.div initial={reduceMotion ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} transition={motionTransition} className="absolute right-0 top-full z-[60] mt-2 w-64 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl"><Link to={profilePath} onClick={closeOverlays} className="block rounded-xl px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50">{t('nav.profile')}</Link><div className="px-3 py-2"><p className="mb-2 text-xs font-medium text-slate-500">{t('language.label')}</p><LanguageSelector compact /></div>{portal === 'student' && <button type="button" onClick={() => void copyIdentifier()} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50">{copied && <Check size={15} aria-hidden="true" />}{copied ? 'Copied ✓' : 'Copy ID'}</button>}<InstallCampusSyncAction />{portal === 'admin' && <button type="button" disabled={pending} onClick={() => void switchRole()} className="block min-h-10 w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Switch role</button>}<button type="button" onClick={() => { closeOverlays(); void signOut?.() }} disabled={pending} className="block min-h-10 w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">{pending ? t('nav.signingOut') : t('nav.signOut')}</button></motion.div>}</AnimatePresence>
          </div>}
        </div>
      </div>

      </header>
      {typeof document !== 'undefined' && createPortal(<>
        <AnimatePresence>
        {drawerOpen && <>
          <motion.button aria-label="Close menu" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={motionTransition} onClick={() => setDrawerOpen(false)} className="pointer-events-auto fixed inset-0 z-[100] cursor-default bg-slate-950/60 backdrop-blur-md" />
          <div className="pointer-events-none fixed inset-0 z-[101] flex items-center justify-center overflow-y-auto p-3 sm:p-6">
            <motion.div ref={drawerRef} id="top-menu-drawer" role="dialog" aria-modal="true" aria-labelledby="top-menu-title" initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: 12, scale: 0.97 }} transition={{ duration: reduceMotion ? 0 : 0.32, ease: [0.2, 0.7, 0.2, 1] }} className="campussync-paper-menu pointer-events-auto max-h-[min(86svh,760px)] w-full max-w-4xl overflow-y-auto overflow-x-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_70px_rgba(15,23,42,0.24)]">
              <div className="grid min-h-[430px] grid-cols-1 sm:grid-cols-[1.65fr_1fr]">
                <section className="min-w-0 bg-white p-5 sm:p-7 md:p-9">
                  <div className="flex items-center justify-between border-b border-slate-200 pb-4">
                    <h2 id="top-menu-title" className="text-xs font-bold tracking-[0.18em] text-slate-500">MENU</h2>
                    <button type="button" aria-label="Close menu (Escape)" onClick={() => setDrawerOpen(false)} className="inline-flex items-center gap-2 rounded-lg px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><kbd className="rounded-md border border-slate-300 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-700">Esc</kbd></button>
                  </div>
                  <nav aria-label="Primary navigation" className="mt-2">
                    <motion.div initial={reduceMotion ? false : 'closed'} animate="open" variants={{ closed: {}, open: { transition: { staggerChildren: reduceMotion ? 0 : 0.035 } } }}>
                      {groups.map((group, index) => {
                        const selected = group.hash ? routeItemIsActive(`/${group.hash}`, location, activePublic || window.location.hash) : activeParent(group, location, activePublic || window.location.hash)
                        const open = expanded === group.label
                        const hasChildren = !!group.children?.length
                        const rowClass = `group flex min-h-[62px] min-w-0 flex-1 items-center gap-3 border-b border-slate-200/80 py-3 text-left transition-colors ${selected ? 'pl-2 text-indigo-700' : 'text-slate-900'}`
                        const rowContent = <><span className={`w-7 shrink-0 font-serif text-sm font-semibold tabular-nums transition-colors ${selected ? 'text-[#4F46E5]' : 'text-slate-400 group-hover:text-[#4F46E5]'}`}>{String(index + 1).padStart(2, '0')}</span><span className={`min-w-0 flex-1 font-serif text-lg font-semibold tracking-tight transition-colors ${selected ? 'text-[#4F46E5]' : 'text-slate-900 group-hover:text-[#4F46E5]'}`}>{localizedLabel(group.label)}</span><span className="hidden shrink-0 text-xs font-medium text-slate-500 sm:inline">{menuMeta[group.label] ?? (hasChildren ? `${group.children!.length} links` : 'Open')}</span><ArrowRight className={`h-4 w-4 shrink-0 text-[#4F46E5] transition-all duration-200 ${selected ? 'translate-x-0 opacity-100' : '-translate-x-1.5 opacity-0 group-hover:translate-x-0 group-hover:opacity-100 group-focus-visible:translate-x-0 group-focus-visible:opacity-100'}`} aria-hidden="true" /></>
                        return <motion.div key={group.label} variants={rowVariants} whileHover={reduceMotion ? undefined : { x: 6 }} transition={{ duration: reduceMotion ? 0 : 0.2, ease: [0.2, 0.7, 0.2, 1] }} className={selected ? 'border-l-2 border-indigo-500 pl-2' : undefined}>
                          <div className="flex items-center gap-2">
                            {group.hash ? <a href={portal === 'public' && location.pathname === '/' ? group.hash : `/${group.hash}`} onClick={event => {
                              closeOverlays()
                              if (portal !== 'public' || location.pathname !== '/') return
                              event.preventDefault(); setActivePublic(group.hash!); window.history.pushState(null, '', group.hash!); document.getElementById(group.hash === '#schedule' ? 'schedule' : group.hash!.slice(1))?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
                            }} className={rowClass}>{rowContent}</a> : <Link to={group.to!} onClick={closeOverlays} className={rowClass}>{rowContent}</Link>}
                            {hasChildren && <button type="button" aria-label={open ? t('common.closeGroup', { name: localizedLabel(group.label) }) : t('common.openGroup', { name: localizedLabel(group.label) })} aria-expanded={open} onClick={() => setExpanded(open ? null : group.label)} className="grid size-9 shrink-0 place-items-center rounded-full text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-950 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">{open ? '−' : '+'}</button>}
                          </div>
                          <AnimatePresence initial={false}>{hasChildren && open && <motion.div initial={reduceMotion ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduceMotion ? undefined : { height: 0, opacity: 0 }} transition={motionTransition} className="overflow-hidden"><div className="my-2 ml-9 flex flex-col gap-1.5 border-l border-slate-200 pl-3">{group.children!.map(child => renderPageLink(child, isItemActive(child)))}</div></motion.div>}</AnimatePresence>
                        </motion.div>
                      })}
                    </motion.div>
                  </nav>
                </section>
                <aside className="flex min-w-0 flex-col border-t border-slate-200 bg-[#F7F8FA] p-5 sm:border-l sm:border-t-0 sm:p-6 md:p-7">
                  <h3 className="text-xs font-bold tracking-[0.18em] text-slate-500">PINNED</h3>
                  <Link to={portal === 'public' || portal === 'login' ? '/#schedule' : portal === 'student' ? '/student/immersions' : portal === 'admin' ? '/admin/immersions' : '/staff/gate'} onClick={closeOverlays} className="mt-3 block rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
                    <span className="block font-serif text-lg font-semibold tracking-tight text-slate-950">Check my phase</span>
                    <span className="mt-1 block text-xs text-slate-600">Phase 1 · Day 4 of 9</span>
                    <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-indigo-100"><motion.span initial={reduceMotion ? false : { width: '0%' }} animate={{ width: '44.4%' }} transition={{ duration: reduceMotion ? 0 : 0.7, ease: [0.2, 0.7, 0.2, 1] }} className="block h-full rounded-full bg-[#4F46E5]" /></span>
                  </Link>
                  <Link to={session ? accountTarget : '/login'} onClick={closeOverlays} className="mt-3 block rounded-xl border border-slate-200/80 bg-white p-4 shadow-sm transition-shadow hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
                    <span className="block font-serif text-lg font-semibold tracking-tight text-slate-950">{session ? `${accountLabel} Portal` : 'Student Portal Login'}</span>
                    <span className="mt-1 block text-xs text-slate-600">Use your institute email</span>
                  </Link>
                  {portal !== 'public' && portal !== 'login' && <div className="mt-5 border-t border-slate-200 pt-4">
                    <h3 className="text-xs font-bold tracking-[0.18em] text-slate-500">QUICK LINKS</h3>
                    <div className="mt-2 flex flex-col gap-1">{pinned.map(item => renderPageLink(item, isItemActive(item)))}{quickActions.map(item => renderPageLink(item, isItemActive(item)))}</div>
                  </div>}
                  <button type="button" onClick={triggerMenuSearch} aria-label="Ask or search (Control or Command K)" aria-keyshortcuts="Control+K Meta+K" className="mt-auto flex min-h-12 items-center gap-3 rounded-xl border border-slate-200 bg-white px-3.5 text-left text-sm text-slate-500 shadow-sm transition-colors hover:border-indigo-200 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
                    <Search className="h-4 w-4" aria-hidden="true"/><span className="min-w-0 flex-1 truncate">Ask or search...</span><kbd className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 font-mono text-[11px] text-slate-600">⌘K</kbd>
                  </button>
                </aside>
              </div>
            </motion.div>
          </div>
        </>}
        </AnimatePresence>
      </>, document.body)}
      {(portal === 'public' || portal === 'login') && session && <AssistantDock key={`${session.user.id}:${session.user.role}`} user={session.user} />}
  </>
}
