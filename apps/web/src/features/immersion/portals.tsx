import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Bell, CalendarDays, BedDouble, Check, CheckCircle2, ChevronDown, Clock3, Copy, Download, Printer, QrCode, UsersRound } from 'lucide-react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import type { Profile } from '@campussync/shared'
import { Button } from '@/components/ui/button'
import { Card, ErrorState } from '@/components/ui/surfaces'
import { authorized, getData, useSession } from '@/services/api'
import { Announcements, Data, Heading, LinkButton, Nothing, Pager, Phase, time, useM3, useSave, type Announcement, type Event, type Page, type Registration } from './common'
import { AttendanceFields, blankRegistration, StaffDetail } from './admin'
import { StudentCheckout } from './checkout'
import { StudentPhaseBookingWindow } from './student-accommodation'
import { createStudentCalendar } from './student-calendar'
import { clearOfflinePassOwnerHint, listOfflinePassesForOwner, readOfflinePass, removeOfflinePass, saveOfflinePass, setOfflinePassOwnerHint, type OfflinePass } from '@/services/offline-pass-vault'

import { RoommateDiscovery } from './roommate-experience'

export function PortalIndex({ staff = false }: { staff?: boolean }) {
  const [page,setPage] = useState(1)
  const [searchParams] = useSearchParams()
  const roommatesView = !staff && searchParams.get('view') === 'roommates'
  const root = staff ? '/staff/immersions' : '/student/immersions'
  if (!staff && !roommatesView) return <StudentPhaseIndex />
  if (roommatesView) return <MyRoommates />
  return <>
    <Heading title={staff ? 'Assigned immersions' : roommatesView ? 'Roommates' : 'Accommodation'} detail={staff ? 'Review the campus stays supported by your assigned hostel.' : roommatesView ? 'Coordinate with friends; each student selects and confirms their own bed.' : 'Review eligible campus immersions, released accommodation and your schedule.'}
    actions={!staff && <div className="flex gap-2"><LinkButton to="/student/bookings"><BedDouble /> My bookings</LinkButton><LinkButton to="/student/notifications"><Bell /> Notifications</LinkButton></div>} />
    <Data<Page<Event> & { pending?: number }> path={(staff ? '/staff/events' : '/student/events') + '?page=' + page} render={data => {
      const past = (event: Event) => ['ARCHIVED','COMPLETED','CANCELLED'].includes(event.status) || Date.parse(event.endsAt) <= Date.now()
      const active = data.items.filter(event => !past(event))
      const previous = data.items.filter(past)
      const list = (items: Event[]) => <ul className="divide-y divide-border rounded-xl border border-border bg-white px-4 sm:px-5">
        {items.map(event => <li key={event.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
          <div><Link className="font-semibold text-blue-700 hover:underline" to={root + '/' + event.id}>{event.name}</Link>
            <p className="mt-1 flex items-center gap-1 text-sm text-slate-600"><CalendarDays size={15} aria-hidden="true" /> {time(event.startsAt,event.timezone)} · {event.location}</p></div>
          <Phase value={event.status} />
        </li>)}</ul>
      return <>
        {!!data.pending && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">Your eligibility is pending verification for {data.pending} upcoming immersion(s).</p>}
        <section className="space-y-3"><h2 className="text-lg font-semibold">Upcoming and active</h2>{active.length ? list(active) : <Nothing text={staff ? 'Your hostel has no upcoming immersion on this page.' : 'There are no eligible upcoming immersions on this page.'} />}</section>
        {!!previous.length && <section className="space-y-3"><h2 className="text-lg font-semibold">Previous immersions</h2>{list(previous)}</section>}
        <Pager {...data} onChange={setPage} />
      </>
    }} />
  </>
}

type EligiblePhase = {
  eligibility: { state: string; reason: string; snapshot: unknown }
  registration: Registration | null
  phase: {
    id: string; eventId: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string
    checkInOpen: string | null; checkoutDeadline: string | null; groupClose: string | null; registrationDeadline: string | null
    turnoverBufferMinutes: number; rules: unknown; event: { id: string; name: string; timezone: string; instructions: string; status: string; registrationDeadline: string | null }
  }
}

function StudentPhaseIndex() {
  const [tab, setTab] = useState<'upcoming' | 'past'>('upcoming')
  const [showRules, setShowRules] = useState<string | null>(null)
  const [openBookingPhase, setOpenBookingPhase] = useState<string | null>(null)
  const reduceMotion = useReducedMotion()
  const userId = useSession(state => state.session?.user.id)
  const phases = useM3<{ items: EligiblePhase[] }>('/student/phases')
  const profile = useQuery({ queryKey: [userId, 'student-profile'], queryFn: ({ signal }) => getData<Profile>('/profile', signal), enabled: !!userId })
  if (phases.isPending || profile.isPending) return <div className="py-8 text-sm text-slate-500">Loading your immersion schedule…</div>
  if (phases.isError) return <DataError message={phases.error.message} retry={() => void phases.refetch()} />
  if (profile.isError) return <DataError message={profile.error.message} retry={() => void profile.refetch()} />

  const student = profile.data.student
  const academic = student ? [student.batch.programme.name, student.specializationCode, student.semester?.name].filter(Boolean).join(' · ') : 'Academic profile unavailable'
  const verified = student?.verification === 'VERIFIED' && student.academicStatus === 'ACTIVE'
  const records = phases.data.items
  const isPast = (item: EligiblePhase) => ['COMPLETED', 'CANCELLED', 'ARCHIVED'].includes(item.phase.status) || Date.parse(item.phase.accommodationEnd) <= Date.now()
  const visible = records.filter(item => tab === 'past' ? isPast(item) : !isPast(item))

  return <div className="space-y-6">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">My immersions</h1><p className="mt-2 text-sm text-slate-600">Review your phase dates, eligibility and attendance response.</p></div>
      {verified && <span className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/80 px-3 py-2 text-sm font-medium text-slate-700"><CheckCircle2 size={16} className="text-emerald-600" aria-hidden="true" />{academic}</span>}
    </div>

    <div role="tablist" aria-label="Immersion history" className="inline-flex rounded-full border border-slate-200 bg-white/75 p-1">
      {([['upcoming', 'Upcoming & active'], ['past', 'Past immersions']] as const).map(([value, label]) => <button key={value} type="button" role="tab" aria-selected={tab === value} onClick={() => setTab(value)} className={`min-h-10 rounded-full px-4 text-sm font-medium transition-colors ${tab === value ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'}`}>{label}</button>)}
    </div>

    {visible.length ? <section className="space-y-4" role="tabpanel">
      {visible.map(item => {
        const phase = item.phase
        const nights = Math.max(0, Math.round((Date.parse(phase.accommodationEnd) - Date.parse(phase.accommodationStart)) / 86_400_000))
        const isPhase2 = phase.number === 2 && phase.event.name === 'December 2026 Campus Immersion'
        const rules = Array.isArray(phase.rules) ? phase.rules as Array<{ specializations?: string[]; semesters?: number[]; requireVerified?: boolean }> : []
        const criteria = rules.map(rule => [
          rule.specializations?.length ? rule.specializations.join(' / ') : null,
          rule.semesters?.length ? `Semester ${rule.semesters.join(', ')}` : null,
          rule.requireVerified ? 'Verified academic record required' : null,
        ].filter(Boolean).join(' · ')).filter(Boolean)
        return <article key={phase.id} className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-lg font-semibold tracking-tight">{phase.event.name}</h2><span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">Phase {phase.number}</span></div><div className="mt-2 flex flex-wrap items-center gap-2"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">{item.eligibility.state === 'MANUALLY_APPROVED' ? 'Exception approved' : 'Eligible'}</span><span className="inline-flex items-center gap-1 rounded-full bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600"><CheckCircle2 size={13} className="text-emerald-600" aria-hidden="true" />{verified ? `Verified · ${academic}` : academic}</span></div></div>
            <span className="rounded-full bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">{nights} nights</span>
          </div>
          <dl className="mt-5 grid gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2"><div><dt className="text-xs font-semibold text-slate-500">Arrival</dt><dd className="mt-1 text-sm font-medium">{time(phase.checkInOpen ?? phase.accommodationStart, 'Asia/Kolkata')} IST</dd></div><div><dt className="text-xs font-semibold text-slate-500">Departure</dt><dd className="mt-1 text-sm font-medium">{time(phase.checkoutDeadline ?? phase.accommodationEnd, 'Asia/Kolkata')} IST</dd></div></dl>
          <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
            <AttendanceAction phaseId={phase.id} registration={item.registration} deadline={phase.registrationDeadline ?? phase.event.registrationDeadline} onConfirm={() => setOpenBookingPhase(phase.id)} />
            <Link className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50" to={`/student/immersions/${phase.eventId}`}><UsersRound size={16} aria-hidden="true" />Manage roommate group{phase.groupClose ? ` · Closes ${new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' }).format(new Date(phase.groupClose))}` : ''}</Link>
            <button type="button" aria-expanded={showRules === phase.id} onClick={() => setShowRules(showRules === phase.id ? null : phase.id)} className="inline-flex min-h-11 items-center gap-1 rounded-lg px-2 text-sm font-medium text-indigo-700 hover:underline">View phase eligibility rules <ChevronDown size={15} className={showRules === phase.id ? 'rotate-180' : ''} aria-hidden="true" /></button>
          </div>
          {showRules === phase.id && <div className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-700"><p className="font-medium">Why this phase matches your record</p><p className="mt-1">{item.eligibility.reason || 'Your verified academic record matches this phase.'}</p>{criteria.length > 0 && <ul className="mt-2 list-inside list-disc space-y-1">{criteria.map((criterion, index) => <li key={index}>{criterion}</li>)}</ul>}<p className="mt-2 text-xs text-slate-500">Programme, specialization and semester eligibility are checked against your verified academic profile.</p></div>}
          {isPhase2 && <p className="mt-5 rounded-xl bg-slate-50 px-4 py-3 text-sm leading-6 text-slate-600">Hostel turnover: 19 Dec, 10:00 AM – 20 Dec, 2:00 PM IST. College ID verification is required at check-in.</p>}
          {isPhase2 && <div className="mt-4 border-t border-slate-100 pt-4">
            <button type="button" aria-expanded={openBookingPhase === phase.id} aria-controls={`phase-booking-${phase.id}`} onClick={() => setOpenBookingPhase(openBookingPhase === phase.id ? null : phase.id)} className="inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-blue-600 px-5 text-sm font-semibold text-white hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2">
              <BedDouble size={17} aria-hidden="true" />{openBookingPhase === phase.id ? 'Close room picker' : 'Book Phase 2 room →'}
            </button>
            <AnimatePresence initial={false}>
              {openBookingPhase === phase.id && <motion.div id={`phase-booking-${phase.id}`} initial={reduceMotion ? false : { opacity: 0, height: 0, y: -6 }} animate={{ opacity: 1, height: 'auto', y: 0 }} exit={reduceMotion ? undefined : { opacity: 0, height: 0, y: -6 }} transition={{ duration: reduceMotion ? 0 : .24, ease: 'easeOut' }} className="overflow-hidden">
                <StudentPhaseBookingWindow phaseId={phase.id} />
              </motion.div>}
            </AnimatePresence>
          </div>}
        </article>
      })}
    </section> : tab === 'upcoming' ? <section className="mx-auto max-w-2xl rounded-3xl border border-slate-200 bg-white p-7 text-center sm:p-10"><span className="mx-auto grid size-12 place-items-center rounded-2xl bg-indigo-50 text-indigo-700"><CalendarDays size={22} aria-hidden="true" /></span><h2 className="mt-4 text-xl font-semibold">No December 2026 phase matches your profile</h2><p className="mt-2 text-sm leading-6 text-slate-600">{verified ? `Your verified academic details are ${academic}. No upcoming December phase rule matches this semester.` : 'Your academic profile must be verified before phase eligibility can be confirmed.'} If you think this is incorrect, contact the support team about an administrative exception.</p><div className="mt-5"><Link to="/student/support" className="inline-flex min-h-11 items-center rounded-lg bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800">Contact Support</Link></div></section> : <section className="rounded-2xl border border-slate-200 bg-white px-5 py-8 text-center"><h2 className="font-semibold">No past immersions</h2><p className="mt-1 text-sm text-slate-600">Your completed immersion history will appear here.</p></section>}
  </div>
}

function AttendanceAction({ phaseId, registration, deadline, onConfirm }: { phaseId: string; registration: Registration | null; deadline: string | null; onConfirm: () => void }) {
  const save = useSave<Registration>()
  const confirmed = registration?.attendance === 'ATTENDING'
  const closed = !deadline || Date.parse(deadline) <= Date.now()
  return <div className="space-y-1">
    <button type="button" disabled={confirmed || closed || save.isPending} onClick={() => { onConfirm(); save.mutate({ path: '/student/phases/' + phaseId + '/attendance', method: 'PUT', data: { attendance: 'ATTENDING', accommodation: false, arrival: null, departure: null, request: null } }) }} className={`inline-flex min-h-11 items-center gap-2 rounded-lg px-4 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${confirmed ? 'bg-emerald-50 text-emerald-800' : 'bg-indigo-600 text-white hover:bg-indigo-700 disabled:bg-slate-200 disabled:text-slate-500'}`}>
      {confirmed ? <><CheckCircle2 size={16} aria-hidden="true" />Attendance confirmed ✓</> : save.isPending ? 'Saving…' : 'Confirm attendance'}
    </button>
    {save.error && <p role="alert" className="text-xs text-red-700">{save.error.message}</p>}
    {!confirmed && closed && <p className="text-xs text-slate-500">Attendance registration is closed.</p>}
  </div>
}

function DataError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{message}</p><button type="button" onClick={retry} className="mt-2 font-semibold underline">Try again</button></div>
}
type StudentImmersion = { event: Event; registration: Registration | null; window: { startsAt: string; endsAt: string; phase: string } | null; announcements: Announcement[];
  options: Array<{ id: string; name: string }>; registrationOpen: boolean }
export function PortalDetails({ staff = false }: { staff?: boolean }) {
  const { id } = useParams()
  if (!id) return <Nothing text="Immersion not found." />
  if (staff) return <StaffDetail id={id} />
  return <Data<StudentImmersion> path={'/student/events/' + id} render={data => <StudentDetails key={id} data={data} />} />
}
function Countdown({ start }: { start: string }) {
  const [now,setNow] = useState(Date.now())
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(timer)
  }, [])
  const remaining = Math.max(0,Math.floor((Date.parse(start) - now) / 1000))
  if (!remaining) return <span>Scheduled opening reached. Refresh for the current window.</span>
  const parts = [[Math.floor(remaining / 86400),'d'],[Math.floor(remaining / 3600) % 24,'h'],[Math.floor(remaining / 60) % 60,'m'],[remaining % 60,'s']]
  return <span className="tabular-nums">{parts.map(([value,unit]) => value + String(unit)).join(' ')}</span>
}
function StudentDetails({ data }: { data: StudentImmersion }) {
  const event = data.event
  const saved = data.registration
  const [response,setResponse] = useState<Registration>(saved ? { attendance: saved.attendance, accommodation: saved.accommodation,
    arrival: saved.arrival, departure: saved.departure, request: saved.request } : blankRegistration)
  const submit = useSave()
  const accommodationRequested = saved?.attendance === 'ATTENDING' && saved.accommodation
  return <>
    <Heading title={event.name} detail={event.location} back="/student/immersions" actions={<Phase value={event.status} />} />
    {event.description && <p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{event.description}</p>}
    <dl className="grid gap-5 rounded-xl border border-border bg-white p-5 sm:grid-cols-2 xl:grid-cols-4">{[
      ['Campus arrival',event.startsAt],['Campus departure',event.endsAt],['Accommodation begins',event.accommodationStart],['Accommodation ends',event.accommodationEnd],
    ].map(([label,value]) => <div key={label}><dt className="text-xs font-semibold text-slate-600">{label}</dt><dd className="mt-1 text-sm">{time(value,event.timezone)}</dd></div>)}</dl>
    <div className="grid gap-4 xl:grid-cols-2">
      <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Attendance registration</h2>
        <Phase value={data.registrationOpen ? 'ACTIVE' : 'CLOSED'} /></div>
        <p className="text-sm text-slate-600">Registration deadline · {time(event.registrationDeadline,event.timezone)} ({event.timezone})</p>
        {data.registrationOpen ? <AttendanceFields value={response} setValue={setResponse} zone={event.timezone} />
          : <p className="text-sm text-slate-700">Registration closed{saved ? ' · ' + (saved.attendance === 'ATTENDING' ? 'Attending' : saved.attendance === 'NOT_ATTENDING' ? 'Not attending' : 'Undecided') : ' · No response recorded'}.</p>}
        {data.registrationOpen && <Button type="button" disabled={submit.isPending} onClick={() => submit.mutate({ path: '/student/events/' + event.id + '/attendance',method: 'PUT',data: response })}>Save attendance response</Button>}
        {submit.error && <ErrorState message={submit.error.message} />}
        {submit.isSuccess && <p role="status" className="text-sm font-medium text-emerald-800">Attendance response saved.</p>}
      </Card>
      <Card className="space-y-3 p-5"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-semibold">Accommodation and booking</h2>{data.window && <Phase value={data.window.phase} />}</div>
        {!!data.options.length ? <ul className="list-inside list-disc text-sm text-slate-700">{data.options.map(option => <li key={option.id}>{option.name}</li>)}</ul> : <p className="text-sm text-slate-600">There are no released accommodation options for your category.</p>}
        {data.window && <dl className="space-y-2 text-sm"><div><dt className="font-semibold">Your booking window</dt><dd>{time(data.window.startsAt,event.timezone)} – {time(data.window.endsAt,event.timezone)}</dd></div>
          {data.window.phase === 'UPCOMING' && <div><dt className="font-semibold">Opens in</dt><dd><Countdown start={data.window.startsAt} /></dd></div>}</dl>}
        {!accommodationRequested ? <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">Confirm that you will attend and request accommodation to continue.</p>
          : data.window?.phase === 'UPCOMING' ? <p className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900">Your booking window opens {time(data.window.startsAt,event.timezone)}.</p>
          : data.window?.phase === 'ACTIVE' ? <BookingPanel event={event} />
          : <p className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">The booking window is closed.</p>}
      </Card>
    </div>
    {accommodationRequested && <div className="rounded-xl border border-slate-200 bg-slate-50 p-4"><h2 className="font-semibold">Roommates</h2><p className="mt-1 text-sm text-slate-600">Book your own bed, then invite eligible friends to the same room. Roommate invitations do not reserve accommodation.</p><Link className="mt-3 inline-flex font-medium text-blue-700 hover:underline" to="/student/roommates">Open My roommates →</Link></div>}
    <Card className="space-y-2 p-5"><h2 className="font-semibold">Campus instructions</h2><p className="whitespace-pre-wrap text-sm leading-6 text-slate-700">{event.instructions || 'No campus instructions have been published.'}</p>
      {event.emergencyContact && <p className="text-sm">Emergency contact · {event.emergencyContact}</p>}</Card>
    <section className="space-y-3"><h2 className="text-lg font-semibold">Announcements</h2><Announcements records={data.announcements} /></section>
  </>
}

type RoommatesSummary = {
  bookings: Array<{ id: string; reference: string | null; startsAt: string; endsAt: string; phaseId: string | null; confirmedOccupancy: number; remainingBeds: number; bed: { label: string; room: { number: string; capacity: number; floor: { label: string; hostel: { name: string }; block: { name: string } | null } } } }>
  sent: Array<{ id: string; type: string; status: string; expiresAt: string; intendedStudent: { user: { name: string } } | null; acceptedBy: { user: { name: string } } | null; room: { number: string; floor: { hostel: { name: string } } } }>
  received: Array<{ id: string; type: string; status: string; expiresAt: string; phaseId: string; room: { number: string; floor: { hostel: { name: string } } }; inviter: { user: { name: string } } }>
}
type RoomInvitationPreview = { invitation: { id: string; phaseId: string; eventName: string; phaseName: string; startsAt: string; endsAt: string; roomId: string; hostel: string; block: string | null; floor: string; roomNumber: string; roomCapacity: number; status: string; expiresAt: string }; availableBeds: Array<{ id: string; label: string }>; sameFloorAlternatives: Array<{ number: string; capacity: number; bedId: string; bedLabel: string; floor: { label: string; block: { name: string } | null; hostel: { name: string } } }> }

export function MyRoommates() {
  const [search] = useSearchParams()
  const navigate = useNavigate()
  const token = search.get('invite')
  const [createdLink, setCreatedLink] = useState('')
  const [inviteCode, setInviteCode] = useState('')
  const [roll, setRoll] = useState<Record<string, string>>({})
  const save = useSave<{ id: string; token: string; expiresAt: string }>()
  const preview = useM3<RoomInvitationPreview>(token ? '/student/room-invitations/' + encodeURIComponent(token) : undefined)
  const accept = useSave<RoomInvitationPreview>()
  const data = useM3<RoommatesSummary>('/student/roommates')
  const inviteFor = (bookingId: string, type: 'LINK' | 'ROLL_NUMBER', registrationNo?: string) => save.mutate({ path: '/student/bookings/' + bookingId + '/room-invitations', method: 'POST', data: { type, ...(registrationNo ? { registrationNo } : {}) } }, { onSuccess: result => {
    if (type === 'ROLL_NUMBER') setRoll(current => ({ ...current, [bookingId]: '' }))
    else setCreatedLink(window.location.origin + '/student/roommates?invite=' + encodeURIComponent(result.token))
  } })
  return <>
    <Heading title="My roommates" detail="Coordinate with friends while each person books and confirms their own bed." back="/student" actions={<LinkButton to="/student/immersions">Book a room</LinkButton>} />
    <RoommateDiscovery />
    <section className="flex flex-wrap items-end gap-3 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="min-w-56 flex-1"><label htmlFor="room-invite-code" className="text-sm font-medium">Join a friend’s room</label><p className="mt-1 text-xs text-slate-500">Paste their secure invitation link or code. You will choose and confirm your own bed.</p><input id="room-invite-code" value={inviteCode} onChange={event => setInviteCode(event.target.value)} placeholder="Invitation link or code" className="mt-2 min-h-11 w-full rounded-xl border border-slate-200 px-3 text-sm" /></div>
      <button type="button" disabled={!inviteCode.trim()} onClick={() => { const value = inviteCode.trim(); const token = value.includes('invite=') ? new URL(value, window.location.origin).searchParams.get('invite') : value; if (token) navigate('/student/roommates?invite=' + encodeURIComponent(token)) }} className="min-h-11 rounded-full bg-slate-900 px-5 text-sm font-medium text-white disabled:opacity-50">Open invitation</button>
    </section>
    {token && <section className="rounded-2xl border border-blue-200 bg-white p-5">
      <h2 className="font-semibold">Room invitation</h2>
      {preview.isPending && <p className="mt-2 text-sm text-slate-600">Checking invitation…</p>}
      {preview.isError && <p role="alert" className="mt-2 text-sm text-red-700">{preview.error.message}</p>}
      {preview.data && <><p className="mt-2 text-sm text-slate-700">{preview.data.invitation.eventName} · {preview.data.invitation.phaseName} · {preview.data.invitation.hostel}{preview.data.invitation.block ? ' · ' + preview.data.invitation.block : ''} · Room {preview.data.invitation.roomNumber}</p>
        <p className="mt-1 text-sm text-slate-600">{preview.data.availableBeds.length} eligible beds currently available. Accepting only opens this room in the normal individual booking flow; it does not reserve a bed.</p>
        {preview.data.sameFloorAlternatives.length > 0 && <p className="mt-1 text-xs text-slate-500">Nearby same-floor alternatives are available if this room fills.</p>}
        <button type="button" disabled={accept.isPending} onClick={() => accept.mutate({ path: '/student/room-invitations/' + encodeURIComponent(token) + '/accept', method: 'POST' }, { onSuccess: result => navigate('/student/immersions/phase/' + result.invitation.phaseId + '?roomId=' + encodeURIComponent(result.invitation.roomId)) })} className="mt-4 min-h-11 rounded-full bg-slate-900 px-5 text-sm font-medium text-white hover:bg-slate-800">{accept.isPending ? 'Opening room…' : 'Accept & view available beds'}</button>
      </>}
    </section>}
    {data.isPending && <p className="py-5 text-sm text-slate-500">Loading roommate coordination…</p>}
    {data.isError && <DataError message={data.error.message} retry={() => void data.refetch()} />}
    {data.data && <>
      <section className="space-y-3"><h2 className="text-lg font-semibold">Your confirmed rooms</h2>
        {data.data.bookings.length ? data.data.bookings.map(booking => <article key={booking.id} className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{booking.bed.room.floor.hostel.name}{booking.bed.room.floor.block ? ' · ' + booking.bed.room.floor.block.name : ''} · {booking.bed.room.floor.label} · Room {booking.bed.room.number}</h3><p className="mt-1 text-sm text-slate-600">Your bed: {booking.bed.label} · {booking.reference ?? 'Confirmed'}</p><p className="mt-1 text-xs text-slate-500">{booking.confirmedOccupancy} of {booking.bed.room.capacity} beds occupied · {booking.remainingBeds} remaining. Share an invitation; your friend must select and confirm their own bed.</p></div><span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">Confirmed</span></div>
          <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={save.isPending} onClick={() => inviteFor(booking.id, 'LINK')} className="min-h-10 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium hover:bg-slate-50">Create room link</button><form className="flex gap-2" onSubmit={event => { event.preventDefault(); inviteFor(booking.id, 'ROLL_NUMBER', roll[booking.id]) }}><input value={roll[booking.id] ?? ''} onChange={event => setRoll(current => ({ ...current, [booking.id]: event.target.value }))} placeholder="Exact roll number" aria-label="Friend roll number" className="min-h-10 w-44 rounded-xl border border-slate-200 px-3 text-sm" maxLength={40} /><button type="submit" disabled={!roll[booking.id] || save.isPending} className="min-h-10 rounded-full bg-slate-900 px-4 text-sm font-medium text-white disabled:opacity-50">Invite friend</button></form>
          </div>
        </article>) : <Nothing text="Confirm your own bed booking to invite friends to your room." />}
      </section>
      {createdLink && <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm"><p className="font-medium text-emerald-900">Secure room invitation created. It expires automatically.</p><div className="mt-2 flex gap-2"><input readOnly aria-label="Room invitation link" value={createdLink} className="min-w-0 flex-1 rounded-lg border border-emerald-200 bg-white px-3 py-2" /><button type="button" onClick={() => void navigator.clipboard?.writeText(createdLink)} className="rounded-full border border-emerald-300 px-4 font-medium">Copy</button></div></div>}
      <div className="grid gap-4 lg:grid-cols-2"><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Invitations you sent</h2>{data.data.sent.length ? <ul className="mt-3 space-y-2">{data.data.sent.map(item => <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 p-3 text-sm"><span>{item.room.floor.hostel.name} · Room {item.room.number} · {item.acceptedBy?.user.name ?? item.intendedStudent?.user.name ?? 'Open invite'} · {item.status.toLowerCase()}</span><button type="button" onClick={() => save.mutate({ path: '/student/room-invitations/' + item.id, method: 'DELETE' })} className="text-xs font-medium text-red-700">Revoke</button></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No active invitations.</p>}</section><section className="rounded-2xl border border-slate-200 bg-white p-5"><h2 className="font-semibold">Invitations received</h2>{data.data.received.length ? <ul className="mt-3 space-y-2">{data.data.received.map(item => <li key={item.id} className="rounded-xl bg-slate-50 p-3 text-sm">{item.inviter.user.name} invited you to {item.room.floor.hostel.name} · Room {item.room.number}. <span className="text-slate-500">{item.status.toLowerCase()}</span></li>)}</ul> : <p className="mt-2 text-sm text-slate-500">No active invitations.</p>}</section></div>
    </>}
  </>
}

type BedChoice = { bedId: string; bedLabel: string; roomId: string; roomNumber: string; roomCapacity: number; floorLabel: string; blockName: string | null; hostelId: string; hostelName: string }
type StudentBookingRecord = { id: string; bedId: string; reference: string | null; status: string; startsAt: string; endsAt: string; holdExpiresAt: string | null; createdAt: string; phase?: { id: string; name: string } | null; admission?: { checkedInAt: string | null; checkout: { departureAt: string } | null } | null;
  event: { id: string; name: string; timezone: string; instructions: string };
  bed: { label: string; room: { number: string; floor: { label: string; hostel: { id: string; name: string }; block: { name: string } | null } } } }
function AvailabilityExplorer({ items, selectedBed, onSelect, onHold, busy }: { items: BedChoice[]; selectedBed: string; onSelect: (id: string) => void; onHold: () => void; busy: boolean }) {
  const [hostelId,setHostelId] = useState('')
  const [block,setBlock] = useState('*')
  const [floor,setFloor] = useState('')
  const [room,setRoom] = useState('')
  const [capacity,setCapacity] = useState('')
  const [search,setSearch] = useState('')
  const hostels = [...new Map(items.map(item => [item.hostelId,{ id:item.hostelId,name:item.hostelName,count:items.filter(bed => bed.hostelId===item.hostelId).length }])).values()]
  const inHostel = items.filter(item => item.hostelId===hostelId)
  const blocks = [...new Set(inHostel.map(item => item.blockName ?? ''))]
  const inBlock = inHostel.filter(item => block==='*' || (item.blockName ?? '')===block)
  const floors = [...new Set(inBlock.map(item => item.floorLabel))]
  const inFloor = inBlock.filter(item => !floor || item.floorLabel===floor)
  const rooms = [...new Map(inFloor.map(item => [item.roomId,{ id:item.roomId,number:item.roomNumber,capacity:item.roomCapacity,beds:inFloor.filter(bed=>bed.roomId===item.roomId) }])).values()]
    .filter(item => (!capacity || String(item.capacity)===capacity) && item.number.toLowerCase().includes(search.toLowerCase()))
  const selected = items.find(item => item.bedId===selectedBed)
  return <div className="space-y-4 rounded-xl border border-border bg-slate-50 p-4">
    <div><h3 className="text-sm font-semibold">1 · Select a hostel</h3><div className="mt-2 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">{hostels.map(item =>
      <button key={item.id} type="button" aria-pressed={hostelId===item.id} onClick={()=>{setHostelId(item.id);setBlock('*');setFloor('');setRoom('');onSelect('')}} className={'rounded-lg border bg-white p-3 text-left text-sm transition-colors '+(hostelId===item.id?'border-blue-600 ring-1 ring-blue-600':'border-border hover:border-slate-400')}>
        <span className="block font-semibold">{item.name}</span><span className="mt-1 block text-xs text-slate-600">{item.count} eligible beds currently released</span>
      </button>)}</div></div>
    {!!hostelId && <>
      {blocks.length>0 && <div><h3 className="text-sm font-semibold">2 · Select a block</h3><div className="mt-2 flex flex-wrap gap-2"><button type="button" aria-pressed={block==='*'} onClick={()=>{setBlock('*');setFloor('');setRoom('')}} className={'rounded-full border px-3 py-1.5 text-sm '+(block==='*'?'border-blue-600 bg-blue-50 text-blue-800':'border-border bg-white')}>All blocks</button>{blocks.map(name=><button key={name||'none'} type="button" aria-pressed={block===name} onClick={()=>{setBlock(name);setFloor('');setRoom('')}} className={'rounded-full border px-3 py-1.5 text-sm '+(block===name?'border-blue-600 bg-blue-50 text-blue-800':'border-border bg-white')}>{name||'No block'}</button>)}</div></div>}
      <div><h3 className="text-sm font-semibold">3 · Select a floor</h3><div className="mt-2 flex flex-wrap gap-2">{floors.map(name=><button key={name} type="button" aria-pressed={floor===name} onClick={()=>{setFloor(name);setRoom('')}} className={'rounded-full border px-3 py-1.5 text-sm '+(floor===name?'border-blue-600 bg-blue-50 text-blue-800':'border-border bg-white')}>{name}</button>)}</div></div>
      {!!floor && <div className="space-y-3"><div className="flex flex-wrap items-end gap-3"><h3 className="mr-auto text-sm font-semibold">4 · Select a room <span className="font-normal text-slate-600">(schematic inventory view)</span></h3>
        <label className="space-y-1 text-xs font-medium">Search room<input className="block min-h-9 rounded-md border border-border bg-white px-2 text-sm" value={search} onChange={event=>setSearch(event.target.value)} placeholder="Room number" /></label>
        <label className="space-y-1 text-xs font-medium">Capacity<select className="block min-h-9 rounded-md border border-border bg-white px-2 text-sm" value={capacity} onChange={event=>setCapacity(event.target.value)}><option value="">Any</option>{[...new Set(rooms.map(item=>item.capacity))].sort((a,b)=>a-b).map(value=><option key={value} value={value}>{value} beds</option>)}</select></label></div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6">{rooms.map(item=><button key={item.id} type="button" aria-pressed={room===item.id} onClick={()=>{setRoom(item.id);onSelect('')}} className={'rounded-lg border bg-white p-3 text-left '+(room===item.id?'border-blue-600 ring-1 ring-blue-600':'border-border hover:border-slate-400')}>
          <span className="block font-semibold">Room {item.number}</span><span className="text-xs text-slate-600">{item.beds.length} of {item.capacity} beds open</span>
        </button>)}</div>
      </div>}
      {!!room && <div><h3 className="text-sm font-semibold">5 · Select an available bed in Room {rooms.find(item=>item.id===room)?.number}</h3><div className="mt-2 flex flex-wrap gap-2">{rooms.find(item=>item.id===room)?.beds.map(item=><button key={item.bedId} type="button" aria-pressed={selectedBed===item.bedId} onClick={()=>onSelect(item.bedId)} className={'min-h-11 min-w-20 rounded-lg border bg-white px-3 text-sm font-medium '+(selectedBed===item.bedId?'border-blue-600 ring-1 ring-blue-600':'border-border hover:border-slate-400')}>Bed {item.bedLabel} · Available</button>)}</div></div>}
      {selected && <div className="sticky bottom-2 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-200 bg-white p-3 shadow-sm"><p className="text-sm"><span className="font-semibold">Selected:</span> {selected.hostelName} · {selected.blockName ? selected.blockName+' · ' : ''}{selected.floorLabel} · Room {selected.roomNumber} · Bed {selected.bedLabel}</p><Button type="button" disabled={busy} onClick={onHold}><BedDouble size={16} /> Hold this bed</Button></div>}
    </>}
  </div>
}
function BookingPanel({ event }: { event: Event }) {
  const [bedId,setBedId] = useState('')
  const [acknowledged,setAcknowledged] = useState(false)
  const save = useSave<{ id: string; status: string; holdExpiresAt?: string | null }>()
  const root = '/student/events/' + event.id + '/bookings'
  return <div className="space-y-4">
    <Data<{ items: StudentBookingRecord[] }> path={root} render={bookings => <>
      {bookings.items.length > 0 && <ul className="space-y-2">{bookings.items.map(booking => <li key={booking.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border p-3 text-sm">
        <div><p className="font-semibold">{booking.bed.room.floor.hostel.name} · Room {booking.bed.room.number} · Bed {booking.bed.label}</p>
          <p className="text-xs text-slate-600">{booking.bed.room.floor.block?.name ? booking.bed.room.floor.block.name + ' · ' : ''}{booking.bed.room.floor.label} · {booking.status === 'HOLD' && booking.holdExpiresAt ? 'Hold until ' + time(booking.holdExpiresAt,event.timezone) : booking.status}{booking.reference ? ' · '+booking.reference : ''}</p></div>
        <div className="flex gap-2">{booking.status === 'HOLD' && <Button type="button" disabled={!acknowledged || save.isPending} onClick={() => save.mutate({ path: root + '/' + booking.id + '/confirm', method: 'POST', data: { acknowledged: true } })}>Confirm bed</Button>}
          {['HOLD','CONFIRMED'].includes(booking.status) && <Button type="button" variant="outline" onClick={() => save.mutate({ path: root + '/' + booking.id, method: 'DELETE' })}>Cancel</Button>}</div>
      </li>)}</ul>}
      {bookings.items.some(booking => booking.status === 'HOLD') && <label className="flex items-start gap-2 text-sm text-slate-700"><input type="checkbox" className="mt-1" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} />I have read and agree to the published accommodation instructions.</label>}
      <Data<{ items: BedChoice[]; waitlistEnabled: boolean; bookingSupported: boolean; unsupportedReason: string | null }> path={'/student/events/' + event.id + '/booking/availability'} render={availability => <>
        <p className="text-sm text-slate-600">Select from inventory released to your accommodation category. The schematic room view is not a floor plan. Holds expire automatically; a confirmed booking reserves this bed for the published accommodation dates.</p>
        {!availability.bookingSupported && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{availability.unsupportedReason} Contact the immersion administrator for the current booking process.</p>}
        {availability.bookingSupported && availability.items.length ? <AvailabilityExplorer items={availability.items} selectedBed={bedId} onSelect={setBedId} busy={save.isPending}
          onHold={() => save.mutate({ path: root + '/hold', method: 'POST', data: { bedId, idempotencyKey: crypto.randomUUID() } })} />
          : availability.bookingSupported && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">No eligible beds are currently available.</p>}
        {availability.bookingSupported && !availability.items.length && availability.waitlistEnabled && <Button type="button" variant="outline" onClick={() => save.mutate({ path: root + '/waitlist', method: 'POST' })}><Clock3 size={16} /> Join waitlist</Button>}
      </>} />
    </>} />
    {save.error && <ErrorState message={save.error.message} />}
    {save.isSuccess && <p role="status" className="text-sm font-medium text-emerald-800">Booking request updated. Review the status above.</p>}
  </div>
}

type PassRecord = { id: string; instituteId?: string; version: number; status: string; issuedAt: string; expiresAt: string; qrDataUrl?: string; reference: string | null }
type ArrivalSlotData = { current: { id: string; slot: { id: string; startsAt: string; endsAt: string; counter?: { name: string; location: string } | null }; arrivalDelay?: { reason: string; estimatedAt: string | null } | null } | null;
  slots: Array<{ id: string; startsAt: string; endsAt: string; remaining: number; counter?: { name: string; location: string } | null }> }
function ArrivalPass({ booking, pastClaims = [] }: { booking: StudentBookingRecord; pastClaims?: StudentBookingRecord[] }) {
  const { t } = useTranslation()
  const user = useSession(state => state.session?.user)
  const passQuery = useM3<PassRecord>('/student/bookings/' + booking.id + '/pass')
  const [pass,setPass] = useState<PassRecord | null>(null)
  const save = useSave<PassRecord>(value => setPass(value))
  const slots = useM3<ArrivalSlotData>('/student/bookings/' + booking.id + '/arrival-slots')
  const slotSave = useSave()
  const [slotId,setSlotId] = useState('')
  const [delay,setDelay] = useState('')
  const [estimatedArrival,setEstimatedArrival] = useState('')
  const [copied,setCopied] = useState(false)
  const [calendarError,setCalendarError] = useState('')
  const [pdfPending,setPdfPending] = useState(false)
  const [pdfError,setPdfError] = useState('')
  const [offlinePass,setOfflinePass] = useState<OfflinePass | null>(null)
  const [offlineBusy,setOfflineBusy] = useState(false)
  const [offlineError,setOfflineError] = useState('')
  const [networkOnline,setNetworkOnline] = useState(() => navigator.onLine)
  const reduceMotion = useReducedMotion()
  const root = '/immersion/student/bookings/' + booking.id
  const activePass = pass ?? passQuery.data
  const onlinePass = networkOnline ? activePass : null
  useEffect(() => {
    const onOnline = () => setNetworkOnline(true)
    const onOffline = () => setNetworkOnline(false)
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    return () => { window.removeEventListener('online', onOnline); window.removeEventListener('offline', onOffline) }
  }, [])
  useEffect(() => {
    if (!user) { setOfflinePass(null); return }
    let cancelled = false
    void readOfflinePass(user.id, activePass?.instituteId ?? null, booking.id).then(saved => { if (!cancelled) setOfflinePass(saved) })
      .catch(() => { if (!cancelled) setOfflineError('Saved offline pass could not be checked on this device.') })
    return () => { cancelled = true }
  }, [user?.id, activePass?.instituteId, booking.id])
  useEffect(() => {
    if (!user || !activePass?.instituteId || !offlinePass || !passQuery.data) return
    if (passQuery.data.status !== 'ACTIVE' || passQuery.data.id !== offlinePass.passId || passQuery.data.version !== offlinePass.version) {
      void removeOfflinePass(user.id, activePass.instituteId, booking.id).then(() => setOfflinePass(null))
        .catch(() => setOfflineError('This saved pass may be outdated. Remove it manually before relying on the current pass.'))
    }
  }, [user?.id, activePass?.instituteId, booking.id, offlinePass, passQuery.data?.id, passQuery.data?.version, passQuery.data?.status])
  const hasPass = networkOnline && (activePass?.status === 'ACTIVE' || activePass?.status === 'ISSUED')
  const offlinePassExpired = !!offlinePass && Date.parse(offlinePass.expiresAt) <= Date.now()
  const checkedIn = !!booking.admission?.checkedInAt
  const readiness = (booking.status === 'CONFIRMED' ? 40 : 0) + (slots.data?.current ? 20 : 0) + (hasPass ? 20 : 0) + (checkedIn ? 20 : 0)
  const copyReference = async () => {
    if (!booking.reference || !navigator.clipboard) return
    await navigator.clipboard.writeText(booking.reference)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1800)
  }
  const download = async () => {
    setPdfError(''); setPdfPending(true)
    try { const blob = await authorized<Blob>(root + '/pass.pdf', { method: 'POST' }, true)
      const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = `CampusSync-pass-${booking.reference ?? booking.id}.pdf`; a.click(); window.setTimeout(() => URL.revokeObjectURL(href), 1000)
    } catch (error) { setPdfError(error instanceof Error ? error.message : 'The pass PDF could not be downloaded. Try again.') }
    finally { setPdfPending(false) }
  }
  const downloadCalendar = () => {
    try {
      setCalendarError('')
      const base = `${booking.event.name} · ${booking.phase?.name ?? 'Accommodation'}`
      const events = [
        { id: `${booking.id}-checkin`, title: `${base} · Check-in opens`, description: 'Accommodation check-in opening. Confirm current instructions in CampusSync.', startsAt: booking.startsAt, endsAt: new Date(Date.parse(booking.startsAt) + 30 * 60_000).toISOString() },
        ...(slots.data?.current ? [{ id: `${booking.id}-arrival-${slots.data.current.id}`, title: `${base} · Arrival appointment`, description: `Arrival appointment at ${slots.data.current.slot.counter?.name ?? 'the assigned counter'}.`, startsAt: slots.data.current.slot.startsAt, endsAt: slots.data.current.slot.endsAt }] : []),
        { id: `${booking.id}-checkout`, title: `${base} · Checkout deadline`, description: 'Checkout deadline. Follow current hostel departure instructions.', startsAt: booking.endsAt, endsAt: new Date(Date.parse(booking.endsAt) + 30 * 60_000).toISOString() },
      ]
      const blob = new Blob([createStudentCalendar(events)], { type: 'text/calendar;charset=utf-8' })
      const href = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = href; a.download = `CampusSync-stay-${booking.reference ?? booking.id}.ics`; a.click(); window.setTimeout(() => URL.revokeObjectURL(href), 1000)
    } catch (error) { setCalendarError(error instanceof Error ? error.message : 'Calendar export could not be created.') }
  }
  const saveForOffline = async () => {
    if (!user || !activePass?.instituteId || !activePass.qrDataUrl || activePass.status !== 'ACTIVE' || !activePass.expiresAt) return
    setOfflineBusy(true); setOfflineError('')
    try {
      const saved: OfflinePass = {
        key: `${user.id}:${activePass.instituteId}:${booking.id}`,
        userId: user.id, instituteId: activePass.instituteId, bookingId: booking.id,
        passId: activePass.id, version: activePass.version, status: activePass.status,
        reference: activePass.reference, qrDataUrl: activePass.qrDataUrl,
        hostel: booking.bed.room.floor.hostel.name, room: booking.bed.room.number,
        bed: booking.bed.label, phase: booking.phase?.name ?? booking.event.name,
        startsAt: booking.startsAt, endsAt: booking.endsAt, savedAt: new Date().toISOString(), expiresAt: activePass.expiresAt,
      }
      await saveOfflinePass(saved); setOfflinePassOwnerHint(user.id, activePass.instituteId); setOfflinePass(saved)
    } catch (error) { setOfflineError(error instanceof Error ? error.message : 'Pass could not be saved for offline viewing.') }
    finally { setOfflineBusy(false) }
  }
  const removeSavedPass = async () => {
    const instituteId = activePass?.instituteId ?? offlinePass?.instituteId
    if (!user || !instituteId) return
    setOfflineBusy(true); setOfflineError('')
    try { await removeOfflinePass(user.id, instituteId, booking.id); setOfflinePass(null); clearOfflinePassOwnerHint() }
    catch (error) { setOfflineError(error instanceof Error ? error.message : 'Saved pass could not be removed.') }
    finally { setOfflineBusy(false) }
  }
  const stageItems = [
    { label: 'Bed confirmed', complete: booking.status === 'CONFIRMED' },
    { label: 'Arrival time', complete: !!slots.data?.current },
    { label: 'Gate QR pass', complete: hasPass },
    { label: 'Departure', complete: !!booking.admission?.checkout },
  ]
  const ticks = Array.from({ length: 22 }, (_, index) => {
    const angle = Math.PI - Math.PI * index / 21
    const x = 120 + 88 * Math.cos(angle)
    const y = 112 - 88 * Math.sin(angle)
    return <line key={index} x1={x} y1={y} x2={x} y2={y + 9} stroke={index < Math.round(readiness / 100 * 22) ? '#6366F1' : '#E2E8F0'} strokeWidth="6" strokeLinecap="round" />
  })
  const calendarDate = (value: string) => new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric',timeZone:booking.event.timezone}).format(new Date(value))
  const checkoutDone = !!booking.admission?.checkout
  return <motion.div initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.28}} className="mt-5 grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
    <div className="flex flex-col gap-5 lg:col-span-8">
      <section aria-label="Confirmed accommodation" className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex flex-wrap items-start justify-between gap-3"><div className="min-w-0"><Link to="/student" className="text-lg font-semibold tracking-tight text-slate-950 hover:text-indigo-700">{booking.event.name}</Link><button type="button" onClick={()=>void copyReference()} disabled={!booking.reference} className="ml-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-slate-50 px-3 py-1.5 align-middle text-xs font-medium text-slate-600 hover:bg-slate-100"><span className="truncate">{booking.reference ?? 'Reference pending'}</span>{copied?<Check size={13}/>:<Copy size={13}/>}<span>{copied?'Copied ✓':'Copy'}</span></button></div><span className="rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800">{checkoutDone?'Completed':booking.status==='CONFIRMED'?'Confirmed':booking.status}</span></div>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">{[
          ['Hostel & block',booking.bed.room.floor.block ? `${booking.bed.room.floor.hostel.name} · Block ${booking.bed.room.floor.block.name}` : booking.bed.room.floor.hostel.name],
          ['Floor & room',`${booking.bed.room.floor.label} · Room ${booking.bed.room.number}`],
          ['Assigned bed',`${booking.bed.label}${booking.phase?.name?' · '+booking.phase.name:''}`],
          ['Stay window',`${calendarDate(booking.startsAt)} – ${calendarDate(booking.endsAt)}`],
        ].map(([label,value])=><div key={label} className="min-w-0 rounded-2xl border border-slate-100 bg-slate-50/80 p-3.5"><p className="text-[11px] font-medium text-slate-500">{label}</p><p className="mt-1.5 break-words text-sm font-semibold leading-5 text-slate-900">{value}</p>{label==='Stay window'&&<p className="mt-1 text-[11px] text-slate-500">{time(booking.startsAt,booking.event.timezone)} → {time(booking.endsAt,booking.event.timezone)}</p>}</div>)}</div>
        <div className="mt-4 border-t border-slate-100 pt-4"><ol aria-label="Check-in journey" className="grid grid-cols-2 gap-2 sm:grid-cols-4">{stageItems.map((item,index)=><li key={item.label} className={'flex min-h-9 items-center gap-2 rounded-full px-3 py-2 text-[11px] font-medium '+(item.complete?'bg-emerald-50 text-emerald-800':'bg-slate-50 text-slate-500')}><span className="grid size-5 shrink-0 place-items-center rounded-full bg-white text-[10px]">{item.complete?<Check size={12}/>:index+1}</span><span>{['Bed confirmed','Arrival slot reserved','Gate QR verification','Departure & checkout'][index]}{item.complete?' ✓':''}</span></li>)}</ol></div>
      </section>
      <section aria-label="Arrival appointment" className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
        <div><h2 className="text-lg font-semibold tracking-tight">Arrival appointment</h2><p className="mt-1 text-sm text-slate-500">Choose an available reporting time for your assigned hostel.</p></div>
        {slots.isLoading ? <p className="mt-4 text-sm text-slate-500">Loading reporting times…</p> : slots.isError ? <p role="alert" className="mt-4 rounded-2xl bg-rose-50 p-3 text-sm text-rose-800">Arrival times could not be loaded. You can retry by revisiting this page.</p> : slots.data?.current ? <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-indigo-100 bg-indigo-50/70 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-indigo-700">Reserved reporting time</p><p className="mt-1 font-semibold">{time(slots.data.current.slot.startsAt,booking.event.timezone)} – {time(slots.data.current.slot.endsAt,booking.event.timezone)}</p></div><span className="rounded-full bg-white/80 px-3 py-1.5 text-xs font-medium text-indigo-800">{slots.data.current.slot.counter?.name ?? 'Hostel arrival counter'}{slots.data.current.slot.counter?.location ? ' · ' + slots.data.current.slot.counter.location : ''}</span>{slots.data.current.arrivalDelay && <p className="w-full text-sm text-amber-800">Delay reported: {slots.data.current.arrivalDelay.reason}</p>}</div> : <p className="mt-4 text-sm text-slate-600">No arrival time selected.</p>}
        <div className="mt-4"><Button type="button" variant="outline" className="min-h-11 rounded-full" onClick={downloadCalendar}>{t('accommodation.calendarDownload')}</Button>{calendarError && <p role="alert" className="mt-2 text-sm text-rose-800">{calendarError}</p>}</div>
        {!!slots.data?.slots.length && <div className="mt-4 grid grid-cols-1 items-end gap-3 sm:grid-cols-12"><label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-7">Available reporting time<select className="block min-h-11 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-4 py-3 text-sm text-slate-900 focus:border-slate-900 focus:bg-white" value={slotId} onChange={e => setSlotId(e.target.value)}><option value="">Choose a time</option>{slots.data.slots.filter(item => item.remaining > 0).map(item => <option key={item.id} value={item.id}>{time(item.startsAt,booking.event.timezone)} – {time(item.endsAt,booking.event.timezone)} · {item.remaining} spaces</option>)}</select></label><Button type="button" className="min-h-11 rounded-full bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-3" disabled={!slotId || slotSave.isPending} onClick={() => slotSave.mutate({ path: '/student/bookings/' + booking.id + '/arrival-slot', method: 'POST', data: { slotId } })}>Save arrival time</Button>{slots.data.current && <Button type="button" variant="outline" className="min-h-11 rounded-full border-slate-200 text-xs font-medium sm:col-span-2" disabled={slotSave.isPending} onClick={() => slotSave.mutate({ path: '/student/bookings/' + booking.id + '/arrival-slot', method: 'DELETE' })}>Cancel time</Button>}</div>}
        <div className="mt-5 border-t border-slate-100 pt-5"><h3 className="font-semibold">Report a delay</h3><p className="mt-1 text-sm text-slate-500">Let the hostel team know if your arrival time changes.</p><div className="mt-3 flex flex-wrap gap-2">{['Train delayed','Flight delayed','Arriving next morning'].map(reason=><button key={reason} type="button" onClick={()=>setDelay(current=>current ? current + ' · ' + reason : reason)} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">{reason}</button>)}</div><form className="mt-3 grid gap-3 sm:grid-cols-12 sm:items-end" onSubmit={e => { e.preventDefault(); slotSave.mutate({ path: '/student/bookings/' + booking.id + '/delay', method: 'POST', data: { arrival: new Date(estimatedArrival).toISOString(), message: delay, assistanceRequested: false } }, { onSuccess: () => { setDelay(''); setEstimatedArrival('') } }) }}><label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-4">Estimated arrival<input type="datetime-local" required className="block min-h-11 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 text-sm font-normal focus:bg-white focus:border-slate-900" value={estimatedArrival} onChange={e => setEstimatedArrival(e.target.value)} /></label><label className="space-y-1.5 text-xs font-medium text-slate-600 sm:col-span-5">Message to the hostel team<input className="block min-h-11 w-full rounded-2xl border border-slate-200/80 bg-slate-50/70 px-3 text-sm font-normal focus:bg-white focus:border-slate-900" value={delay} onChange={e => setDelay(e.target.value)} maxLength={600} placeholder="Optional details" /></label><Button type="submit" className="min-h-11 rounded-full bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800 sm:col-span-3" disabled={!estimatedArrival || slotSave.isPending}>Report a delay</Button></form>{slotSave.error && <ErrorState message={slotSave.error.message} />}{slotSave.isSuccess && <p role="status" className="mt-2 text-sm text-emerald-800">Your arrival update was saved.</p>}</div>
      </section>
      <section className="rounded-3xl bg-white/75 p-5 backdrop-blur-md"><div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4"><div><h2 className="font-semibold">Departure and checkout</h2><p className="mt-1 max-w-2xl text-sm text-slate-500">Checkout opens after staff records your physical admission. If you did not check in, contact the hostel office to close your reservation correctly.</p></div><span className={'shrink-0 rounded-full px-3 py-1.5 text-xs font-semibold '+(checkedIn?'bg-emerald-50 text-emerald-800':'bg-slate-100 text-slate-600')}>{checkedIn?'Available after check-in':'Unlocks at check-in'}</span></div><StudentCheckout bookingId={booking.id} /></section>
      {pastClaims.length>0&&<details className="group rounded-3xl bg-white/75 p-5 backdrop-blur-md"><summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4 font-semibold"><span>Past &amp; cancelled claims ({pastClaims.length})</span><ChevronDown size={17} className="transition-transform group-open:rotate-180"/></summary><ul className="mt-3 space-y-2">{pastClaims.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-100 bg-white/90 p-4 text-sm"><div><p className="font-medium">{item.reference ?? `${item.bed.room.number} · ${item.bed.label}`} · {item.status==='EXPIRED'?'Expired':item.admission?.checkout?'Completed':'Cancelled'}</p><p className="mt-1 text-xs text-slate-500">{item.event.name} · {item.bed.room.floor.hostel.name} · Room {item.bed.room.number} · Bed {item.bed.label}</p><p className="mt-1 text-xs text-slate-500">{time(item.startsAt,item.event.timezone)} – {time(item.endsAt,item.event.timezone)}</p></div><Link to="/student/bookings?view=history" className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">View record</Link></li>)}</ul></details>}
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4">
      <section aria-label="Digital allotment pass" className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div><h2 className="text-lg font-semibold tracking-tight">Digital allotment pass</h2><p className="mt-1 text-sm text-slate-500">Show this pass at your assigned hostel counter.</p></div>{!networkOnline && <p role="status" className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">Device is offline. Pass validity cannot be checked; only a saved copy is available and it cannot authorize admission.</p>}<div className="mt-4 rounded-2xl bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950 p-5 text-white shadow-sm"><div className="flex items-start justify-between gap-3"><div><p className="text-[10px] font-semibold tracking-[.14em] text-indigo-200">IIT PATNA · {booking.bed.room.floor.hostel.name.toUpperCase()}</p><p className="mt-2 text-xs text-indigo-100">{booking.event.name}</p></div><span className="rounded-full bg-white/15 px-2.5 py-1 text-[10px] font-semibold uppercase">{booking.phase?.name ?? 'Confirmed'}</span></div><div className="my-4 flex min-h-36 items-center justify-center rounded-2xl bg-white p-3">{(onlinePass?.qrDataUrl || (!offlinePassExpired && offlinePass?.qrDataUrl)) ? <img src={onlinePass?.qrDataUrl ?? offlinePass!.qrDataUrl} width="132" height="132" alt={onlinePass ? 'Secure digital allotment QR code' : 'Saved QR image; current validity is unverified'} /> : <div className="flex flex-col items-center gap-2 text-slate-400"><QrCode size={72} strokeWidth={1.4}/><span className="text-xs">{passQuery.isLoading?'Loading pass…':networkOnline?'Issue your QR pass to display it here':offlinePassExpired?'Saved pass has expired':'No offline pass copy is saved on this device'}</span></div>}</div><div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-semibold text-white">{booking.reference ?? 'Reference pending'}</span><span className="text-xs text-indigo-100">Room {booking.bed.room.number} · {booking.bed.label}</span></div><div className="mt-3 flex items-center justify-between border-t border-white/15 pt-3 text-xs text-indigo-100"><span>{time(booking.startsAt,booking.event.timezone)}</span><span>{onlinePass?.expiresAt?`Pass expires ${time(onlinePass.expiresAt,booking.event.timezone)}`:'Saved validity unverified'}</span></div></div><div className="mt-4 grid grid-cols-2 gap-2.5"><Button type="button" variant="outline" className="min-h-10 rounded-full border-slate-200 text-xs font-semibold" disabled={!networkOnline || save.isPending} onClick={()=>save.mutate({path:'/student/bookings/'+booking.id+'/pass/issue',method:'POST'})}><QrCode size={14}/>{hasPass?'Refresh QR pass':'Get QR pass'}</Button><Button type="button" className="min-h-10 rounded-full bg-slate-900 text-xs font-semibold text-white hover:bg-slate-800" onClick={()=>void download()} disabled={!networkOnline || pdfPending}><Download size={14}/>{pdfPending?'Preparing PDF…':'Download PDF'}</Button></div>{passQuery.isError&&<ErrorState message="The current pass could not be retrieved." />}{save.error&&<ErrorState message={save.error.message} />}{pdfError&&<ErrorState message={pdfError}/>}</section>
      {!activePass?.qrDataUrl && offlinePass && <section className="rounded-2xl border border-amber-300 bg-amber-50 p-4"><h3 className="font-semibold text-amber-950">{offlinePassExpired ? 'Offline saved pass expired' : 'Offline saved pass · validity not verified'}</h3><p className="mt-1 text-sm text-amber-900">{offlinePass.hostel} · Room {offlinePass.room} · Bed {offlinePass.bed} · {offlinePass.phase}</p><p className="mt-1 text-xs text-amber-900">{offlinePassExpired ? 'The saved expiration time has passed according to this device clock. Do not use this copy for admission.' : `Saved ${new Date(offlinePass.savedAt).toLocaleString()}. Current validity is unknown while offline.`} A saved QR image does not authorize admission; staff must verify it online.</p>{!offlinePassExpired && <img className="mt-3 rounded-lg bg-white p-2" src={offlinePass.qrDataUrl} width="160" height="160" alt="Saved QR image; current validity is unverified" />}<Button type="button" variant="outline" className="mt-3 min-h-11" disabled={offlineBusy} onClick={() => void removeSavedPass()}>Remove offline copy</Button>{offlineError && <p role="alert" className="mt-2 text-sm text-rose-800">{offlineError}</p>}</section>}
      {activePass?.qrDataUrl && activePass.status === 'ACTIVE' && <section className="rounded-2xl border border-slate-200 bg-white p-4"><h3 className="font-semibold">Offline pass copy</h3><p className="mt-1 text-sm text-slate-600">Save a minimal pass copy on this device for viewing without a connection. Offline display cannot confirm revocation or authorize admission. Shared-device browser storage may be inspected by someone with access to this device.</p>{offlinePass ? <><p className="mt-2 text-xs text-slate-500">Saved {new Date(offlinePass.savedAt).toLocaleString()} · expires {new Date(offlinePass.expiresAt).toLocaleString()}</p><Button type="button" variant="outline" className="mt-2 min-h-11" disabled={offlineBusy} onClick={() => void removeSavedPass()}>Remove offline copy</Button></> : <Button type="button" variant="outline" className="mt-2 min-h-11" disabled={offlineBusy || !user || !activePass.instituteId} onClick={() => void saveForOffline()}>{offlineBusy ? 'Saving…' : 'Save for offline use'}</Button>}{offlineError && <p role="alert" className="mt-2 text-sm text-rose-700">{offlineError}</p>}</section>}
      <section className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="text-lg font-semibold tracking-tight">Check-in readiness</h2><p className="mt-1 text-sm text-slate-500">Bed claim, QR pass and arrival time status</p><div className="relative mx-auto mt-4 w-full max-w-[260px]"><svg viewBox="0 0 240 145" role="img" aria-label={`${readiness}% check-in readiness`} className="mx-auto w-full overflow-visible">{ticks}</svg><span className="absolute left-1/2 top-[44%] -translate-x-1/2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">{readiness}%</span><div className="-mt-7 text-center"><p className="text-3xl font-semibold tracking-tight">{readiness}%</p><p className="mt-1 text-xs text-slate-500">{checkedIn?'Stay in progress':hasPass&&slots.data?.current?'Ready for gate scan':'Reservation confirmed'}</p></div></div><div className="mt-4 space-y-2 border-t border-slate-100 pt-4">{stageItems.map((item,index)=><div key={item.label} className="flex items-center gap-2 text-sm"><span className={'grid size-5 place-items-center rounded-full '+(item.complete?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-400')}>{item.complete?<Check size={12}/>:<span className="text-[10px]">{index+1}</span>}</span><span className={item.complete?'text-slate-800':'text-slate-500'}>{item.label}</span></div>)}</div><div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Desk</p><p className="mt-1 text-sm font-semibold">{slots.data?.current?.slot.counter?.name ?? 'Assigned hostel desk'}</p></div><div><p className="text-xs text-slate-500">Stay</p><p className="mt-1 text-sm font-semibold">{Math.max(0,Math.round((Date.parse(booking.endsAt)-Date.parse(booking.startsAt))/86400000))} nights</p></div></div></section>
    </aside>
  </motion.div>
}

function OfflinePassRevocationSync() {
  const user = useSession(state => state.session?.user)
  const queryClient = useQueryClient()
  const [onlineCycle, setOnlineCycle] = useState(0)
  useEffect(() => {
    const onOnline = () => setOnlineCycle(value => value + 1)
    window.addEventListener('online', onOnline)
    return () => window.removeEventListener('online', onOnline)
  }, [])
  useEffect(() => {
    if (!user || !navigator.onLine) return
    let cancelled = false
    void (async () => {
      try {
        // Revalidate the authenticated session and fetch current ownership and
        // reservation state before reconciling any private offline snapshot.
        const current = await authorized<{ items: StudentBookingRecord[] }>('/student/bookings')
        if (cancelled) return
        queryClient.setQueryData(['immersion', user.id, '/student/bookings'], current)
        const saved = await listOfflinePassesForOwner(user.id)
        await Promise.allSettled(saved.map(async item => {
        if (cancelled) return
        const booking = current.items.find(candidate => candidate.id === item.bookingId)
        if (!booking || booking.status !== 'CONFIRMED') {
          await removeOfflinePass(user.id, item.instituteId, item.bookingId)
          return
        }
        try {
          const current = await authorized<PassRecord | null>('/student/bookings/' + item.bookingId + '/pass')
          if (!current || current.status !== 'ACTIVE' || current.id !== item.passId || current.version !== item.version) {
            await removeOfflinePass(user.id, item.instituteId, item.bookingId)
          }
        } catch { /* Preserve the local copy when connectivity or authentication could not be revalidated. */ }
        }))
      } catch { /* Preserve local data when the session or authoritative API cannot be revalidated. */ }
    })()
    return () => { cancelled = true }
  }, [user?.id, onlineCycle, queryClient])
  return null
}

export function MyBookings({ defaultView }: { defaultView?: 'passes' }) {
  const [searchParams] = useSearchParams()
  const passesView = searchParams.get('view') === 'passes' || defaultView === 'passes'
  const historyView = searchParams.get('view') === 'history'
  const arrivalView = searchParams.get('view') === 'arrival'
  const activeSection = passesView ? 'passes' : historyView ? 'history' : arrivalView ? 'arrival' : 'current'
  return <>
    <Heading title={passesView ? 'Digital pass' : historyView ? 'Booking history' : arrivalView ? 'Arrival and departure' : 'My bookings'} detail={passesView ? 'Your QR entry pass and arrival details appear with confirmed accommodation.' : historyView ? 'Cancelled, expired and completed stays remain available here.' : arrivalView ? 'Manage your arrival time, check-in pass and checkout.' : 'Your current valid accommodation reservation.'} back="/student/immersions" actions={<button type="button" onClick={()=>window.print()} className="inline-flex min-h-9 items-center gap-2 rounded-full border border-slate-200/80 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"><Printer size={14}/>Print confirmation</button>} />
    <nav aria-label="My stay sections" className="flex flex-wrap gap-2">{[['My bookings','/student/bookings','current'],['Digital pass','/student/stay/pass','passes'],['Arrival and departure','/student/bookings?view=arrival','arrival'],['Booking history','/student/bookings?view=history','history'],['Requests','/student/requests','requests']].map(([label,to,view])=><Link key={to} to={to} aria-current={activeSection===view?'page':undefined} className={'inline-flex min-h-9 items-center rounded-full px-4 text-sm font-medium '+(activeSection===view?'bg-slate-900 text-white':'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50')}>{label}</Link>)}</nav>
    <Data<{ items: StudentBookingRecord[] }> path="/student/bookings" render={data => {
      const historyStatus = (booking: StudentBookingRecord) => ['CANCELLED', 'EXPIRED', 'REJECTED', 'WITHDRAWN'].includes(booking.status) || !!booking.admission?.checkout
      const items = passesView || arrivalView ? data.items.filter(booking => booking.status === 'CONFIRMED' && !historyStatus(booking))
        : historyView ? data.items.filter(historyStatus)
          : data.items.filter(booking => ['HOLD', 'CONFIRMED', 'WAITLISTED'].includes(booking.status) && !historyStatus(booking))
      const pastClaims = data.items.filter(historyStatus)
      const passSync = <OfflinePassRevocationSync />
      if (!items.length) return <>{passSync}<Nothing text={passesView ? 'A digital pass will appear here after a booking is confirmed.' : historyView ? 'You do not have any booking history yet.' : 'You do not have a current reservation yet. When your phase booking window is open, continue from Overview to book your bed.'} /></>
      if (historyView) return <>{passSync}<section className="rounded-3xl bg-white/75 p-5 backdrop-blur-md"><h2 className="font-semibold">Past &amp; cancelled claims ({items.length})</h2><ul className="mt-3 space-y-2">{items.map(item=><li key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4"><div><p className="font-medium">{item.event.name} · {item.status==='EXPIRED'?'Expired':item.admission?.checkout?'Completed':'Cancelled'}</p><p className="mt-1 text-sm text-slate-600">{item.bed.room.floor.hostel.name}{item.bed.room.floor.block?' · Block '+item.bed.room.floor.block.name:''} · {item.bed.room.floor.label} · Room {item.bed.room.number} · Bed {item.bed.label}</p><p className="mt-1 text-xs text-slate-500">{time(item.startsAt,item.event.timezone)} – {time(item.endsAt,item.event.timezone)}{item.reference?' · '+item.reference:''}</p>{item.admission?.checkout&&<Link to="/student/feedback" className="mt-2 inline-flex min-h-10 items-center text-sm font-semibold text-blue-800 underline underline-offset-4">Share post-stay feedback</Link>}</div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-600">{item.status==='EXPIRED'?'Expired':item.admission?.checkout?'Completed':'Cancelled'}</span></li>)}</ul></section></>
      return <div className="space-y-5">{passSync}{items.map(booking=>booking.status==='CONFIRMED' ? <ArrivalPass key={booking.id} booking={booking} pastClaims={activeSection==='current'?pastClaims:[]} /> : <article key={booking.id} className="rounded-3xl bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex flex-wrap items-start justify-between gap-3"><div><Link to="/student" className="text-lg font-semibold tracking-tight hover:text-indigo-700">{booking.event.name}</Link><p className="mt-2 text-sm text-slate-600">{booking.bed.room.floor.hostel.name} · Room {booking.bed.room.number} · Bed {booking.bed.label}</p><p className="mt-1 text-xs text-slate-500">{time(booking.startsAt,booking.event.timezone)} – {time(booking.endsAt,booking.event.timezone)}{booking.reference?' · '+booking.reference:''}</p>{booking.status === 'HOLD' && booking.phase?.id && <Link to={'/student/immersions/phase/' + booking.phase.id} className="mt-3 inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white">Resume reservation review</Link>}</div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{booking.status}</span></div></article>)}</div>
    }} />
  </>
}

type Notice = { id: string; eventId: string; title: string; body: string; readAt: string | null; createdAt: string }
export function Notifications() {
  const [page,setPage] = useState(1)
  const [filter,setFilter] = useState<'all'|'unread'>('all')
  const save = useSave()
  const path = '/student/notifications?page=' + page + (filter === 'unread' ? '&unreadOnly=true' : '')
  return <>
    <Heading title="Notifications" detail="Campus registration, schedule and accommodation updates." back="/student/immersions" />
    {save.error && <ErrorState message={save.error.message} />}
    <Data<Page<Notice> & { unread: number }> path={path} render={data => <>
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600" aria-live="polite">{data.unread} unread</p><div className="flex items-center gap-2"><div className="flex rounded-full bg-slate-100 p-1" role="group" aria-label="Filter notifications">{(['all','unread'] as const).map(value=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>{setFilter(value);setPage(1)}} className={'rounded-full px-3 py-1.5 text-xs font-medium '+(filter===value?'bg-white text-slate-900 shadow-sm':'text-slate-600')}>{value==='all'?'All':'Unread'}</button>)}</div>{data.unread>0&&<Button type="button" variant="outline" disabled={save.isPending} onClick={()=>save.mutate({path:'/student/notifications/read-all',method:'POST'})}>Mark all read</Button>}</div></div>
      {data.items.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-white px-5">{data.items.map(notice =>
        <li key={notice.id} className="flex flex-wrap items-start justify-between gap-3 py-4">
          <div className="min-w-0"><h2 className="font-semibold">{notice.title}</h2><p className="mt-1 whitespace-pre-wrap text-sm text-slate-700">{notice.body}</p>
            <p className="mt-1 text-xs text-slate-600">{time(notice.createdAt)}</p></div>
          <div className="flex flex-wrap gap-1"><LinkButton to={'/student/immersions/' + notice.eventId}>View immersion</LinkButton>
            <Button type="button" variant="ghost" onClick={() => save.mutate({ path: '/student/notifications/' + notice.id, method: 'PATCH', data: { read: !notice.readAt } })}>{notice.readAt ? 'Mark unread' : 'Mark read'}</Button></div>
        </li>)}</ul> : <Nothing text="There are no notifications yet." />}
      <Pager {...data} onChange={setPage} />
    </>} />
  </>
}

