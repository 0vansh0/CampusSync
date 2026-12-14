import type { Role } from '@campussync/shared'

export type Portal = 'public' | 'login' | 'student' | 'admin' | 'staff'
export type PageLink = { label: string; to?: string; hash?: string }
export type NavGroup = PageLink & { children?: PageLink[] }

export const publicNavigation: NavGroup[] = [
  { label: 'December 2026 Schedule', hash: '#schedule' },
  { label: 'Where You’ll Stay', hash: '#hostels' },
  { label: 'How It Works', hash: '#how-it-works' },
  { label: 'Before You Travel', hash: '#travel' },
  { label: 'FAQ & Help', hash: '#help' },
  { label: 'Student Sign In', to: '/login' },
]

export const portalNavigation: Record<'student' | 'admin' | 'staff', NavGroup[]> = {
  admin: [
    { label: 'Overview', to: '/admin' },
    { label: 'Hostels', to: '/admin/hostels', children: [{ label: 'Inventory overview', to: '/admin/hostels' }, { label: 'Generate rooms', to: '/admin/hostels/generate' }, { label: 'Import inventory', to: '/admin/hostels/import' }, { label: 'Maintenance', to: '/admin/hostels/maintenance' }] },
    { label: 'Students', to: '/admin/students', children: [{ label: 'Directory & IDs', to: '/admin/students' }, { label: 'Import students', to: '/admin/students/import' }] },
    { label: 'Immersions', to: '/admin/immersions', children: [{ label: 'All immersions', to: '/admin/immersions' }, { label: 'Create immersion', to: '/admin/immersions/new' }] },
    { label: 'Arrivals', to: '/admin/immersions/arrival' },
    { label: 'Turnover', to: '/admin/operations' },
    { label: 'Accommodation requests', to: '/admin/accommodation-requests' },
    { label: 'Audit log', to: '/admin/audit' },
    { label: 'Support', to: '/admin/support' },
    { label: 'Student feedback', to: '/admin/feedback' },
    { label: 'Integration health', to: '/admin/integrations' },
    { label: 'Status & Pilot Telemetry', to: '/admin/pilot' },
    { label: 'Guide', to: '/admin/guide' },
    { label: 'Roommate safety reports', to: '/admin/roommate-reports' },
    { label: 'My profile', to: '/admin/profile' },
  ],
  student: [
    { label: 'Overview', to: '/student/overview' },
    { label: 'Book accommodation', to: '/student/accommodation' },
    { label: 'My booking', to: '/student/bookings' },
    { label: 'Accommodation requests', to: '/student/requests' },
    { label: 'My roommates', to: '/student/roommates' },
    { label: 'Digital pass', to: '/student/stay/pass' },
    { label: 'Arrival and departure', to: '/student/bookings?view=arrival' },
    { label: 'Help and support', to: '/student/support' },
    { label: 'Booking history', to: '/student/bookings?view=history' },
    { label: 'Settings', to: '/student/profile' },
  ],
  staff: [
    { label: 'Gate operations', to: '/staff/gate' },
    { label: 'Check-in desk', to: '/staff/check-in' },
    { label: 'Turnover', to: '/staff/turnover' },
    { label: 'Occupancy', to: '/staff/occupancy' },
    { label: 'Support', to: '/staff/support' },
    { label: 'My profile', to: '/staff/profile' },
  ],
}

type RouteTitle = { path: string; title: string; portal?: Portal; exact?: boolean; search?: string }

const routeTitles: RouteTitle[] = [
  { path: '/staff/gate/queue', title: 'Synchronization queue', portal: 'staff', exact: true },
  { path: '/staff/gate', title: 'Gate operations', portal: 'staff', exact: true },
  { path: '/admin/immersions/arrival', title: 'Arrivals', portal: 'admin', exact: true },
  { path: '/student/accommodation', title: 'Book accommodation', portal: 'student', exact: true },
  { path: '/student/stay/pass', title: 'Digital pass', portal: 'student', exact: true },
  { path: '/student/requests', title: 'Accommodation requests', portal: 'student', exact: true },
  { path: '/student/overview', title: 'Overview', portal: 'student', exact: true },
  { path: '/student/roommates', title: 'My roommates', portal: 'student', exact: true },
  { path: '/student', title: 'Overview', portal: 'student', exact: true },
  { path: '/staff/check-in', title: 'Check-in desk', portal: 'staff', exact: true },
  { path: '/staff', title: 'Gate operations', portal: 'staff', exact: true },
  { path: '/staff/check-out', title: 'Turnover', portal: 'staff', exact: true },
  { path: '/staff/turnover', title: 'Turnover', portal: 'staff', exact: true },
  { path: '/staff/hostel', title: 'Occupancy', portal: 'staff', exact: true },
  { path: '/staff/occupancy', title: 'Occupancy', portal: 'staff', exact: true },
  { path: '/admin/operations', title: 'Turnover', portal: 'admin', exact: true },
  { path: '/admin/audit', title: 'Audit log', portal: 'admin', exact: true },
  { path: '/admin/accommodation-requests', title: 'Accommodation requests', portal: 'admin', exact: true },
  { path: '/admin/profile', title: 'My profile', portal: 'admin', exact: true },
  { path: '/admin/pilot', title: 'Status & Pilot Telemetry', portal: 'admin', exact: true },
  { path: '/admin/guide', title: 'Administrator guide', portal: 'admin', exact: true },
  { path: '/student/profile', title: 'My profile', portal: 'student', exact: true },
  { path: '/staff/profile', title: 'My profile', portal: 'staff', exact: true },
  { path: '/student/bookings', title: 'Digital pass', portal: 'student', search: '?view=passes' },
  { path: '/student/bookings', title: 'Booking history', portal: 'student', search: '?view=history' },
  { path: '/student/bookings', title: 'Arrival and departure', portal: 'student', search: '?view=arrival' },
  { path: '/student/bookings', title: 'Book accommodation', portal: 'student', search: '?view=accommodation' },
  { path: '/student/bookings', title: 'My booking', portal: 'student' },
  { path: '/admin/immersions', title: 'Immersions', portal: 'admin' },
  { path: '/admin/hostels', title: 'Hostels', portal: 'admin' },
  { path: '/admin/students', title: 'Students', portal: 'admin' },
  { path: '/admin/support', title: 'Support', portal: 'admin' },
  { path: '/admin/feedback', title: 'Student feedback', portal: 'admin', exact: true },
  { path: '/admin/roommate-reports', title: 'Roommate safety reports', portal: 'admin', exact: true },
  { path: '/student/support', title: 'Help and support', portal: 'student' },
  { path: '/staff/support', title: 'Support', portal: 'staff' },
  { path: '/student/notifications', title: 'Announcements', portal: 'student' },
]

export function resolvePageTitle(portal: Portal, pathname: string, search = '', hash = ''): string {
  if (portal === 'login') return 'Sign in'
  if (portal === 'public') {
    const publicTitles: Record<string, string> = { '#schedule': 'Schedule', '#hostels': 'Hostels', '#how-it-works': 'How it works', '#travel': 'Travel', '#help': 'Help' }
    return publicTitles[hash] ?? 'CampusSync'
  }

  const route = routeTitles.find(item => item.portal === portal && item.search && pathname === item.path && search === item.search)
    ?? routeTitles.find(item => item.portal === portal && !item.search && pathname === item.path
      && (!routeTitles.some(candidate => candidate.portal === portal && candidate.path === item.path && candidate.search)
        || search === '' || search === '?view=bookings'))
  if (route) return route.title

  if (pathname.endsWith('/phases')) return 'Phases'
  if (pathname.endsWith('/eligibility')) return 'Eligibility'
  if (pathname.endsWith('/attendance')) return 'Attendance'
  if (pathname.endsWith('/capacity')) return 'Capacity analysis'
  if (pathname.endsWith('/allocation')) return 'Hostel allocation'
  if (pathname.endsWith('/announcements')) return 'Announcements'
  if (pathname.endsWith('/schedule')) return 'Schedule'
  if (pathname.endsWith('/activity')) return 'Activity history'
  if (pathname.endsWith('/generate')) return 'Generate rooms'
  if (pathname.endsWith('/import')) return pathname.startsWith('/admin/students') ? 'Import students' : 'Import inventory'
  if (pathname.endsWith('/maintenance')) return 'Maintenance'
  if (pathname.includes('/support')) return 'Support'
  if (pathname.includes('/profile')) return 'My profile'
  if (pathname.startsWith('/student/accommodation/')) return 'Book accommodation'
  if (pathname.includes('/students')) return 'Students'
  if (pathname.includes('/hostels')) return portal === 'staff' ? 'Occupancy' : 'Hostels'
  if (pathname.includes('/immersions')) return portal === 'student' ? 'Book accommodation' : 'Immersions'
  return portal === 'admin' ? 'Overview' : portal === 'staff' ? 'Check-in desk' : 'Overview'
}

export const roleHomePath = (role?: Role | null) => role ? `/${role.toLowerCase()}` : '/login'
