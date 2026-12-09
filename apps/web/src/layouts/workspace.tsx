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
    <main id="main" tabIndex={-1} className="relative mx-auto max-w-7xl space-y-6 px-4 pb-7 pt-20 sm:px-6 sm:pb-8 sm:pt-24">
      {user.role==='STUDENT'&&<div className="text-sm font-medium text-slate-500">{t('portal.student')} <span className="mx-1">/</span><span className="text-slate-800">{page}</span></div>}
      {error&&<ErrorState message={error}/>}
      {user.role === 'ADMIN' && <AdminGlobalSearch />}
      {(user.role === 'ADMIN' || user.role === 'STAFF') && <div className="flex justify-end"><RealtimeConnectionBadge /></div>}
      <Outlet />
    </main>
    <footer className="relative mx-auto flex max-w-7xl items-center gap-2 px-4 pb-8 text-xs text-slate-500 sm:px-6"><CampusSyncMark size={20} alt="" />CampusSync · Unofficial prototype for IIT Patna hybrid programmes</footer>
  </div>
}
