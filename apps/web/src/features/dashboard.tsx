import { useEffect, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Activity, AlertTriangle, ArrowRight, ArrowUpRight, BedDouble, BellRing, Building2, CalendarDays, Check, CheckCircle2, Clock3, Copy, DoorOpen, LogOut, MapPin, Pencil, QrCode, ShieldCheck, UsersRound, Phone, UserRound } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { useQuery } from '@tanstack/react-query'
import type { Dashboard, EventSummary, HostelSummary, Profile, Role, StudentList } from '@campussync/shared'
import { Badge, Card, Empty, ErrorState, Loading, Table } from '@/components/ui/surfaces'
import { authorized, getData, logout, useSession } from '@/services/api'
import { useTranslation } from 'react-i18next'
import { formatLocalizedDate, formatLocalizedNumber } from '@/i18n/format'
import { cleanOverviewUpdate, formatOverviewDateTime, safeOverviewUpdateBody } from '@/features/student-overview-utils'
import { useRealtimeStatus } from '@/services/realtime'
import { StudentPrivacyControls, subscribeToBrowserPush, unsubscribeFromBrowserPush } from '@/features/student-privacy-controls'
import { AdminGlobalSearch } from '@/features/admin-search'
import { RealtimeConnectionBadge } from '@/services/realtime'

const number = { format: formatLocalizedNumber }
const date = { format: (value: Date) => formatLocalizedDate(value, {}, 'Asia/Kolkata') }

type StudentDashboardData = {
  businessNow: string
  student: { name: string; email: string; registrationNo: string; verification: string; academicStatus: string; specializationCode: string | null; semester: { name: string; ordinal: number } | null; batch: { name: string; programme: { name: string; code: string } } } | null
  phaseAssignment: { status: string; message: string; missingFields: string[]; conflictCount: number }
  phase: null | { id: string; eventId: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; checkInOpen: string | null; checkoutDeadline: string | null; turnoverBufferMinutes: number; event: { id: string; name: string; timezone: string; status: string } }
  timeline: Array<{ id: string; eventId: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; checkInOpen: string | null; checkoutDeadline: string | null; turnoverBufferMinutes: number }>
  releasedBeds: number
  booking: { confirmed: number; passes: number; bookedArrival: boolean }
  allotmentProgress: number
  readiness: { score: number; stepsComplete: number; totalSteps: number }
  notifications: Array<{ id: string; title: string; body: string; readAt: string | null; createdAt: string }>
}

type StudentPhaseSummary = {
  eligibility: { state: string; reason: string }
  registration: { attendance: string; accommodation: boolean } | null
  phase: { id: string; eventId: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; bookingOpen: string | null; bookingClose: string | null; registrationOpen: string | null; registrationDeadline: string | null; registrationOpenNow: boolean; bookingOpenNow: boolean; checkInOpen: string | null; checkoutDeadline: string | null; event: { id: string; name: string; timezone: string; instructions: string; status: string } }
}
type StudentBookingSummary = { id: string; reference: string | null; status: string; startsAt: string; endsAt: string; phase: { id: string; name: string }; event: { id: string; name: string; timezone: string; instructions: string }; bed: { label: string; room: { number: string; floor: { label: string; hostel: { name: string }; block: { name: string } | null } } }; admission?: { checkedInAt: string | null; checkout: { departureAt: string } | null } | null }

function useResource<T>(path: string) {
  const userId = useSession(state => state.session?.user.id)
  const realtime = useRealtimeStatus()
  const livePath = /\/(dashboard|overview)$/.test(path)
  return useQuery({ queryKey: [userId, path], queryFn: ({ signal }) => getData<T>(path, signal),
    refetchInterval: livePath && realtime.state !== 'live' ? 20_000 : false, refetchIntervalInBackground: false, refetchOnWindowFocus: true })
}

function Resource<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const query = useResource<T>(path)
  if (query.isPending) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  return <>{children(query.data)}</>
}

function Heading({ title, detail }: { title: string; detail: string }) {
  return <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1><p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p></div>
}

function Events({ events }: { events: EventSummary[] }) {
  if (!events.length) return <Empty>No campus immersion events to display.</Empty>
  return <Table columns={['Event', 'Location', 'Starts', 'Ends', 'Data']}>
    {events.map(event => <tr key={event.id}>
      <td className="font-semibold">{event.name}</td><td>{event.location}</td>
      <td className="whitespace-nowrap">{date.format(new Date(event.startsAt))}</td>
      <td className="whitespace-nowrap">{date.format(new Date(event.endsAt))}</td>
      <td>{event.isDemo ? <Badge>Demo</Badge> : '—'}</td>
    </tr>)}
  </Table>
}

function Hostels({ hostels }: { hostels: HostelSummary[] }) {
  if (!hostels.length) return <Empty>No hostels to display.</Empty>
  return <Table columns={['Hostel', 'Audience', 'Blocks', 'Floors', 'Rooms', 'Beds', 'Data']}>
    {hostels.map(hostel => <tr key={hostel.id}>
      <td className="font-semibold">{hostel.name}</td><td>{hostel.audience}</td><td>{number.format(hostel.blocks)}</td>
      <td>{number.format(hostel.floors)}</td><td>{number.format(hostel.rooms)}</td><td>{number.format(hostel.beds)}</td>
      <td>{hostel.isDemo ? <Badge>Demo inventory</Badge> : '—'}</td>
    </tr>)}
  </Table>
}

const metricIcons = {
  Students: UsersRound, Hostels: Building2, Rooms: DoorOpen, Beds: BedDouble,
  'Campus hostels': Building2, 'Assigned hostels': Building2, 'Upcoming immersions': CalendarDays,
}
const roleHeading: Record<Role, [string, string]> = {
  STUDENT: ['Student dashboard', 'Review upcoming campus immersions and hostel totals for your institute.'],
  ADMIN: ['Campus overview', 'Track student records, hostel inventory and upcoming campus immersion events.'],
  STAFF: ['Staff dashboard', 'See the room and bed totals for your assigned hostel.'],
}

export function DashboardPage({ role }: { role: Role }) {
  if (role === 'STUDENT') return <StudentDashboard />
  if (role === 'ADMIN') return <AdminDashboard />
  const [title, detail] = roleHeading[role]
  return <>
    <Heading title={title} detail={detail} />
    <Resource<Dashboard> path={'/' + role.toLowerCase() + '/dashboard'}>
      {data => <>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {data.metrics.map(item => {
            const Icon = metricIcons[item.label as keyof typeof metricIcons] ?? Activity
            return <Card key={item.label} className="p-5">
              <div className="flex items-center justify-between gap-3"><p className="text-sm font-medium text-slate-600">{item.label}</p><span className="grid size-9 place-items-center rounded-lg bg-blue-50 text-blue-700"><Icon size={17} aria-hidden="true" /></span></div>
              <p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{number.format(item.value)}</p>
            </Card>
          })}
        </div>
        {data.events && <section className="space-y-3"><h2 className="text-lg font-semibold">Upcoming immersions</h2><Events events={data.events} /></section>}
        {role === 'STAFF' && <section className="space-y-3"><h2 className="text-lg font-semibold">Hostel assignment</h2>
          {data.hostel ? <Hostels hostels={[data.hostel]} /> : <Empty>No hostel is assigned to this account.</Empty>}
        </section>}
      </>}
    </Resource>
  </>
}

type AdminOverviewData = {
  event: null | { id: string; name: string; status: string; startsAt: string; endsAt: string; timezone: string; turnover: { startsAt: string; endsAt: string } | null }
  selectedEventId: string | null
  phases: Array<{ id: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; bookingOpen: string | null; bookingClose: string | null; turnoverBufferMinutes: number }>
  selectedPhaseId: string | null
  metrics: { eligibleStudents: number; releasedBeds: number; reservedBeds: number; confirmedBookings: number; waitlisted: number; eligibilityConflicts: number; physicalBeds: number; hostelCount: number; combinedStayCapacity: number; utilization: number; expectedArrivals: number; checkedIn: number }
  hostels: Array<{ id: string; name: string; physicalBeds: number; phases: Array<{ phaseId: string; phaseNumber: number; releasedBeds: number; emergencyReserves: number; confirmedBookings: number; activeHolds: number; remainingBeds: number }> }>
  immersions: Array<{ id: string; name: string; status: string; startsAt: string; endsAt: string; timezone: string; phases: Array<{ turnoverBufferMinutes: number }>; turnoverBufferMinutes: number }>
}

const adminNumber = new Intl.NumberFormat('en-IN')
const dateOnly = (value: string, zone = 'Asia/Kolkata') => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: zone }).format(new Date(value))
const adminDateTime = (value: string, zone = 'Asia/Kolkata') => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: zone }).format(new Date(value))

function AdminDashboard() {
  const [eventId, setEventId] = useState('')
  const [phaseId, setPhaseId] = useState('')
  const reduceMotion = useReducedMotion()
  const queryParams = new URLSearchParams()
  if (eventId) queryParams.set('eventId', eventId)
  if (phaseId) queryParams.set('phaseId', phaseId)
  const query = useResource<AdminOverviewData>('/admin/overview' + (queryParams.size ? '?' + queryParams.toString() : ''))
  if (query.isPending) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  const data = query.data
  if (!data.event) return <div className="rounded-3xl border border-white bg-white/90 p-8"><Heading title="Campus overview" detail="No managed immersions are available yet." /><p className="mt-4 text-sm text-slate-600">Create an immersion to see phase capacity and operational activity here.</p><Link className="mt-4 inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-medium text-white" to="/admin/immersions/new">Create an immersion</Link></div>
  const timezone = data.event.timezone || 'Asia/Kolkata'
  const selectedPhases = phaseId ? data.phases.filter(phase => phase.id === phaseId) : data.phases
  const formatter = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: timezone })
  const phaseLabel = (phase: AdminOverviewData['phases'][number]) => `${formatter.format(new Date(phase.accommodationStart))}–${formatter.format(new Date(phase.accommodationEnd))}`
  const activeHolds = data.hostels.reduce((sum, hostel) => sum + hostel.phases.filter(phase => selectedPhases.some(selected => selected.id === phase.phaseId)).reduce((phaseSum, phase) => phaseSum + phase.activeHolds, 0), 0)
  const remainingBeds = Math.max(0, data.metrics.releasedBeds - data.metrics.confirmedBookings - activeHolds)
  const activeOrNextPhase = selectedPhases.find(phase => phase.bookingOpen && phase.bookingClose && Date.parse(phase.bookingOpen) <= Date.now() && Date.parse(phase.bookingClose) > Date.now())
    ?? selectedPhases.find(phase => phase.bookingOpen && Date.parse(phase.bookingOpen) > Date.now())
    ?? selectedPhases[0]
  const windowStart = activeOrNextPhase?.bookingOpen ? Date.parse(activeOrNextPhase.bookingOpen) : NaN
  const windowEnd = activeOrNextPhase?.bookingClose ? Date.parse(activeOrNextPhase.bookingClose) : NaN
  const now = Date.now()
  const windowProgress = Number.isFinite(windowStart) && Number.isFinite(windowEnd) && windowEnd > windowStart ? Math.round(Math.max(0, Math.min(1, (now - windowStart) / (windowEnd - windowStart))) * 100) : 0
  const windowStatus = !activeOrNextPhase?.bookingOpen ? 'Booking window not configured'
    : now < windowStart ? `Opens ${adminDateTime(activeOrNextPhase.bookingOpen, timezone)} IST`
      : now < windowEnd ? 'Booking open now' : 'Booking window closed'
  const turnoverFrom = data.event.turnover?.startsAt ?? (data.phases.length > 1 ? data.phases[0].accommodationEnd : null)
  const turnoverTo = data.event.turnover?.endsAt ?? (data.phases.length > 1 ? data.phases[1].accommodationStart : null)
  const totalTurnover = data.phases.reduce((max, phase) => Math.max(max, phase.turnoverBufferMinutes), 0)
  const gaugeValue = Math.max(0, Math.min(100, data.metrics.utilization))
  const motionProps = reduceMotion ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, whileHover: { y: -2 }, transition: { duration: .28 } }
  const stats = [
    { title: 'Eligible students', value: data.metrics.eligibleStudents, subtitle: phaseId ? 'In selected phase' : 'Distinct across selected phases', icon: UsersRound, tint: 'bg-indigo-50 text-indigo-700' },
    { title: 'Released beds', value: data.metrics.releasedBeds, subtitle: `From ${adminNumber.format(data.metrics.physicalBeds)} physical beds`, icon: BedDouble, tint: 'bg-sky-50 text-sky-700' },
    { title: 'Confirmed bookings', value: data.metrics.confirmedBookings, subtitle: `${adminNumber.format(remainingBeds)} remaining released beds`, icon: CheckCircle2, tint: 'bg-emerald-50 text-emerald-700' },
    { title: 'Waitlist & conflicts', value: `${adminNumber.format(data.metrics.waitlisted)} · ${adminNumber.format(data.metrics.eligibilityConflicts)}`, subtitle: 'Waitlisted · eligibility conflicts', icon: AlertTriangle, tint: 'bg-amber-50 text-amber-700' },
  ]

  return <div className="space-y-5">
    <div className="space-y-3 border-b border-slate-200/70 pb-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><p className="text-sm font-medium text-slate-500">Campus overview</p><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">{data.event.name}</h1><p className="mt-1 text-sm text-slate-600">Phase operations, physical capacity and student reservations.</p></div>
        <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-end">
          <AdminGlobalSearch />
          <RealtimeConnectionBadge />
        </div>
      </div>
      <div className="flex flex-col items-stretch gap-2 sm:flex-row sm:items-center sm:justify-end">
        <label className="space-y-1 text-xs font-medium text-slate-500">Immersion<select aria-label="Select immersion" value={eventId || data.event.id} onChange={event => { setEventId(event.target.value); setPhaseId('') }} className="block min-h-10 w-full min-w-56 rounded-xl border border-slate-200/80 bg-white px-3 text-sm text-slate-800 focus:border-slate-900 sm:w-auto">{data.immersions.map(item => <option key={item.id} value={item.id}>{item.name} · {item.status.toLowerCase().replaceAll('_', ' ')}</option>)}</select></label>
        <div role="group" aria-label="Filter dashboard by phase" className="flex max-w-full gap-1 overflow-x-auto rounded-full border border-white/80 bg-white/75 p-1.5 shadow-sm backdrop-blur-md">
          {[{ id: '', label: 'All phases' }, ...data.phases.map(phase => ({ id: phase.id, label: `Phase ${phase.number} (${phaseLabel(phase)})` }))].map(option => <button key={option.id || 'all'} type="button" aria-pressed={phaseId === option.id} onClick={() => setPhaseId(option.id)} className={`min-h-9 shrink-0 rounded-full px-3 text-xs font-semibold transition-colors sm:px-4 sm:text-sm ${phaseId === option.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{option.label}</button>)}
        </div>
      </div>
    </div>

    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <section aria-label="Immersion operational metrics" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {stats.map(({ title, value, subtitle, icon: Icon, tint }, index) => <motion.article key={title} {...motionProps} transition={reduceMotion ? undefined : { delay: index * .04, duration: .28 }} className="rounded-3xl border border-white bg-white/95 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
            <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{title}</p><span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tint}`}><Icon size={17} aria-hidden="true" /></span></div><p className="mt-4 break-words text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{typeof value === 'number' ? adminNumber.format(value) : value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p>
          </motion.article>)}
        </section>

        <motion.section {...motionProps} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Hostel capacity & phase reuse</h2><p className="mt-1 text-sm text-slate-500">Physical inventory vs. non-overlapping phase allocations</p></div><Link to="/admin/hostels" aria-label="Open hostel inventory" className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight size={17} aria-hidden="true" /></Link></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl bg-slate-50/90 p-4"><p className="text-xs font-medium text-slate-500">Physical bed inventory</p><div className="mt-1 flex items-baseline justify-between gap-2"><p className="text-2xl font-semibold tabular-nums">{adminNumber.format(data.metrics.physicalBeds)}</p><span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600">{data.metrics.hostelCount} hostels</span></div></div>
            <div className="rounded-2xl bg-indigo-50/80 p-4"><p className="text-xs font-medium text-slate-500">Phase stay capacity</p><div className="mt-1 flex items-baseline justify-between gap-2"><p className="text-2xl font-semibold tabular-nums">{adminNumber.format(data.metrics.combinedStayCapacity)}</p><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">{data.metrics.physicalBeds ? `${Math.round((data.metrics.combinedStayCapacity / data.metrics.physicalBeds - 1) * 100)}% reuse` : '—'}</span></div></div>
          </div>
          <CapacityBars hostels={data.hostels} selectedPhases={selectedPhases} />
          <div className="mt-4 flex flex-wrap gap-4 border-t border-slate-100 pt-3 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-slate-300" />Physical beds</span>{selectedPhases.map(phase => <span key={phase.id} className="inline-flex items-center gap-1.5"><i className={`size-2.5 rounded-full ${phase.number === 1 ? 'bg-indigo-200' : 'bg-indigo-600'}`} />Phase {phase.number} release</span>)}</div>
        </motion.section>

        <section className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md sm:p-6">
          <div className="flex items-center justify-between gap-3"><div><h2 className="text-base font-semibold">Immersion schedule</h2><p className="mt-1 text-sm text-slate-500">Published campus events and upcoming programme dates</p></div><Link to="/admin/immersions" className="text-sm font-medium text-indigo-700 hover:underline">All immersions</Link></div>
          <div className="mt-3 divide-y divide-slate-100">{data.immersions.length ? data.immersions.map(item => <article key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"><div><h3 className="font-medium">{item.name}</h3><p className="mt-1 text-xs text-slate-500">{dateOnly(item.startsAt, item.timezone)} – {dateOnly(item.endsAt, item.timezone)}{item.phases.length ? ` · ${item.phases.length} ${item.phases.length === 1 ? 'phase' : 'phases'}${item.turnoverBufferMinutes ? ` · ${Math.round(item.turnoverBufferMinutes / 60)}h turnover` : ''}` : ''}</p></div><div className="flex items-center gap-3"><span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${item.status === 'PUBLISHED' || item.status === 'BOOKING_OPEN' ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-600'}`}>{item.status === 'PUBLISHED' ? 'Published' : item.status === 'DRAFT' ? 'Draft' : item.status.replaceAll('_', ' ')}</span><Link to={`/admin/immersions/${item.id}`} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">Manage phases <ArrowRight size={15} aria-hidden="true" /></Link></div></article>) : <p className="py-3 text-sm text-slate-500">No featured upcoming immersions are available.</p>}</div>
        </section>
      </div>

      <aside className="flex flex-col gap-5 lg:col-span-4">
        <motion.section {...motionProps} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Phase window status</h2><p className="mt-1 text-sm text-slate-500">{activeOrNextPhase ? `Phase ${activeOrNextPhase.number} · ${windowStatus}` : 'No phase selected'}</p></div><Link to="/admin/immersions" aria-label="Manage immersion phases" className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight size={17} aria-hidden="true" /></Link></div>
          <div className="mt-5 h-7 overflow-hidden rounded-xl bg-slate-100 p-1"><motion.div initial={reduceMotion ? false : { width: 0 }} animate={{ width: `${windowProgress}%` }} transition={reduceMotion ? { duration: 0 } : { duration: .7, ease: 'easeOut' }} className="relative h-full rounded-lg bg-indigo-500" style={{ backgroundImage: 'repeating-linear-gradient(135deg,rgba(255,255,255,.18) 0px,rgba(255,255,255,.18) 5px,transparent 5px,transparent 10px)' }}><span className="sr-only">Booking window {windowProgress}% elapsed</span></motion.div></div>
          <div className="mt-2 flex justify-between text-xs text-slate-500"><span>{windowStatus}</span><span>{windowProgress}% elapsed</span></div>
          <div className="mt-5 rounded-2xl bg-amber-50/80 p-4"><p className="text-sm font-semibold text-slate-800">{totalTurnover ? `${Math.round(totalTurnover / 60)}-hour turnover buffer` : 'Turnover schedule'}</p><p className="mt-1 text-sm text-slate-600">{turnoverFrom && turnoverTo ? `${adminDateTime(turnoverFrom, timezone)} – ${adminDateTime(turnoverTo, timezone)} IST` : 'No turnover window configured.'}</p></div>
          <Link to="/admin/immersions" className="mt-5 flex min-h-11 items-center justify-center rounded-full bg-slate-900 px-4 py-3 text-sm font-medium text-white transition-colors hover:bg-slate-800">Configure phases & windows</Link>
        </motion.section>

        <motion.section {...motionProps} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
          <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Reservation utilization</h2><p className="mt-1 text-sm text-slate-500">Confirmed beds vs. released phase inventory</p></div><Link to="/admin/immersions/bookings" aria-label="Open reservation management" className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight size={17} aria-hidden="true" /></Link></div>
          <div className="relative mx-auto mt-4 h-36 w-64 max-w-full"><svg viewBox="0 0 240 145" className="h-full w-full" role="img" aria-label={`Reservation utilization ${gaugeValue.toFixed(1)} percent`}>
            {Array.from({ length: 22 }, (_, index) => { const angle = Math.PI + (Math.PI * index) / 21; const cx = 120 + 88 * Math.cos(angle); const cy = 124 + 88 * Math.sin(angle); const active = index < Math.round((gaugeValue / 100) * 22); return <line key={index} x1={cx - 5 * Math.sin(angle)} y1={cy + 5 * Math.cos(angle)} x2={cx + 5 * Math.sin(angle)} y2={cy - 5 * Math.cos(angle)} stroke={active ? '#6366F1' : '#E2E8F0'} strokeWidth="7" strokeLinecap="round" /> })}
          </svg><span className="absolute left-1/2 top-[39%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{gaugeValue.toFixed(1)}%</span><div className="absolute inset-x-0 bottom-0 text-center"><p className="text-3xl font-semibold tracking-tight tabular-nums">{gaugeValue.toFixed(1)}%</p><p className="mt-0.5 text-xs text-slate-500">of released beds confirmed</p></div></div>
          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Expected arrivals</p><p className="mt-1 text-lg font-semibold tabular-nums">{adminNumber.format(data.metrics.expectedArrivals)}</p></div><div><p className="text-xs text-slate-500">Checked in</p><p className="mt-1 text-lg font-semibold tabular-nums">{adminNumber.format(data.metrics.checkedIn)}</p></div></div>
        </motion.section>
      </aside>
    </div>
  </div>
}

function CapacityBars({ hostels, selectedPhases }: { hostels: AdminOverviewData['hostels']; selectedPhases: AdminOverviewData['phases'] }) {
  const maxValue = Math.max(1, ...hostels.map(hostel => hostel.physicalBeds))
  if (!hostels.length) return <p className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">No hostel inventory is available for this institute.</p>
  return <div className="mt-5 grid grid-cols-2 gap-4 border-b border-slate-100 pb-5 sm:grid-cols-3">
    {hostels.map(hostel => <div key={hostel.id} className="min-w-0 rounded-2xl bg-slate-50/60 px-3 pb-3 pt-4">
      <div className="flex h-36 items-end justify-center gap-2" aria-label={`${hostel.name} capacity comparison`}>
        <Bar value={hostel.physicalBeds} max={maxValue} color="bg-slate-300" label="Physical" title={`${hostel.name} · ${hostel.physicalBeds} physical beds`} />
        {selectedPhases.map(phase => { const allocation = hostel.phases.find(item => item.phaseId === phase.id); const value = allocation?.releasedBeds ?? 0; const used = allocation?.confirmedBookings ?? 0; const reserved = allocation?.emergencyReserves ?? 0; const remaining = Math.max(0, value - used - (allocation?.activeHolds ?? 0)); return <Bar key={phase.id} value={value} max={maxValue} color={phase.number === 1 ? 'bg-indigo-200' : 'bg-indigo-600'} label={`P${phase.number}`} title={`${hostel.name} · Phase ${phase.number}: ${value} released, ${used} confirmed, ${reserved} emergency reserve, ${remaining} remaining`} /> })}
      </div><p className="mt-3 truncate text-center text-xs font-semibold text-slate-700" title={hostel.name}>{hostel.name}</p>
    </div>)}
  </div>
}

function Bar({ value, max, color, label, title }: { value: number; max: number; color: string; label: string; title: string }) {
  const height = value ? Math.max(6, value / max * 100) : 2
  return <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={title}>
    <span className="text-[10px] font-medium tabular-nums text-slate-500">{adminNumber.format(value)}</span><div className={`w-full max-w-8 rounded-full ${color}`} style={{ height: `${height}%` }} /><span className="text-[10px] text-slate-400">{label}</span>
  </div>
}

function StudentDashboard() {
  const { t } = useTranslation()
  const query = useResource<StudentDashboardData>('/student/dashboard')
  const phases = useResource<{ items: StudentPhaseSummary[] }>('/immersion/student/phases')
  const bookings = useResource<{ items: StudentBookingSummary[] }>('/immersion/student/bookings')
  const queryClient = useQueryClient()
  const currentUserId = useSession(state => state.session?.user.id)
  const [savingAttendance, setSavingAttendance] = useState(false)
  const [attendanceError, setAttendanceError] = useState('')
  if (query.isPending || phases.isPending || bookings.isPending) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  if (phases.isError) return <ErrorState message={phases.error.message} retry={() => void phases.refetch()} />
  if (bookings.isError) return <ErrorState message={bookings.error.message} retry={() => void bookings.refetch()} />

  const data = query.data
  const student = data.student
  const eligiblePhases = phases.data.items
  const phaseRecord = data.phase ? eligiblePhases.find(item => item.phase.id === data.phase?.id) : undefined
  const phase = data.phase
  const timezone = phase?.event.timezone ?? 'Asia/Kolkata'
  const allBookings = bookings.data.items
  const validBookings = allBookings.filter(item => ['HOLD', 'CONFIRMED', 'WAITLISTED'].includes(item.status))
  const currentBooking = validBookings.find(item => item.status === 'CONFIRMED' && phase && Date.parse(item.startsAt) < Date.parse(phase.accommodationEnd) && Date.parse(item.endsAt) > Date.parse(phase.accommodationStart))
    ?? validBookings.find(item => item.status === 'CONFIRMED') ?? validBookings.find(item => item.status === 'HOLD') ?? validBookings.find(item => item.status === 'WAITLISTED') ?? null
  const registration = phaseRecord?.registration ?? null
  const attending = registration?.attendance === 'ATTENDING'
  const recordedAttendance = !!registration
  const phaseStartDate = phase ? phase.checkInOpen ?? phase.accommodationStart : null
  const phaseEndDate = phase ? phase.checkoutDeadline ?? phase.accommodationEnd : null
  const registrationOpen = phaseRecord?.phase.registrationOpenNow === true
  const checkedInAt = currentBooking?.admission?.checkedInAt
  const checkedOutAt = currentBooking?.admission?.checkout?.departureAt

  async function confirmAttendance() {
    if (!phaseRecord) return
    setAttendanceError('')
    setSavingAttendance(true)
    try {
      await authorized(`/immersion/student/phases/${phaseRecord.phase.id}/attendance`, { method: 'PUT', body: JSON.stringify({ attendance: 'ATTENDING', accommodation: true, arrival: null, departure: null, request: null }) })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [currentUserId, '/student/dashboard'] }),
        queryClient.invalidateQueries({ queryKey: [currentUserId, '/immersion/student/phases'] }),
        queryClient.invalidateQueries({ queryKey: [currentUserId, '/immersion/student/bookings'] }),
      ])
    } catch (error) {
      setAttendanceError(error instanceof Error ? error.message : 'Attendance could not be confirmed. Please try again.')
    } finally { setSavingAttendance(false) }
  }

  const assignmentLabels: Record<string, string> = { PROFILE_MISSING: 'Profile not linked', ACADEMIC_INCOMPLETE: 'Academic details incomplete', VERIFICATION_PENDING: 'Verification pending', VERIFICATION_REJECTED: 'Verification needs attention', NO_ACTIVE_IMMERSION: 'No active immersion', NO_MATCHING_RULE: 'No matching phase', RECALCULATION_REQUIRED: 'Assignment pending review', ELIGIBILITY_CONFLICT: 'Eligibility conflict' }
  const bookingStatus = currentBooking?.status === 'CONFIRMED' ? checkedOutAt ? 'Completed' : checkedInAt ? 'Checked in' : 'Confirmed' : currentBooking?.status === 'HOLD' ? 'In progress' : !phase ? assignmentLabels[data.phaseAssignment.status] ?? 'Phase not assigned' : attending ? 'Attendance confirmed' : recordedAttendance ? 'Response saved' : 'Attendance needed'

  const arrivalAt = currentBooking?.startsAt ?? phaseStartDate
  const departureAt = currentBooking?.endsAt ?? phaseEndDate
  const ticketDateTime = (value: string | null) => value ? formatOverviewDateTime(value, timezone) : t('student.datesPending')
  const programme = student?.batch.programme.code || student?.batch.programme.name || t('student.academicUnavailable')
  const programmeMeta = [programme, student?.specializationCode].filter(Boolean).join(' · ')
  const updates = data.notifications.map(note => {
    const title = cleanOverviewUpdate(note.title)
    const body = cleanOverviewUpdate(note.body)
    const content = `${title} ${body}`.toLowerCase()
    const status = /cancel|expired|declined|rejected/.test(content) ? 'CANCELLED'
      : /confirm|confirmed|approved|accepted|ready|issued/.test(content) ? 'CONFIRMED'
        : /review|pending|awaiting|submitted|request/.test(content) ? 'IN REVIEW' : 'UPDATE'
    return { ...note, title, body: safeOverviewUpdateBody(body, status === 'CANCELLED'), status }
  }).filter(note => note.title || note.body).slice(0, 3)
  const passReady = !!currentBooking && currentBooking.status === 'CONFIRMED' && data.booking.passes > 0
  const attendanceLabel = attending ? 'Attendance confirmed' : recordedAttendance ? 'Attendance response recorded' : 'Attendance not recorded'
  const bookingSummary = currentBooking?.status === 'CONFIRMED'
    ? `${currentBooking.bed.room.floor.hostel.name}, room ${currentBooking.bed.room.number}, bed ${currentBooking.bed.label}.`
    : currentBooking?.status === 'HOLD' ? 'Your bed is on temporary hold; finish confirmation to secure it.'
      : currentBooking?.status === 'WAITLISTED' ? 'You are on the waitlist; a bed is not confirmed.'
        : 'No active booking is recorded for your assigned phase.'

  return <div className="-mx-4 min-h-[calc(100vh-5rem)] bg-[#F3F4F6] px-4 py-6 sm:-mx-6 sm:min-h-[calc(100vh-6rem)] sm:px-6 sm:py-8">
    <div className="mx-auto max-w-5xl space-y-8 sm:space-y-10">
      <header>
        <h1 className="font-serif text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">{t('student.greeting', { name: student?.name ?? 'there' })}</h1>
        <p className="mt-2 text-sm text-slate-600 sm:text-base">{t('student.tagline')}</p>
      </header>

      <section aria-label="Student stay pass" className="relative grid overflow-hidden rounded-2xl bg-[#0B2A5B] text-white shadow-[0_18px_45px_rgba(11,42,91,0.16)] md:grid-cols-[7fr_3fr]">
        <div className="p-6 sm:p-8 lg:p-10">
          <p className="text-xs font-semibold tracking-[0.16em] text-sky-200">{'STAY PASS · ' + (phase?.event.name ?? currentBooking?.event.name ?? 'Campus immersion').toUpperCase()}</p>
          <h2 className="mt-3 font-serif text-3xl font-bold tracking-tight sm:text-4xl">{currentBooking?.phase.name ?? (phase ? t('student.phase', { number: phase.number }) : 'Phase pending')}</h2>
          <p className="mt-1 text-sm text-sky-100">{currentBooking?.status === 'CONFIRMED' ? bookingStatus : currentBooking?.status === 'HOLD' ? 'Temporary bed hold' : currentBooking?.status === 'WAITLISTED' ? 'Waitlist status' : data.phaseAssignment.message}</p>
          <div className="mt-8 grid gap-5 border-t border-white/15 pt-5 sm:grid-cols-2">
            <div><p className="text-xs font-bold tracking-[0.14em] text-sky-200">ARRIVE</p><p className="mt-1 font-semibold">{ticketDateTime(arrivalAt)}</p></div>
            <div><p className="text-xs font-bold tracking-[0.14em] text-sky-200">DEPART</p><p className="mt-1 font-semibold">{ticketDateTime(departureAt)}</p></div>
          </div>
          {attendanceError && <p role="alert" className="mt-4 text-sm text-rose-100">{attendanceError}</p>}
        </div>

        <div className="relative flex flex-col justify-between gap-5 border-t border-dashed border-white/25 p-6 md:border-l md:border-t-0 md:p-7">
          <span aria-hidden="true" className="absolute -left-3 top-0 hidden size-6 -translate-y-1/2 rounded-full bg-[#F3F4F6] md:block" />
          <span aria-hidden="true" className="absolute -left-3 bottom-0 hidden size-6 translate-y-1/2 rounded-full bg-[#F3F4F6] md:block" />
          <div className="grid grid-cols-2 gap-x-4 gap-y-4 md:grid-cols-1">
            <div><p className="text-xs font-bold tracking-[0.14em] text-sky-200">ROLL NUMBER</p><p className="mt-1 break-words text-sm font-semibold">{student?.registrationNo ?? t('student.notRecorded')}</p></div>
            <div><p className="text-xs font-bold tracking-[0.14em] text-sky-200">PROGRAMME</p><p className="mt-1 break-words text-sm font-semibold">{programmeMeta || t('student.notRecorded')}</p></div>
            <div><p className="text-xs font-bold tracking-[0.14em] text-sky-200">SEMESTER</p><p className="mt-1 text-sm font-semibold">{student?.semester?.name ?? t('student.notRecorded')}</p></div>
          </div>
          <div>
            <p className="mb-4 flex items-center gap-2 text-xs font-medium text-sky-100"><span className={`size-2 rounded-full ${attending ? 'bg-[#22C55E]' : 'bg-amber-400'}`} />{attendanceLabel}</p>
            {phase && !attending && !currentBooking && (registrationOpen
              ? <button type="button" onClick={() => void confirmAttendance()} disabled={savingAttendance} className="mb-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-white/35 px-4 text-sm font-semibold text-white hover:bg-white/10 disabled:opacity-60">{savingAttendance ? t('studentAction.saving') : t('studentAction.attendance')}</button>
              : <Link to="/student/support" className="mb-3 inline-flex min-h-10 w-full items-center justify-center rounded-xl border border-white/35 px-4 text-sm font-semibold text-white hover:bg-white/10">{t('studentAction.support')}</Link>)}
            <Link to="/student/bookings" className="inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-white px-4 py-3 text-sm font-bold text-[#0B2A5B] transition-colors hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#0B2A5B]">View my booking</Link>
          </div>
        </div>
      </section>

      <nav aria-label="Stay actions" className="grid grid-cols-1 gap-6 md:grid-cols-3 md:gap-8">
        {[
          { title: 'My booking', detail: bookingSummary, to: '/student/bookings' },
          { title: 'Digital pass', detail: passReady ? 'QR pass ready' : currentBooking?.status === 'CONFIRMED' ? 'Pass not yet available.' : 'A confirmed booking is required for a pass.', to: '/student/stay/pass' },
          { title: 'Arrival and departure', detail: `Check-in ${ticketDateTime(arrivalAt)}. Checkout ${ticketDateTime(departureAt)}.`, to: '/student/bookings?view=arrival' },
        ].map(item => <Link key={item.title} to={item.to} className="group border-t-2 border-[#0B2A5B] pt-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">
          <span className="flex items-center justify-between gap-3 font-serif text-lg font-bold text-slate-900">{item.title}<ArrowRight size={17} aria-hidden="true" className="shrink-0 transition-transform group-hover:translate-x-1" /></span>
          <span className="mt-2 block text-sm leading-relaxed text-slate-600">{item.detail}</span>
        </Link>)}
      </nav>

      <section aria-label="Latest status updates" className="border-t border-slate-300/80 pt-6">
        <div className="grid grid-cols-1 gap-5 md:grid-cols-3 md:gap-8">
          {updates.length ? updates.map(note => <article key={note.id} className="min-w-0">
            <p className={`text-xs font-bold tracking-[0.12em] ${note.status === 'CONFIRMED' ? 'text-emerald-700' : note.status === 'IN REVIEW' ? 'text-amber-700' : note.status === 'CANCELLED' ? 'text-slate-500' : 'text-indigo-700'}`}>{note.status}</p>
            <h2 className="mt-2 line-clamp-2 font-semibold text-slate-900">{note.title || 'Update'}</h2>
            <p className="mt-1 line-clamp-2 text-sm text-slate-600">{note.body || 'Details are not available.'}</p>
          </article>) : <p className="text-sm text-slate-600">No recent updates are available.</p>}
        </div>
        <Link to="/student/notifications" className="mt-5 inline-flex text-sm font-semibold text-indigo-700 hover:text-indigo-900">View all updates <ArrowRight size={15} className="ml-1" aria-hidden="true" /></Link>
      </section>

      <footer className="flex flex-col justify-between gap-4 border-t border-slate-300/80 pt-5 text-xs text-slate-600 sm:flex-row sm:items-center">
        <nav aria-label="Student links" className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Link className="hover:text-slate-950" to="/student/accommodation">Book accommodation</Link><span aria-hidden="true">·</span>
          <Link className="hover:text-slate-950" to="/student/roommates">My roommates</Link><span aria-hidden="true">·</span>
          <Link className="hover:text-slate-950" to="/student/support">Help and support</Link><span aria-hidden="true">·</span>
          <Link className="hover:text-slate-950" to="/student/bookings?view=history">Booking history</Link><span aria-hidden="true">·</span>
          <Link className="hover:text-slate-950" to="/student/profile">Settings</Link>
        </nav>
        <p className="shrink-0">Unofficial prototype for IIT Patna hybrid programmes.</p>
      </footer>
    </div>
  </div>
}
export function HostelOverview({ staff = false }: { staff?: boolean }) {
  return <>
    <Heading title={staff ? 'Assigned hostel' : 'Hostel inventory'} detail={staff ? 'Review the inventory associated with your hostel assignment.' : 'Review blocks, floors, rooms and beds by hostel.'} />
    {staff ? <Resource<Dashboard> path="/staff/dashboard">{data => data.hostel ? <Hostels hostels={[data.hostel]} /> : <Empty>No hostel is assigned to this account.</Empty>}</Resource>
      : <Resource<HostelSummary[]> path="/admin/hostels">{hostels => <Hostels hostels={hostels} />}</Resource>}
  </>
}

export function ImmersionOverview() {
  return <><Heading title="Immersions" detail="Review campus events and their scheduled dates in India Standard Time." /><Resource<EventSummary[]> path="/admin/immersions">{events => <Events events={events} />}</Resource></>
}

export function StudentOverview() {
  return <><Heading title="Students" detail="Review student records, cohort and programme details." />
    <Resource<StudentList> path="/admin/students">{({ total, students }) => students.length ? <>
      <p className="text-sm text-slate-600">Showing {number.format(students.length)} of {number.format(total)} students</p>
      <Table columns={['Registration', 'Student', 'Programme', 'Cohort', 'Data']}>
        {students.map(student => <tr key={student.registrationNo}>
          <td className="whitespace-nowrap">{student.registrationNo}</td>
          <td><p className="font-semibold">{student.user.name}</p><p className="text-xs text-slate-600">{student.user.email}</p></td>
          <td>{student.batch.programme.name}</td><td>{student.batch.name}</td><td>{student.user.isDemo ? <Badge>Demo</Badge> : '—'}</td>
        </tr>)}
      </Table>
    </> : <Empty>No student records to display.</Empty>}</Resource>
  </>
}

export function ProfilePage() {
  return <Resource<AdminProfileData> path="/profile">{profile => <div className="space-y-5">
    {profile.role==='ADMIN' ? <AdminProfile key={profile.id} profile={profile}/> : profile.role==='STUDENT' ? <StudentProfile key={profile.id} profile={profile}/> : <>
      <Heading title="My profile" detail="Review the details associated with your account."/>
      <Card className="max-w-3xl p-5 sm:p-6"><div className="flex items-center gap-2"><MapPin size={17} aria-hidden="true"/><h2 className="text-lg font-semibold">Account details</h2>{profile.isDemo&&<Badge>Demo</Badge>}</div>
        <dl className="mt-5 grid gap-5 sm:grid-cols-2"><div><dt className="text-xs font-semibold text-slate-600">Name</dt><dd className="mt-1 text-sm">{profile.name}</dd></div><div><dt className="text-xs font-semibold text-slate-600">Email address</dt><dd className="mt-1 break-words text-sm">{profile.email}</dd></div>
          {profile.student&&<><div><dt className="text-xs font-semibold text-slate-600">Registration number</dt><dd className="mt-1 text-sm">{profile.student.registrationNo}</dd></div><div><dt className="text-xs font-semibold text-slate-600">Institute</dt><dd className="mt-1 text-sm">{profile.student.batch.programme.institute.name}</dd></div><div><dt className="text-xs font-semibold text-slate-600">Programme</dt><dd className="mt-1 text-sm">{profile.student.batch.programme.name}</dd></div><div><dt className="text-xs font-semibold text-slate-600">Cohort</dt><dd className="mt-1 text-sm">{profile.student.batch.name}</dd></div></>}
          {profile.staff&&<><div><dt className="text-xs font-semibold text-slate-600">Position</dt><dd className="mt-1 text-sm">{profile.staff.title}</dd></div><div><dt className="text-xs font-semibold text-slate-600">Assigned hostel</dt><dd className="mt-1 text-sm">{profile.staff.hostel?.name??'Unassigned'}</dd></div></>}
        </dl>
      </Card>
    </>}
    <CommunicationPreferences />
    {profile.role === 'STUDENT' && <StudentPrivacyControls />}
  </div>}</Resource>
}

type CommunicationChannelState = { enabled: boolean; verified: boolean; consented: boolean; available: boolean }
type CommunicationPreferencesData = { channels: { email: CommunicationChannelState; sms: CommunicationChannelState; whatsapp: CommunicationChannelState; push: CommunicationChannelState & { configured?: boolean } } }

function CommunicationPreferences() {
  const { t } = useTranslation()
  const userId = useSession(state => state.session?.user.id)
  const queryClient = useQueryClient()
  const query = useResource<CommunicationPreferencesData>('/communication/preferences')
  const save = useMutation({
    mutationFn: async ({ channel, enabled }: { channel: 'email'|'sms'|'whatsapp'|'push'; enabled: boolean }) => {
      if (channel === 'push') {
        if (enabled) { await subscribeToBrowserPush(); return }
        await unsubscribeFromBrowserPush(); return
      }
      return authorized('/communication/preferences', { method: 'PATCH', body: JSON.stringify({ [channel]: enabled }) })
    },
    onSuccess: async () => { await queryClient.invalidateQueries({ queryKey: [userId, '/communication/preferences'] }) },
  })
  return <section aria-labelledby="communication-preferences-title" className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
    <h2 id="communication-preferences-title" className="text-lg font-semibold">{t('notificationPreferences.title')}</h2>
    <p className="mt-1 text-sm text-slate-600">{t('notificationPreferences.description')}</p>
    {query.isPending && <p role="status" className="mt-4 text-sm text-slate-500">{t('notificationPreferences.loading')}</p>}
    {query.isError && <ErrorState message={query.error.message} retry={() => void query.refetch()} />}
    {query.data && <div className="mt-4 divide-y divide-slate-100">{(['email','sms','whatsapp','push'] as const).map(channel => {
      const state = query.data!.channels[channel]
      const label = t(`notificationPreferences.channels.${channel}`)
      const unavailableReason = channel !== 'push' && !state.verified ? t('notificationPreferences.verifyFirst') : !state.available ? t('notificationPreferences.providerUnavailable') : state.consented ? t('notificationPreferences.verifiedConsented') : t('notificationPreferences.consentRequired')
      return <div key={channel} className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-0 last:pb-0">
        <div><p className="text-sm font-semibold">{label}</p><p className="mt-1 text-xs text-slate-500">{unavailableReason}</p></div>
        <button type="button" role="switch" aria-checked={state.enabled} aria-label={t('notificationPreferences.channelSwitch',{channel:label})} disabled={save.isPending || (!state.verified && !state.enabled && channel !== 'push') || (channel === 'push' && !state.available && !state.enabled)} onClick={() => save.mutate({ channel, enabled: !state.enabled })} className={'relative inline-flex min-h-11 min-w-16 items-center rounded-full p-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-700 disabled:cursor-not-allowed disabled:opacity-50 '+(state.enabled ? 'bg-blue-800' : 'bg-slate-300')}><span className={'size-8 rounded-full bg-white shadow transition-transform '+(state.enabled ? 'translate-x-6' : 'translate-x-0')} /></button>
      </div>
    })}</div>}
    <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm text-slate-600"><p><strong className="text-slate-800">{t('notificationPreferences.inApp')}:</strong> {t('notificationPreferences.inAppAvailable')}</p><p className="mt-1">{t('notificationPreferences.limits')}</p></div>
    {save.isPending && <p role="status" className="mt-3 text-sm text-slate-600">{t('notificationPreferences.saving')}</p>}
    {save.isError && <p role="alert" className="mt-3 text-sm text-rose-700">{save.error.message}</p>}
    {save.isSuccess && <p role="status" className="mt-3 text-sm text-emerald-800">{t('notificationPreferences.saved')}</p>}
  </section>
}

type StudentPhaseRecord = {
  eligibility: { state: string; reason: string }
  registration: { attendance: string; accommodation: boolean } | null
  phase: { id: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; event: { name: string } }
}
type StudentPreferences = { phone: string; guardianName: string; guardianPhone: string; dietary: string; arrival: string; reminders: boolean }
const studentPreferencePrefix = 'campussync_student_prefs_v2:'
const defaultStudentPreferences: StudentPreferences = { phone: '', guardianName: '', guardianPhone: '', dietary: 'No preference', arrival: 'Standard phase window', reminders: true }
function readStudentPreferences(userId: string | undefined): StudentPreferences {
  if (typeof window === 'undefined') return defaultStudentPreferences
  try { localStorage.removeItem('campussync_student_prefs_v1') } catch { /* Best-effort removal of unowned legacy data. */ }
  if (!userId) return defaultStudentPreferences
  try {
    const stored = JSON.parse(localStorage.getItem(studentPreferencePrefix + userId) || '{}') as Partial<Pick<StudentPreferences, 'reminders'>>
    return { ...defaultStudentPreferences, reminders: typeof stored.reminders === 'boolean' ? stored.reminders : true }
  } catch { return defaultStudentPreferences }
}

function StudentProfile({ profile }: { profile: Profile }) {
  const reduceMotion = useReducedMotion()
  const accountId = useSession(state => state.session?.user.id)
  const [editing, setEditing] = useState(false)
  const [copied, setCopied] = useState(false)
  const [preferences, setPreferences] = useState<StudentPreferences>(() => readStudentPreferences(accountId))
  const phases = useResource<{ items: StudentPhaseRecord[] }>('/immersion/student/phases')
  const student = profile.student
  const phaseRecord = phases.data?.items.find(item => Date.parse(item.phase.accommodationEnd) >= Date.now()) ?? phases.data?.items[0]
  const phase = phaseRecord?.phase
  const programme = student?.batch.programme.name ?? 'Programme unavailable'
  const cohort = student?.batch.cohort?.name ?? student?.batch.name ?? 'Cohort unavailable'
  const specialization = student?.specializationCode
  const verified = student?.verification === 'VERIFIED' && student.academicStatus === 'ACTIVE'
  const attending = phaseRecord?.registration?.attendance === 'ATTENDING'
  const booking = useResource<StudentDashboardData>('/student/dashboard')
  const bookingConfirmed = (booking.data?.booking.confirmed ?? 0) > 0
  const readiness = bookingConfirmed ? 100 : verified && attending ? 85 : verified && phase ? 70 : verified ? 50 : 20
  const phaseStart = phase ? date.format(new Date(phase.accommodationStart)) : 'Dates pending'
  const phaseEnd = phase ? date.format(new Date(phase.accommodationEnd)) : ''
  const category = student?.accommodationCategory ?? 'UNSPECIFIED'
  const categoryLabel = category === 'MEN' ? "Men's Hostel" : category === 'WOMEN' ? "Women's Hostel" : 'Category pending'
  const initial = profile.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase()).join('') || 'ST'
  const enter = (delay: number) => ({ initial: reduceMotion ? false as const : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: reduceMotion ? 0 : .28, delay: reduceMotion ? 0 : delay } })
  useEffect(() => {
    if (!accountId) return
    try { localStorage.setItem(studentPreferencePrefix + accountId, JSON.stringify({ reminders: preferences.reminders })) } catch { /* Preferences remain usable for this session when storage is unavailable. */ }
  }, [accountId, preferences.reminders])
  async function copyStudentId() {
    if (!student?.registrationNo) return
    try { await navigator.clipboard.writeText(student.registrationNo); setCopied(true); window.setTimeout(() => setCopied(false), 1800) } catch { /* Clipboard may be unavailable in this browser context. */ }
  }
  function updatePreference<K extends keyof StudentPreferences>(key: K, value: StudentPreferences[K]) { setPreferences(current => ({ ...current, [key]: value })) }
  const toggle = (key: 'reminders', label: string) => <button type="button" role="switch" aria-checked={preferences[key]} aria-label={label} onClick={() => updatePreference(key, !preferences[key])} className={'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40 '+(preferences[key] ? 'bg-indigo-600' : 'bg-slate-200')}><span className={'pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-xs transition-transform duration-200 '+(preferences[key] ? 'translate-x-5' : 'translate-x-0')}/></button>
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My profile</h1><p className="mt-2 text-sm leading-6 text-slate-600">Review your verified academic identity, immersion phase eligibility, and campus preferences.</p></div><div className="flex flex-wrap gap-2"><button type="button" onClick={() => setEditing(value => !value)} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"><Pencil size={15}/>{editing ? 'Done editing' : 'Edit contact & preferences'}</button><Link to="/student/stay/pass" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"><QrCode size={15}/>Open digital pass ↗</Link></div></div>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <motion.section {...enter(0)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="flex flex-wrap items-start justify-between gap-4"><div className="flex min-w-0 items-center gap-4"><div className="grid size-14 shrink-0 place-items-center rounded-full bg-indigo-100 text-lg font-semibold text-indigo-700">{initial}</div><div className="min-w-0"><h2 className="truncate text-lg font-semibold">{profile.name}</h2><p className="mt-1 text-sm text-slate-600">{programme}{specialization ? ` · ${specialization}` : ''} · {cohort} · {student?.batch.programme.institute.name ?? 'Institute unavailable'}</p><span className={'mt-2 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold '+(verified ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800')}><ShieldCheck size={13}/>{verified ? 'Verified Student' : 'Verification pending'}</span></div></div><button type="button" onClick={() => void copyStudentId()} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">{copied ? <Check size={14}/> : <Copy size={14}/>} {copied ? 'Copied ✓' : `Copy ID: ${student?.registrationNo ?? 'Unavailable'}`}</button></div>
          <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">{[['Email address', profile.email], ['Registration number', student?.registrationNo ?? '—'], ['Institute', student?.batch.programme.institute.name ?? '—'], ['Programme & cohort', `${programme} · ${cohort}`]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}</dl>
        </motion.section>
        <motion.section {...enter(.06)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold">Immersion phase & hostel eligibility</h2><p className="mt-1 text-sm text-slate-500">Automatically matched from your verified academic record</p></div><Link to="/student/immersions" aria-label="View immersions" className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight size={16}/></Link></div><div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ProfileStatusTile label="Assigned phase" value={phase ? `${phase.name} · ${phaseStart} – ${phaseEnd}` : 'No active phase match'} status={['ELIGIBLE','MANUALLY_APPROVED'].includes(phaseRecord?.eligibility.state ?? '') ? 'Verified' : 'Pending'} tint="indigo" />
          <ProfileStatusTile label="Hostel category" value={categoryLabel} detail={category === 'MEN' ? 'Eligible hostels depend on released inventory' : category === 'WOMEN' ? 'Eligible hostels depend on released inventory' : 'Contact support to verify your category'} status={category === 'UNSPECIFIED' ? 'Review' : 'Eligible'} tint="emerald" />
          <ProfileStatusTile label="Attendance status" value={phaseRecord?.registration ? phaseRecord.registration.attendance.replaceAll('_', ' ').toLowerCase().replace(/^./, c => c.toUpperCase()) : 'Not registered'} detail={phase?.event.name ?? 'December 2026 Immersion'} status={attending ? 'Active' : 'Pending'} tint={attending ? 'emerald' : 'slate'} />
        </div></motion.section>
        <motion.section {...enter(.12)} className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><h2 className="font-semibold">Emergency contact & stay preferences</h2><p className="mt-1 text-sm text-slate-500">Contact details entered here stay in this page session and are not stored or submitted.</p><div className="mt-4 space-y-3">
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50/75 px-4 py-3.5"><div className="flex min-w-0 flex-1 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600"><Phone size={16}/></span><div className="min-w-0 flex-1"><p className="text-sm font-medium">Emergency guardian contact</p>{editing ? <div className="mt-2 grid gap-2 sm:grid-cols-2"><input aria-label="Guardian name" value={preferences.guardianName} onChange={event => updatePreference('guardianName', event.target.value)} placeholder="Parent / Guardian" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"/><input aria-label="Guardian phone" value={preferences.guardianPhone} onChange={event => updatePreference('guardianPhone', event.target.value)} placeholder="+91 00000 00000" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"/></div> : <p className="mt-1 break-words text-sm text-slate-600">{preferences.guardianName} · {preferences.guardianPhone}</p>}</div></div></div>
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50/75 px-4 py-3.5"><div className="flex min-w-0 flex-1 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600"><UserRound size={16}/></span><div className="min-w-0 flex-1"><p className="text-sm font-medium">Your contact & stay preferences</p>{editing ? <div className="mt-2 grid gap-2 sm:grid-cols-3"><input aria-label="Phone number" value={preferences.phone} onChange={event => updatePreference('phone', event.target.value)} placeholder="Your phone number" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"/><select aria-label="Dietary preference" value={preferences.dietary} onChange={event => updatePreference('dietary', event.target.value)} className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"><option>No preference</option><option>Vegetarian</option><option>Non-vegetarian</option><option>Other</option></select><input aria-label="Arrival preference" value={preferences.arrival} onChange={event => updatePreference('arrival', event.target.value)} placeholder="Arrival preference" className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm"/></div> : <p className="mt-1 break-words text-sm text-slate-600">{preferences.phone || 'Phone not added'} · {preferences.dietary} · {preferences.arrival}</p>}</div></div></div>
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-slate-50/75 px-4 py-3.5"><div className="flex min-w-0 flex-1 items-center gap-3"><span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-indigo-50 text-indigo-600"><BellRing size={16}/></span><p className="text-sm font-medium">SMS / Portal check-in reminders</p></div>{toggle('reminders','SMS / Portal check-in reminders')}</div>
        </div></motion.section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <motion.section {...enter(.04)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="font-semibold">Student ID & gate pass</h2><p className="mt-1 text-sm text-slate-500">Present your digital pass at hostel check-in</p><div className="relative mt-5 overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-4 text-white"><div className="flex items-start justify-between"><div><p className="text-[10px] font-semibold tracking-[.14em] text-indigo-200">IIT PATNA · HYBRID</p><p className="mt-4 text-lg font-semibold">{profile.name}</p><p className="mt-0.5 text-xs text-slate-300">{student?.registrationNo ?? 'Student ID'}</p><p className="mt-3 text-xs text-indigo-100">{phase ? `${phase.name} · ${phaseStart} – ${phaseEnd}` : 'Immersion phase pending'}</p></div><span className="grid size-14 place-items-center rounded-lg bg-white p-1 text-slate-900"><QrCode size={44} strokeWidth={1.5}/></span></div><div className="mt-4 flex items-center gap-1 text-[10px] text-slate-300"><CheckCircle2 size={12} className="text-emerald-300"/>{verified ? 'Academic profile verified' : 'Verification pending'}</div></div><Link to="/student/bookings?view=passes" className="mt-4 block rounded-full bg-slate-900 py-3 text-center text-sm font-medium text-white hover:bg-slate-800">View & print digital pass</Link></motion.section>
        <motion.section {...enter(.1)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="font-semibold">Immersion readiness</h2><p className="mt-1 text-sm text-slate-500">Verification, attendance & room booking progress</p><ProfileReadinessGauge value={readiness} reduceMotion={!!reduceMotion}/><div className="-mt-1 text-center text-xs text-slate-500">{verified ? 'Academic profile verified' : 'Academic verification pending'}{attending ? ' · Attendance confirmed' : ''}{bookingConfirmed ? ' · Bed confirmed' : ''}</div><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Cohort</p><p className="mt-1 text-sm font-semibold">{cohort}</p></div><div><p className="text-xs text-slate-500">Stay duration</p><p className="mt-1 text-sm font-semibold">{phase ? `${Math.max(0, Math.round((Date.parse(phase.accommodationEnd)-Date.parse(phase.accommodationStart))/86400000))} nights` : 'Pending'}</p></div></div><Link to="/student/bookings" className="mt-4 inline-flex items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">View bookings <ArrowRight size={14}/></Link></motion.section>
      </aside>
    </div>
  </div>
}

function ProfileStatusTile({ label, value, detail, status, tint }: { label: string; value: string; detail?: string; status: string; tint: 'indigo'|'emerald'|'slate' }) {
  return <div className="rounded-2xl border border-slate-100 bg-slate-50/80 p-4"><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-2 text-sm font-semibold text-slate-900">{value}</p><p className="mt-1 min-h-8 text-xs leading-4 text-slate-500">{detail ?? 'December 2026 Campus Immersion'}</p><span className={'mt-2 inline-flex rounded-full px-2.5 py-1 text-[11px] font-semibold '+(tint === 'emerald' ? 'bg-emerald-50 text-emerald-700' : tint === 'indigo' ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-600')}>{status}</span></div>
}

function ProfileReadinessGauge({ value, reduceMotion }: { value: number; reduceMotion: boolean }) {
  const [drawn, setDrawn] = useState(reduceMotion)
  useEffect(() => { if (reduceMotion) { setDrawn(true); return } const frame = window.requestAnimationFrame(() => setDrawn(true)); return () => window.cancelAnimationFrame(frame) }, [reduceMotion])
  const shown = drawn ? value : 0
  return <div className="relative mx-auto mt-4 w-full max-w-[260px]"><svg viewBox="0 0 240 145" className="w-full" role="img" aria-label={`Immersion readiness ${value}%`}><title>Immersion readiness {value}%</title>{Array.from({ length: 22 }, (_, index) => { const angle = Math.PI + Math.PI * index / 21; const x = 120 + 88 * Math.cos(angle), y = 124 + 88 * Math.sin(angle); return <line key={index} x1={x - 5 * Math.sin(angle)} y1={y + 5 * Math.cos(angle)} x2={x + 5 * Math.sin(angle)} y2={y - 5 * Math.cos(angle)} stroke={index < Math.round(shown / 100 * 22) ? '#6366F1' : '#E2E8F0'} strokeWidth="7" strokeLinecap="round"/> })}<text x="120" y="111" textAnchor="middle" className="fill-slate-900" fontSize="28" fontWeight="700">{value}%</text></svg><span className="absolute left-1/2 top-[43%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{value}%</span></div>
}

type AdminProfileData=Profile & {deskPhone?:string|null}
type AdminPreferences={capacityAlerts:boolean;departureWarnings:boolean;supportBadge:boolean}
const adminPreferencePrefix='campussync_admin_prefs_v2:'
const defaultAdminPreferences:AdminPreferences={capacityAlerts:true,departureWarnings:true,supportBadge:true}
function readAdminPreferences(userId:string|undefined):AdminPreferences {
  if(typeof window==='undefined') return defaultAdminPreferences
  try { localStorage.removeItem('campussync_admin_prefs_v1') } catch { /* Best-effort removal of unowned legacy settings. */ }
  if(!userId) return defaultAdminPreferences
  try { const parsed=JSON.parse(localStorage.getItem(adminPreferencePrefix+userId)||'{}') as Partial<AdminPreferences>;return {...defaultAdminPreferences,...Object.fromEntries(Object.entries(parsed).filter(([,value])=>typeof value==='boolean'))} }
  catch { return defaultAdminPreferences }
}

function AdminProfile({profile}:{profile:AdminProfileData}) {
  const reduceMotion=useReducedMotion()
  const navigate=useNavigate()
  const queryClient=useQueryClient()
  const userId=useSession(state=>state.session?.user.id)
  const activeSession=useSession(state=>state.session)
  const [editing,setEditing]=useState(false)
  const [name,setName]=useState(profile.name)
  const [deskPhone,setDeskPhone]=useState(profile.deskPhone??'')
  const [copied,setCopied]=useState(false)
  const [preferences,setPreferences]=useState<AdminPreferences>(()=>readAdminPreferences(userId))
  const [signOutError,setSignOutError]=useState('')
  const [signOutPending,setSignOutPending]=useState(false)
  const accountCode='ADM-'+profile.id.slice(-6).toUpperCase()
  const save=useMutation({mutationFn:()=>authorized<AdminProfileData>('/profile',{method:'PATCH',body:JSON.stringify({name,deskPhone})}),onSuccess:data=>{queryClient.setQueryData([userId,'/profile'],data);if(activeSession)useSession.getState().setSession({...activeSession,user:{...activeSession.user,name:data.name,email:data.email,role:data.role,isDemo:data.isDemo}});setEditing(false)}})
  useEffect(()=>{if(userId)try{localStorage.setItem(adminPreferencePrefix+userId,JSON.stringify(preferences));window.dispatchEvent(new Event('campussync:admin-prefs'))}catch{/* Settings remain available for this session if storage is disabled. */}},[userId,preferences])
  useEffect(()=>{setName(profile.name);setDeskPhone(profile.deskPhone??'')},[profile.name,profile.deskPhone])
  const updatePreference=(key:keyof AdminPreferences)=>setPreferences(previous=>({...previous,[key]:!previous[key]}))
  async function copyAccountId(){try{await navigator.clipboard.writeText(accountCode);setCopied(true);window.setTimeout(()=>setCopied(false),1800)}catch{/* Clipboard access may be denied by the browser. */}}
  async function signOut(){setSignOutPending(true);setSignOutError('');try{await logout();queryClient.clear();navigate('/login',{replace:true})}catch{setSignOutError('Sign out could not be completed. Please try again.')}finally{setSignOutPending(false)}}
  const enter=(delay:number)=>({initial:reduceMotion?false:{opacity:0,y:10},animate:{opacity:1,y:0},transition:{duration:reduceMotion?0:.28,delay:reduceMotion?0:delay}})
  const permissionTiles=[
    ['Phase & Window Control','Create phases, set booking dates & 28h turnover','Full access','emerald'],
    ['Hostel & Bed Inventory','Configure hostels, generate rooms & maintenance blocks','Full access','emerald'],
    ['Eligibility & Attendance Overrides','Manual cohort exceptions & arrival slot overrides','Audit logged','indigo'],
    ['Phase Closure & Operations','Run readiness checks & manage late departures','Authorized','emerald'],
  ] as const
  const preferenceRows:[keyof AdminPreferences,string,string,typeof BellRing][]=[
    ['capacityAlerts','Capacity shortage alerts','Highlight hostels or phases where confirmed demand exceeds released general beds.',AlertTriangle],
    ['departureWarnings','Late departure conflict warnings','Flag checkout extensions that overlap with next-phase bed reservations.',Clock3],
    ['supportBadge','Support escalation badge','Show live unread ticket count in the top navigation bar.',BellRing],
  ]
  return <div className="space-y-5">
    <div className="flex flex-wrap items-end justify-between gap-3"><Heading title="My profile" detail="Manage your administrator identity, workspace preferences, and session security."/><button type="button" onClick={()=>{if(editing){setName(profile.name);setDeskPhone(profile.deskPhone??'')}setEditing(value=>!value)}} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50"><Pencil size={15}/>{editing?'Cancel editing':'Edit profile'}</button></div>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <motion.section {...enter(0)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex flex-wrap items-start justify-between gap-4"><div className="flex min-w-0 items-center gap-4"><div className="grid size-14 shrink-0 place-items-center rounded-full bg-indigo-100 text-lg font-semibold text-indigo-700">DA</div><div className="min-w-0">{editing?<label className="block"><span className="sr-only">Display name</span><input value={name} onChange={event=>setName(event.target.value)} maxLength={120} className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-lg font-semibold"/></label>:<h2 className="truncate text-xl font-semibold">{profile.name}</h2>}<p className="mt-1 text-sm text-slate-600">Immersion & Hostel Operations Administrator · IIT Patna</p><span className="mt-2 inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700"><ShieldCheck size={13}/>Verified Admin</span></div></div><button type="button" onClick={()=>void copyAccountId()} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50">{copied?<Check size={14}/>:<Copy size={14}/>} {copied?'Copied ✓':`Copy ID: ${accountCode}`}</button></div>
          {editing&&<div className="mt-4 max-w-sm"><label className="block text-xs font-medium text-slate-600">Desk phone<input value={deskPhone} onChange={event=>setDeskPhone(event.target.value)} maxLength={32} placeholder="+91 00000 00000" className="mt-1 h-10 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm"/></label><p className="mt-1 text-[11px] text-slate-500">Use digits, spaces, and standard phone punctuation.</p></div>}
          {save.error&&<p role="alert" className="mt-3 text-sm text-rose-700">{save.error.message}</p>}{save.isSuccess&&<p role="status" className="mt-3 text-sm text-emerald-700">Profile updated.</p>}
          {editing&&<div className="mt-3 flex gap-2"><button type="button" onClick={()=>save.mutate()} disabled={save.isPending||!name.trim()} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50">{save.isPending?'Saving…':'Save changes'}</button><button type="button" onClick={()=>{setName(profile.name);setDeskPhone(profile.deskPhone??'');setEditing(false)}} className="rounded-full border border-slate-200 px-4 py-2 text-sm text-slate-700">Cancel</button></div>}
          <dl className="mt-5 grid grid-cols-2 gap-4 border-t border-slate-100 pt-5 sm:grid-cols-4">{[['Email address',profile.email],['Department','Hostel & Immersion Affairs'],['Campus timezone','IST (UTC+05:30)'],['Default cycle','Dec 2026 Immersion']].map(([label,value])=><div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm font-medium">{value}</dd></div>)}</dl>
        </motion.section>
        <motion.section {...enter(.08)} className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Role permissions & access scope</h2><p className="mt-1 text-sm text-slate-500">Actions enabled for your administrator role across CampusSync v2.0</p><div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">{permissionTiles.map(([title,description,status,tint])=><div key={title} className="flex items-start justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/80 p-4"><div><h3 className="text-sm font-semibold">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div><span className={'shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold '+(tint==='emerald'?'bg-emerald-50 text-emerald-700':'bg-indigo-50 text-indigo-700')}>{status}</span></div>)}</div></motion.section>
        <motion.section {...enter(.16)} className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><h2 className="font-semibold">Workspace preferences</h2><p className="mt-1 text-sm text-slate-500">Saved locally in your browser for this administrator session</p><div className="mt-4 space-y-3">{preferenceRows.map(([key,title,description,Icon])=><div key={key} className="flex items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white/90 p-4"><div className="flex items-start gap-3"><span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><Icon size={16}/></span><div><p className="text-sm font-medium">{title}</p><p className="mt-1 text-xs leading-5 text-slate-500">{description}</p></div></div><button type="button" role="switch" aria-checked={preferences[key]} aria-label={title} onClick={()=>updatePreference(key)} className={'relative h-6 w-11 shrink-0 rounded-full transition-colors '+(preferences[key]?'bg-indigo-600':'bg-slate-300')}><span className={'absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform '+(preferences[key]?'translate-x-[22px]':'translate-x-0.5')}/></button></div>)}</div></motion.section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <motion.section {...enter(.04)} className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Workspace session</h2><p className="mt-1 text-sm text-slate-500">Active authentication & quick role switching</p><div className="mt-5 h-6 overflow-hidden rounded-xl bg-slate-100 p-1"><div className="h-full w-full rounded-lg bg-indigo-500" style={{backgroundImage:'repeating-linear-gradient(135deg,rgba(255,255,255,.24) 0px,rgba(255,255,255,.24) 5px,transparent 5px,transparent 10px)'}}/></div><p className="mt-2 text-xs font-medium text-emerald-700">Session Active · Preview Environment</p><dl className="mt-4 space-y-3 border-t border-slate-100 pt-4 text-sm"><div className="flex justify-between gap-2"><dt className="text-slate-500">Account ID</dt><dd className="font-medium">{accountCode}</dd></div><div className="flex justify-between gap-2"><dt className="text-slate-500">Access level</dt><dd className="font-medium">Full Administrator</dd></div></dl><div className="mt-5 space-y-2"><Link to="/login" className="block rounded-full bg-slate-900 py-3 text-center text-sm font-medium text-white hover:bg-slate-800">Switch preview role</Link><button type="button" onClick={()=>void signOut()} disabled={signOutPending} className="flex w-full items-center justify-center gap-2 rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"><LogOut size={15}/>{signOutPending?'Signing out…':'Sign out'}</button>{signOutError&&<p role="alert" className="text-xs text-rose-700">{signOutError}</p>}</div></motion.section>
        <Resource<AdminOverviewData> path="/admin/overview">{overview=>{const activePhases=overview.phases.filter(phase=>!['COMPLETED','CANCELLED','ARCHIVED'].includes(phase.status)).length;return <motion.section {...enter(.12)} className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Governance & audit status</h2><p className="mt-1 text-sm text-slate-500">Every manual override requires an audit reason</p><GovernanceGauge reduceMotion={!!reduceMotion}/><p className="-mt-1 text-center text-xs font-medium text-indigo-700">Audit enforcement active</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Managed hostels</p><p className="mt-1 text-lg font-semibold">{number.format(overview.metrics.hostelCount)}</p></div><div><p className="text-xs text-slate-500">Active phases</p><p className="mt-1 text-lg font-semibold">{number.format(activePhases)}</p></div></div></motion.section>}}</Resource>
      </aside>
    </div>
  </div>
}

function GovernanceGauge({reduceMotion}:{reduceMotion:boolean}) {
  const [drawn,setDrawn]=useState(reduceMotion)
  useEffect(()=>{if(reduceMotion){setDrawn(true);return}const id=window.requestAnimationFrame(()=>setDrawn(true));return()=>window.cancelAnimationFrame(id)},[reduceMotion])
  return <div className="relative mx-auto mt-4 w-full max-w-[260px]"><svg viewBox="0 0 240 145" className="w-full" role="img" aria-label="Audit enforcement active, 100 percent"><title>Audit enforcement active, 100 percent</title>{Array.from({length:22},(_,index)=>{const angle=Math.PI+Math.PI*index/21;const x=120+88*Math.cos(angle),y=124+88*Math.sin(angle);return <line key={index} x1={x-5*Math.sin(angle)} y1={y+5*Math.cos(angle)} x2={x+5*Math.sin(angle)} y2={y-5*Math.cos(angle)} stroke={drawn?'#6366F1':'#E2E8F0'} strokeWidth="7" strokeLinecap="round"/>})}</svg><span className="absolute left-1/2 top-[40%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">100%</span></div>
}

