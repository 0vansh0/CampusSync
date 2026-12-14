import { useState } from "react";

import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { Bell, CalendarDays, BedDouble, CheckCircle2, ChevronDown } from "lucide-react";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

import { useQuery } from "@tanstack/react-query";

import type { Profile } from "@campussync/shared";

import { getData, useSession } from "@/services/api";

import { Data, Heading, LinkButton, Nothing, Pager, Phase, time, useM3, useSave, Event, Page, Registration } from "../common";

import { StudentPhaseBookingWindow } from "../student-accommodation";

import { RoommateDiscovery } from "../roommate-experience";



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
    checkInOpen: string | null; checkoutDeadline: string | null; registrationDeadline: string | null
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
