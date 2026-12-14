import { lazy, Suspense, useEffect } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom'
import type { Role } from '@campussync/shared'
import { ErrorState, Loading } from '@/components/ui/surfaces'
import { IntroSplash } from '@/components/branding/IntroSplash'
import { Button } from '@/components/ui/button'
import { RouteErrorBoundary } from '@/components/ui/RouteErrorBoundary'
import { useTranslation } from 'react-i18next'
import { restoreSession, useSession } from '@/services/api'

const Login = lazy(() => import('@/features/auth/public').then(module => ({ default: module.Login })))
const PublicNotice = lazy(() => import('@/features/auth/public').then(module => ({ default: module.PublicNotice })))
const Workspace = lazy(() => import('@/layouts/workspace').then(module => ({ default: module.Workspace })))
const DashboardPage = lazy(() => import('@/features/dashboard').then(module => ({ default: module.DashboardPage })))
const ProfilePage = lazy(() => import('@/features/dashboard').then(module => ({ default: module.ProfilePage })))
const InventoryRoutes = lazy(() => import('@/features/hostels/routes'))
const StaffInventory = lazy(() => import('@/features/hostels/routes').then(module => ({ default: module.StaffInventory })))
const ImmersionRoutes = lazy(() => import('@/features/immersion/admin-routes'))
const Academic = lazy(() => import('@/features/immersion/academic').then(module => ({ default: module.Academic })))
const StudentRoutes = lazy(() => import('@/features/immersion/academic').then(module => ({ default: module.StudentRoutes })))
const PortalIndex = lazy(() => import('@/features/immersion/portals').then(module => ({ default: module.PortalIndex })))
const PortalDetails = lazy(() => import('@/features/immersion/portals').then(module => ({ default: module.PortalDetails })))
const StudentPhaseInventoryPage = lazy(() => import('@/features/immersion/student-accommodation').then(module => ({ default: module.StudentPhaseInventoryPage })))
const StudentAccommodationPage = lazy(() => import('@/features/immersion/student-accommodation').then(module => ({ default: module.StudentAccommodationPage })))
const Notifications = lazy(() => import('@/features/immersion/portals').then(module => ({ default: module.Notifications })))
const MyBookings = lazy(() => import('@/features/immersion/portals').then(module => ({ default: module.MyBookings })))
const MyRoommates = lazy(() => import('@/features/immersion/portals').then(module => ({ default: module.MyRoommates })))
const StudentFeedback = lazy(() => import('@/features/immersion/roommate-experience').then(module => ({ default: module.StudentFeedback })))
const FeedbackAnalytics = lazy(() => import('@/features/immersion/roommate-experience').then(module => ({ default: module.FeedbackAnalytics })))
const RoommateSafetyReports = lazy(() => import('@/features/immersion/roommate-experience').then(module => ({ default: module.RoommateSafetyReports })))
const AccommodationRequestsPage = lazy(() => import('@/features/immersion/accommodation-requests').then(module => ({ default: module.AccommodationRequestsPage })))
const AdminAccommodationRequestsPage = lazy(() => import('@/features/immersion/accommodation-requests').then(module => ({ default: module.AdminAccommodationRequestsPage })))
const ArrivalDesk = lazy(() => import('@/features/immersion/arrival-desk'))
const CheckoutDesk = lazy(() => import('@/features/immersion/checkout').then(module => ({ default: module.CheckoutDesk })))
const GateStaffMode = lazy(() => import('@/features/immersion/gate-operations').then(module => ({ default: module.GateStaffHome })))
const GateSyncQueue = lazy(() => import('@/features/immersion/gate-operations').then(module => ({ default: module.GateSyncQueue })))
const Landing = lazy(() => import('@/features/auth/landing').then(module => ({ default: module.Landing })))
const SupportCentre = lazy(() => import('@/features/support').then(module => ({ default: module.SupportCentre })))
const OperationsCentre = lazy(() => import('@/features/support').then(module => ({ default: module.OperationsCentre })))
const SupervisorOperationRecovery = lazy(() => import('@/features/immersion/supervisor-operation-recovery'))
const AdminAuditPage = lazy(() => import('@/features/admin-audit').then(module => ({ default: module.AdminAuditPage })))
const IntegrationsHealth = lazy(() => import('@/features/integrations-health'))
const AdminPilotPage = lazy(() => import('@/features/admin-pilot'))
const AdminGuidePage = lazy(() => import('@/features/admin-guide'))

function SessionUnavailable() {
  const message = useSession(state => state.statusMessage)
  return <main className="mx-auto max-w-xl space-y-4 p-6"><ErrorState message={message ?? 'CampusSync could not verify your session. Try again or sign in.'} retry={() => void restoreSession()} /><Button asChild variant="outline"><Link to="/login">Go to sign in</Link></Button></main>
}

function Guard({ role }: { role: Role }) {
  const session = useSession(state => state.session)
  const status = useSession(state => state.status)
  if (status === 'INITIALIZING') return <main className="mx-auto max-w-xl p-6"><Loading /></main>
  if (status === 'SERVICE_UNAVAILABLE') return <SessionUnavailable />
  if (status === 'UNAUTHENTICATED') return <Navigate to="/login" replace />
  if (!session) return <Navigate to="/login" replace />
  if (session.user.role !== role) return <Navigate to="/unauthorized" replace />
  return <Suspense fallback={<main className="mx-auto max-w-xl p-6"><Loading /></main>}><Workspace /></Suspense>
}

function StudentIndexRedirect() {
  const [searchParams] = useSearchParams()
  return <Navigate to={searchParams.get('view') === 'accommodation' ? '/student/accommodation' : '/student/overview'} replace />
}

export function App() {
  const location = useLocation()
  const { t, i18n } = useTranslation()
  useEffect(() => {
    void restoreSession()
  }, [])

  return <>
    <IntroSplash />
    <RouteErrorBoundary key={location.pathname} title={t('common.unavailable')} message={i18n.language.startsWith('hi') ? 'इस पृष्ठ में समस्या आई। आपके खाते या बुकिंग रिकॉर्ड में कोई बदलाव नहीं हुआ है।' : 'This page encountered a problem. Your account and booking records have not been changed.'} retryLabel={t('common.retry')}><Routes>
    <Route path="/" element={<Suspense fallback={<Loading />}><Landing /></Suspense>} />
    <Route path="/login" element={<Suspense fallback={<Loading />}><Login /></Suspense>} />
    <Route path="/unauthorized" element={<Suspense fallback={<Loading />}><PublicNotice forbidden /></Suspense>} />
    <Route path="/student" element={<Guard role="STUDENT" />}>
      <Route index element={<StudentIndexRedirect />} />
      <Route path="overview" element={<Suspense fallback={<Loading />}><DashboardPage role="STUDENT" /></Suspense>} />
      <Route path="accommodation" element={<Suspense fallback={<Loading />}><StudentAccommodationPage /></Suspense>} />
      <Route path="accommodation/:hostelId" element={<Suspense fallback={<Loading />}><StudentAccommodationPage /></Suspense>} />
      <Route path="accommodation/:hostelId/rooms/:roomId" element={<Suspense fallback={<Loading />}><StudentAccommodationPage /></Suspense>} />
      <Route path="profile" element={<Suspense fallback={<Loading />}><ProfilePage /></Suspense>} />
      <Route path="immersions" element={<Suspense fallback={<Loading />}><PortalIndex /></Suspense>} />
      <Route path="roommates" element={<Suspense fallback={<Loading />}><MyRoommates /></Suspense>} />
      <Route path="feedback" element={<Suspense fallback={<Loading />}><StudentFeedback /></Suspense>} />
      <Route path="immersions/phase/:phaseId" element={<Suspense fallback={<Loading />}><StudentPhaseInventoryPage /></Suspense>} />
      <Route path="immersions/:id" element={<Suspense fallback={<Loading />}><PortalDetails /></Suspense>} />
      <Route path="bookings" element={<Suspense fallback={<Loading />}><MyBookings /></Suspense>} />
      <Route path="stay/pass" element={<Suspense fallback={<Loading />}><MyBookings defaultView="passes" /></Suspense>} />
      <Route path="requests" element={<Suspense fallback={<Loading />}><AccommodationRequestsPage /></Suspense>} />
      <Route path="notifications" element={<Suspense fallback={<Loading />}><Notifications /></Suspense>} />
      <Route path="support" element={<Suspense fallback={<Loading />}><SupportCentre /></Suspense>} />
    </Route>
    <Route path="/admin" element={<Guard role="ADMIN" />}>
      <Route index element={<Suspense fallback={<Loading />}><DashboardPage role="ADMIN" /></Suspense>} />
      <Route path="profile" element={<Suspense fallback={<Loading />}><ProfilePage /></Suspense>} />
      <Route path="import" element={<Navigate to="/admin/hostels/import" replace />} />
      <Route path="bookings" element={<Navigate to="/admin/immersions/bookings" replace />} />
      <Route path="hostels/*" element={<Suspense fallback={<Loading />}><InventoryRoutes /></Suspense>} />
      <Route path="students/*" element={<Suspense fallback={<Loading />}><StudentRoutes /></Suspense>} />
      <Route path="academic" element={<Suspense fallback={<Loading />}><Academic /></Suspense>} />
      <Route path="immersions/*" element={<Suspense fallback={<Loading />}><ImmersionRoutes /></Suspense>} />
      <Route path="operations" element={<Suspense fallback={<Loading />}><OperationsCentre /></Suspense>} />
      <Route path="gate/recovery" element={<Suspense fallback={<Loading />}><SupervisorOperationRecovery /></Suspense>} />
      <Route path="audit" element={<Suspense fallback={<Loading />}><AdminAuditPage /></Suspense>} />
      <Route path="integrations" element={<Suspense fallback={<Loading />}><IntegrationsHealth /></Suspense>} />
      <Route path="pilot" element={<Suspense fallback={<Loading />}><AdminPilotPage /></Suspense>} />
      <Route path="guide" element={<Suspense fallback={<Loading />}><AdminGuidePage /></Suspense>} />
      <Route path="accommodation-requests" element={<Suspense fallback={<Loading />}><AdminAccommodationRequestsPage /></Suspense>} />
      <Route path="support" element={<Suspense fallback={<Loading />}><SupportCentre /></Suspense>} />
      <Route path="feedback" element={<Suspense fallback={<Loading />}><FeedbackAnalytics /></Suspense>} />
      <Route path="roommate-reports" element={<Suspense fallback={<Loading />}><RoommateSafetyReports /></Suspense>} />
    </Route>
    <Route path="/staff" element={<Guard role="STAFF" />}>
      <Route index element={<Navigate to="/staff/gate" replace />} />
      <Route path="gate" element={<Suspense fallback={<Loading />}><GateStaffMode /></Suspense>} />
      <Route path="gate/queue" element={<Suspense fallback={<Loading />}><GateSyncQueue /></Suspense>} />
      <Route path="sync" element={<Navigate to="/staff/gate/queue" replace />} />
      <Route path="scan" element={<Navigate to="/staff/check-in" replace />} />
      <Route path="operations" element={<Navigate to="/staff/hostel" replace />} />
      <Route path="dashboard" element={<Suspense fallback={<Loading />}><DashboardPage role="STAFF" /></Suspense>} />
      <Route path="hostel" element={<Suspense fallback={<Loading />}><StaffInventory /></Suspense>} />
      <Route path="hostel/maintenance" element={<Suspense fallback={<Loading />}><StaffInventory maintenance /></Suspense>} />
      <Route path="immersions" element={<Suspense fallback={<Loading />}><PortalIndex staff /></Suspense>} />
      <Route path="immersions/:id" element={<Suspense fallback={<Loading />}><PortalDetails staff /></Suspense>} />
      <Route path="check-in" element={<Suspense fallback={<Loading />}><ArrivalDesk /></Suspense>} />
      <Route path="check-out" element={<Suspense fallback={<Loading />}><CheckoutDesk /></Suspense>} />
      <Route path="turnover" element={<Navigate to="/staff/check-out" replace />} />
      <Route path="occupancy" element={<Navigate to="/staff/hostel" replace />} />
      <Route path="profile" element={<Suspense fallback={<Loading />}><ProfilePage /></Suspense>} />
      <Route path="support" element={<Suspense fallback={<Loading />}><SupportCentre /></Suspense>} />
    </Route>
    <Route path="*" element={<Suspense fallback={<Loading />}><PublicNotice /></Suspense>} />
    </Routes></RouteErrorBoundary>
  </>
}
