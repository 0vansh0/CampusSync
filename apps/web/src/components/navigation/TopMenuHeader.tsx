import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Bell, Check, ChevronDown, Menu as MenuIcon, X } from 'lucide-react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { CampusSyncMark } from '@/components/branding/CampusSyncLogo'
import { InstallCampusSyncAction } from '@/components/pwa/InstallCampusSyncAction'
import { getData, useSession } from '@/services/api'
import { portalNavigation, publicNavigation, resolvePageTitle, roleHomePath, type NavGroup, type PageLink, type Portal } from '@/routes/metadata'
import { useTranslation } from 'react-i18next'
import { LanguageSelector } from '@/i18n/LanguageSelector'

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
  const groupPath = group.to ? new URL(group.to, window.location.origin).pathname : undefined
  if (group.to && routeItemIsActive(group.to, currentLocation, activeHash)) return true
  if (group.children?.length && groupPath && currentLocation.pathname.startsWith(`${groupPath}/`)) {
    if (group.label === 'Immersions' && (currentLocation.pathname.startsWith('/admin/immersions/arrival') || currentLocation.pathname.startsWith('/admin/immersions/groups'))) return false
    return true
  }
  const { pathname } = currentLocation
  if (group.label === 'Check-in desk' && pathname === '/staff/check-in') return true
  if (group.label === 'Groups' && pathname === '/admin/immersions/groups') return true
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
  const rootRef = useRef<HTMLElement>(null)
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
  const groups = portal === 'public' || portal === 'login' ? publicNavigation : portalNavigation[portal]
  const profilePath = portal === 'admin' ? '/admin/profile' : portal === 'student' ? '/student/profile' : '/staff/profile'
  const currentPage = resolvePageTitle(portal, location.pathname, location.search, activePublic || window.location.hash)
  const accountTarget = pathForRole(session?.user.role ?? null)
  const accountLabel = portal === 'admin' ? t('portal.admin') : portal === 'staff' ? t('portal.staff') : t('portal.student')
  const studentIdentifier = profileQuery.data?.student?.registrationNo ?? session?.user.email ?? ''
  const unread = portal === 'student' ? noticeQuery.data?.unread ?? 0 : unreadCount
  const notificationPath = portal === 'student' ? '/student/notifications' : portal === 'admin' ? '/admin/support' : portal === 'staff' ? '/staff/support' : '/login'
  const localizedLabel = (label: string) => {
    const keys: Record<string, string> = {
      'Overview':'nav.overview','Book accommodation':'nav.book','My booking':'nav.booking','My roommates':'nav.roommates','Accommodation requests':'nav.requests','Digital pass':'nav.pass','Digital Allotment Pass':'nav.pass','Arrival and departure':'nav.arrival','Help and support':'nav.help','Booking history':'nav.history','Settings':'nav.settings','My profile':'nav.profile','Gate operations':'nav.gate','Check-in desk':'nav.checkin','Turnover':'nav.turnover','Occupancy':'nav.occupancy','Hostels':'nav.hostels','Students':'nav.students','Immersions':'nav.immersions','Support':'nav.support','Student feedback':'admin.feedback','Integration health':'integrationHealth.title','Roommate safety reports':'roommate.reportsTitle','Phase Closure Check':'admin.phaseClosure','Hostel Maintenance':'admin.maintenance','Groups':'admin.groups','Reports':'admin.reports','Audit log':'admin.audit','Sign out':'nav.signOut','Notifications':'nav.notifications',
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
    setDrawerOpen(false)
    setNotificationsOpen(false)
    setAccountOpen(false)
  }, [location.pathname, location.search])

  useEffect(() => {
    const active = groups.find(group => group.children && activeParent(group, location))
    if (drawerOpen && active) setExpanded(active.label)
  }, [drawerOpen, groups, location.pathname, location.search])

  const closeOverlays = () => { setDrawerOpen(false); setNotificationsOpen(false); setAccountOpen(false) }
  const motionTransition = reduceMotion ? { duration: 0 } : { duration: 0.22, ease: [0.22, 1, 0.36, 1] as const }
  const renderMenuToggle = (extraClass = '') => <button type="button" aria-expanded={drawerOpen} aria-controls="top-menu-drawer" onClick={() => { setDrawerOpen(value => !value); setNotificationsOpen(false); setAccountOpen(false) }} className={`relative z-[102] flex min-h-11 shrink-0 items-center gap-2.5 rounded-full border border-slate-100 bg-white pl-2 pr-4 py-1.5 shadow-[0_4px_18px_rgba(15,23,42,0.07)] transition-all hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${extraClass}`}>
    <span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-white"><CampusSyncMark size={32} alt="" /></span><span className="text-sm font-semibold text-slate-900">{t('nav.menu')}</span>{drawerOpen ? <X className="h-4 w-4 text-slate-500" aria-hidden="true" /> : <MenuIcon className="h-4 w-4 text-slate-500" aria-hidden="true" />}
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

  return <>
    <header ref={rootRef} className="pointer-events-none fixed left-0 right-0 top-0 z-[102] w-full bg-transparent px-4 pt-4 sm:px-8">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
        <div className="pointer-events-auto flex min-w-0 items-center gap-2.5">
          {renderMenuToggle()}
          <span className="hidden max-w-48 truncate rounded-full border border-slate-200/70 bg-white/85 px-3.5 py-1.5 text-xs font-medium text-slate-600 shadow-sm backdrop-blur-md sm:inline-flex">{localizedLabel(currentPage)}</span>
        </div>

        <div className="pointer-events-auto flex shrink-0 items-center gap-2.5">
          <LanguageSelector compact />
          <div className="relative">
            <button type="button" aria-label={unread ? t('accessibility.notifications', { count: unread }) : t('nav.notifications')} aria-expanded={notificationsOpen} onClick={() => { setNotificationsOpen(value => !value); setDrawerOpen(false); setAccountOpen(false) }} className="relative flex h-10 w-10 items-center justify-center rounded-full border border-slate-100 bg-white text-slate-700 shadow-[0_4px_18px_rgba(15,23,42,0.06)] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"><Bell className="h-[18px] w-[18px]" aria-hidden="true" />{unread > 0 && <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-white" />}</button>
            <AnimatePresence>{notificationsOpen && <motion.div initial={reduceMotion ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} transition={motionTransition} className="absolute right-0 top-full z-[60] mt-2 w-72 rounded-2xl border border-slate-100 bg-white p-4 text-slate-900 shadow-xl"><div className="flex items-center justify-between"><h2 className="text-sm font-semibold">{t('common.notifications')}</h2>{unread > 0 && <span className="rounded-full bg-indigo-50 px-2 py-1 text-[11px] font-medium text-indigo-700">{t('common.unread', { count: unread })}</span>}</div>{portal === 'student' && noticeQuery.data?.items?.length ? <ul className="mt-3 space-y-2">{noticeQuery.data.items.slice(0, 3).map(notice => <li key={notice.id} className="rounded-xl bg-slate-50 p-3"><p className="text-sm font-medium">{notice.title}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-600">{notice.body}</p></li>)}</ul> : <p className="mt-3 text-sm text-slate-600">{unread ? t('common.updatesToReview') : t('common.caughtUp')}</p>}<Link to={notificationPath} onClick={closeOverlays} className="mt-3 inline-flex text-sm font-medium text-slate-900 underline underline-offset-4">{portal === 'student' ? t('common.viewAllNotifications') : portal === 'public' || portal === 'login' ? t('common.signInForUpdates') : t('common.viewSupportUpdates')}</Link></motion.div>}</AnimatePresence>
          </div>

          {portal === 'public' || portal === 'login' ? <Link to={session ? accountTarget : '/login'} onClick={closeOverlays} className="pointer-events-auto inline-flex min-h-10 items-center rounded-full border border-slate-100 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-[0_4px_18px_rgba(15,23,42,0.06)] hover:bg-slate-50">Student sign in</Link> : <div className="relative">
            <button type="button" aria-expanded={accountOpen} onClick={() => { setAccountOpen(value => !value); setNotificationsOpen(false); setDrawerOpen(false) }} className="flex min-h-10 max-w-48 items-center gap-1.5 rounded-full border border-slate-100 bg-white px-4 py-2 text-xs font-semibold text-slate-900 shadow-[0_4px_18px_rgba(15,23,42,0.06)] hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"><span className="truncate">{accountLabel}</span><ChevronDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" /></button>
            <AnimatePresence>{accountOpen && <motion.div initial={reduceMotion ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, y: -6 }} transition={motionTransition} className="absolute right-0 top-full z-[60] mt-2 w-64 rounded-2xl border border-slate-100 bg-white p-1.5 shadow-xl"><Link to={profilePath} onClick={closeOverlays} className="block rounded-xl px-3 py-2.5 text-sm text-slate-700 hover:bg-slate-50">{t('nav.profile')}</Link><div className="px-3 py-2"><p className="mb-2 text-xs font-medium text-slate-500">{t('language.label')}</p><LanguageSelector compact /></div>{portal === 'student' && <button type="button" onClick={() => void copyIdentifier()} className="flex min-h-10 w-full items-center gap-2 rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50">{copied && <Check size={15} aria-hidden="true" />}{copied ? 'Copied ✓' : 'Copy ID'}</button>}<InstallCampusSyncAction />{portal === 'admin' && <button type="button" disabled={pending} onClick={() => void switchRole()} className="block min-h-10 w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">Switch role</button>}<button type="button" onClick={() => { closeOverlays(); void signOut?.() }} disabled={pending} className="block min-h-10 w-full rounded-xl px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 disabled:opacity-50">{pending ? t('nav.signingOut') : t('nav.signOut')}</button></motion.div>}</AnimatePresence>
          </div>}
        </div>
      </div>

      </header>
      {typeof document !== 'undefined' && createPortal(<>
        <AnimatePresence>
        {drawerOpen && <>
          <motion.button aria-label="Close menu" initial={reduceMotion ? false : { opacity: 0 }} animate={{ opacity: 1 }} exit={reduceMotion ? undefined : { opacity: 0 }} transition={motionTransition} onClick={() => setDrawerOpen(false)} className="pointer-events-auto fixed inset-0 z-[100] cursor-default bg-slate-950/20 backdrop-blur-[2px]" />
          <div className="pointer-events-none fixed inset-0 z-[101] overflow-y-auto">
            <div className="mx-auto max-w-7xl px-4 pt-[72px] sm:px-8">
              <motion.div ref={drawerRef} id="top-menu-drawer" initial={reduceMotion ? false : { opacity: 0, y: -8, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={reduceMotion ? undefined : { opacity: 0, y: -8, scale: 0.98 }} transition={motionTransition} className="pointer-events-auto w-full max-w-3xl overflow-y-auto overflow-x-hidden rounded-[32px] border border-white bg-white/[0.98] shadow-[0_24px_60px_rgba(15,23,42,0.18)] backdrop-blur-2xl">
            <div className="grid grid-cols-1 md:grid-cols-12">
              <div className="p-5 sm:p-6 md:col-span-7">
                <div className="mb-4 flex items-center justify-between"><div className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center overflow-hidden rounded-full bg-white"><CampusSyncMark size={32} alt="" /></span><h2 className="text-sm font-semibold">CampusSync menu</h2></div><button type="button" aria-label="Close menu" onClick={() => setDrawerOpen(false)} className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"><X size={17}/></button></div>
                <nav aria-label="Primary navigation" className="space-y-1">
                  {groups.map(group => {
                    const selected = group.hash ? routeItemIsActive(`/${group.hash}`, location, activePublic || window.location.hash) : activeParent(group, location, activePublic || window.location.hash)
                    const open = expanded === group.label
                    const hasChildren = !!group.children?.length
                    return <div key={group.label}>
                      <div className={`flex items-center gap-1 rounded-full ${selected ? 'bg-[#111113] text-white' : 'text-slate-800 hover:bg-slate-100/70'}`}>
                        {group.hash ? <a href={portal === 'public' && location.pathname === '/' ? group.hash : `/${group.hash}`} onClick={event => {
                          closeOverlays()
                          if (portal !== 'public' || location.pathname !== '/') return
                          event.preventDefault(); setActivePublic(group.hash!); window.history.pushState(null, '', group.hash!); document.getElementById(group.hash === '#schedule' ? 'schedule' : group.hash!.slice(1))?.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' })
                        }} className="min-w-0 flex-1 truncate px-4 py-2.5 text-sm font-medium">{localizedLabel(group.label)}</a> : <Link to={group.to!} onClick={closeOverlays} className="min-w-0 flex-1 truncate px-4 py-2.5 text-sm font-medium">{localizedLabel(group.label)}</Link>}
                        {hasChildren && <button type="button" aria-label={open ? t('common.closeGroup', { name: localizedLabel(group.label) }) : t('common.openGroup', { name: localizedLabel(group.label) })} aria-expanded={open} onClick={() => setExpanded(open ? null : group.label)} className={`mr-1 grid size-9 shrink-0 place-items-center rounded-full ${selected ? 'hover:bg-white/10' : 'hover:bg-white'}`}>{open ? '−' : '+'}</button>}
                      </div>
                      <AnimatePresence initial={false}>{hasChildren && open && <motion.div initial={reduceMotion ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={reduceMotion ? undefined : { height: 0, opacity: 0 }} transition={motionTransition} className="overflow-hidden"><div className="my-1.5 ml-6 flex flex-col gap-1.5 border-l border-slate-200 pl-4">{group.children!.map(child => renderPageLink(child, isItemActive(child)))}</div></motion.div>}</AnimatePresence>
                    </div>
                  })}
                </nav>
              </div>
              <aside className="border-t border-slate-100 bg-slate-50/50 p-5 sm:p-6 md:col-span-5 md:border-l md:border-t-0">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500">Pinned</h3><div className="mt-2 flex flex-col gap-1">{pinned.map(item => renderPageLink(item, isItemActive(item)))}</div>
                <h3 className="mt-6 text-xs font-semibold uppercase tracking-wide text-slate-500">Quick actions</h3><div className="mt-2 flex flex-col gap-1">{quickActions.map(item => renderPageLink(item, isItemActive(item)))}</div>
              </aside>
            </div>
              </motion.div>
            </div>
          </div>
        </>}
        </AnimatePresence>
      </>, document.body)}
  </>
}
