import { useState } from 'react'
import { Link, Outlet, useLocation } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import type { Role } from '@campussync/shared'
import { ErrorState } from '@/components/ui/surfaces'
import { TopMenuHeader } from '@/components/navigation/TopMenuHeader'
import { CampusSyncBrand, CampusSyncMark } from '@/components/branding/CampusSyncLogo'
import { AdminGlobalSearch } from '@/features/admin-search'
import { logout, useSession } from '@/services/api'
import { resolvePageTitle } from '@/routes/metadata'
import { useTranslation } from 'react-i18next'
import { RealtimeConnectionBadge } from '@/services/realtime'
import { AssistantDock } from '@/features/assistant/AssistantDock'
import { BookOpen, CircleHelp, LayoutDashboard, House } from 'lucide-react'

const studentDestinations = [
  { to: '/student/overview', key: 'nav.overview', icon: LayoutDashboard, active: (path: string) => path === '/student/overview' },
  { to: '/student/accommodation', key: 'nav.book', icon: BookOpen, active: (path: string) => path.startsWith('/student/accommodation') },
  { to: '/student/bookings', key: 'studentAction.manage', icon: House, active: (path: string) => ['/student/bookings', '/student/stay/pass', '/student/roommates', '/student/requests'].some(route => path === route || path.startsWith(route + '/')) },
  { to: '/student/support', key: 'nav.help', icon: CircleHelp, active: (path: string) => path.startsWith('/student/support') || path.startsWith('/student/feedback') },
]

export const roleNames: Record<Role, string> = { STUDENT: 'Student', ADMIN: 'Administrator', STAFF: 'Staff' }
export const roleHome = (role: Role) => '/' + role.toLowerCase()

export function Brand() {
  return <Link to="/" aria-label="CampusSync home" className="inline-flex items-center text-[17px]">
    <CampusSyncBrand markSize={40} textClassName="text-[17px]" />
  </Link>
}

export const disclaimer = 'Unofficial prototype for IIT Patna hybrid programme workflows. No institutional affiliation or approval. All demo records are synthetic.'

export function Workspace() {
  const { t } = useTranslation()
  const session = useSession(state => state.session)
  const location = useLocation()
  const queryClient = useQueryClient()
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  if (!session) return null
  const { user } = session
  const portal = user.role.toLowerCase() as 'student'|'admin'|'staff'
  const page = resolvePageTitle(user.role.toLowerCase() as 'student' | 'admin' | 'staff', location.pathname, location.search)

  async function signOut() {
    setPending(true); setError('')
    try { await logout(); queryClient.clear() }
    catch { setError('Sign-out failed. Please try again.') }
    finally { setPending(false) }
  }

  return <div className="relative min-h-screen overflow-x-clip bg-[#F7F8FC] text-slate-900">
    <div aria-hidden="true" className="workspace-washes pointer-events-none fixed inset-0" />
    <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:left-3 focus:top-3 focus:z-[60] focus:bg-white focus:p-3">{t('accessibility.skip')}</a>
    <TopMenuHeader portal={portal} signOut={signOut} pending={pending}/>
    <main id="main" tabIndex={-1} className={`relative mx-auto max-w-7xl space-y-6 px-4 ${user.role === 'STUDENT' ? 'pb-28 sm:pb-8' : 'pb-7 sm:pb-8'} pt-20 sm:px-6 sm:pt-24`}>
      {user.role==='STUDENT'&&location.pathname !== '/student/overview'&&<div className="text-sm font-medium text-slate-500">{t('portal.student')} <span className="mx-1">/</span><span className="text-slate-800">{page}</span></div>}
      {error&&<ErrorState message={error}/>}
      {user.role === 'ADMIN' && location.pathname !== '/admin' && <AdminGlobalSearch />}
      {user.role === 'ADMIN' && location.pathname !== '/admin' && <div className="flex justify-end"><RealtimeConnectionBadge /></div>}
      <Outlet />
    </main>
    {user.role === 'STUDENT' && <nav aria-label={t('portal.student')} className="fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 px-2 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] shadow-[0_-4px_20px_rgba(15,23,42,.08)] backdrop-blur sm:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-4 gap-1">{studentDestinations.map(({ to, key, icon: Icon, active }) => {
        const selected = active(location.pathname)
        return <li key={to}><Link to={to} aria-current={selected ? 'page' : undefined} className={`flex min-h-14 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-focus ${selected ? 'bg-blue-50 text-[#03326E]' : 'text-slate-600 hover:bg-slate-50'}`}><Icon size={19} aria-hidden="true"/><span className="max-w-full truncate">{t(key)}</span></Link></li>
      })}</ul>
    </nav>}
    <AssistantDock key={`${user.id}:${user.role}`} user={user} />
    <footer className="relative mx-auto flex max-w-7xl items-center gap-2 px-4 pb-8 text-xs text-slate-500 sm:px-6"><CampusSyncMark size={20} alt="" />CampusSync · Unofficial prototype for IIT Patna hybrid programmes</footer>
  </div>
}
