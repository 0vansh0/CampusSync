import { useEffect, useRef, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Check, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { authorized } from '@/services/api'
import { Nothing, time, useM3, useSave, type Registration } from './common'

function accommodationErrorKey(message: string): 'accommodation.categoryMissing' | 'accommodation.incompatibleHostel' | 'accommodation.unclassifiedHostel' | null {
  if (/accommodation category is missing or unverified/i.test(message)) return 'accommodation.categoryMissing'
  if (/not eligible for your verified accommodation category|incompatible accommodation category/i.test(message)) return 'accommodation.incompatibleHostel'
  if (/no verified accommodation category/i.test(message)) return 'accommodation.unclassifiedHostel'
  return null
}

type StudentBookingRecord = { id: string; bedId: string; reference: string | null; status: string; startsAt: string; endsAt: string; holdExpiresAt: string | null; createdAt: string; phase?: { id: string; name: string } | null; admission?: { checkedInAt: string | null; checkout: { departureAt: string } | null } | null;
  event: { id: string; name: string; timezone: string; instructions: string };
  bed: { label: string; room: { number: string; floor: { label: string; hostel: { id: string; name: string }; block: { name: string } | null } } } }
type PhaseBed = { bedId: string; bedLabel: string; roomId: string; roomNumber: string; roomCapacity: number; floorId: string; floorLabel: string; floorLevel: number; blockName: string | null; hostelId: string; hostelName: string; status: 'AVAILABLE' | 'HELD' | 'BOOKED' | 'MAINTENANCE' | 'PROTECTED' | 'UNAVAILABLE'; restriction?: string | null }
type PhaseHostel = { id: string; name: string; code: string; description: string; location: string; coverImage: string | null; facilities: string[]; releasedBeds: number; availableBeds: number; availableRooms: number }
function hostelPhoto(hostel: Pick<PhaseHostel, 'name' | 'code'>) {
  const identity = `${hostel.code} ${hostel.name}`.toLocaleLowerCase()
  return identity.includes('kalam') ? '/images/landing/hostel-exterior.webp' : '/images/landing/hostel-card.webp'
}
type PhaseAvailability = {
  phase: { id: string; eventId: string; name: string; number: number; startsAt: string; endsAt: string; bookingOpen: string | null; bookingClose: string | null; instructions: string; timezone: string }
  attendanceConfirmed: boolean; accommodationRequested: boolean; bookingOpenNow: boolean
  waitlistEnabled: boolean; waitlistEntry: { status: string; phaseId: string } | null
  hostels: PhaseHostel[]; floors: Array<{ id: string; label: string; level: number; blockName: string | null; releasedBeds: number }>
  selectedHostelId: string | null; selectedFloorId: string | null; page: number; limit: number; total: number; items: PhaseBed[]
}
type PhaseHold = { status: string; bookingId: string; bedId: string; holdExpiresAt: string }
type HeldBedSummary = Pick<PhaseBed, 'bedId' | 'bedLabel' | 'roomNumber' | 'floorLabel' | 'blockName' | 'hostelId' | 'hostelName'>
type PhaseBookingConfirmation = { status: string; bookingId: string; reference: string | null }

export function StudentPhaseBookingWindow({ phaseId, fullScreen = false, eventName, routeHostelId, routeRoomId }: { phaseId: string; fullScreen?: boolean; eventName?: string; routeHostelId?: string; routeRoomId?: string }) {
  const { t } = useTranslation()
  const bookingPageStartedAt = useRef(Date.now())
  const [searchParams] = useSearchParams()
  const invitedRoomId = searchParams.get('roomId') ?? ''
  const [hostelId, setHostelId] = useState(routeHostelId ?? '')
  const [hostelSearch, setHostelSearch] = useState('')
  const [facilityFilter, setFacilityFilter] = useState('')
  const [availabilityFilter, setAvailabilityFilter] = useState('all')
  const [capacityFilter, setCapacityFilter] = useState('all')
  const [blockName, setBlockName] = useState('')
  const [floorId, setFloorId] = useState('')
  const [selected, setSelected] = useState<PhaseBed[]>([])
  const [acknowledged, setAcknowledged] = useState(false)
  const [page, setPage] = useState(1)
  const [actionError, setActionError] = useState('')
  const [confirmed, setConfirmed] = useState<PhaseBookingConfirmation | null>(null)
  const [activeHold, setActiveHold] = useState<(PhaseHold & { bed: HeldBedSummary }) | null>(null)
  const [clockNow, setClockNow] = useState(() => Date.now())
  const registration = useSave<Registration>()
  const waitlist = useSave<{ status: string }>()
  const hold = useSave<PhaseHold>()
  const confirm = useSave<PhaseBookingConfirmation>()
  const releaseHold = useSave()
  const ownBookings = useM3<{ items: StudentBookingRecord[] }>('/student/bookings')
  const search = new URLSearchParams()
  if (hostelId) search.set('hostelId', hostelId)
  if (floorId) search.set('floorId', floorId)
  if (routeRoomId || invitedRoomId) search.set('roomId', routeRoomId ?? invitedRoomId)
  search.set('page', String(page)); search.set('limit', '100')
  const availability = useM3<PhaseAvailability>('/student/phases/' + phaseId + '/availability?' + search.toString())
  const data = availability.data
  useEffect(() => {
    if (routeHostelId && routeHostelId !== hostelId) { setHostelId(routeHostelId); setBlockName(''); setFloorId(''); setSelected([]); setPage(1) }
  }, [hostelId, routeHostelId])
  useEffect(() => {
    if (activeHold || !data || !ownBookings.data) return
    const holdRecord = ownBookings.data.items.find(item => item.status === 'HOLD'
      && !!item.holdExpiresAt && Date.parse(item.holdExpiresAt) > Date.now()
      && (item.phase?.id === phaseId || (Date.parse(item.startsAt) === Date.parse(data.phase.startsAt)
        && Date.parse(item.endsAt) === Date.parse(data.phase.endsAt))))
    if (!holdRecord) return
    setActiveHold({
      status: holdRecord.status, bookingId: holdRecord.id, bedId: holdRecord.bedId,
      holdExpiresAt: holdRecord.holdExpiresAt!,
      bed: {
        bedId: holdRecord.bedId, bedLabel: holdRecord.bed.label,
        roomNumber: holdRecord.bed.room.number, floorLabel: holdRecord.bed.room.floor.label,
        blockName: holdRecord.bed.room.floor.block?.name ?? null, hostelName: holdRecord.bed.room.floor.hostel.name,
        hostelId: holdRecord.bed.room.floor.hostel.id,
      },
    })
    setClockNow(Date.now())
  }, [activeHold, data, ownBookings.data, phaseId])
  useEffect(() => {
    if (!activeHold) return
    const timer = window.setInterval(() => setClockNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [activeHold])
  useEffect(() => {
    if (!activeHold || Date.parse(activeHold.holdExpiresAt) > clockNow) return
    setActiveHold(null)
    setSelected([])
    setAcknowledged(false)
    setActionError('Your bed hold expired. Availability has been refreshed; choose a bed to try again.')
    void availability.refetch()
  }, [activeHold, clockNow, availability.refetch])
  const blockOptions = [...new Set((data?.floors ?? []).map(floor => floor.blockName ?? 'No block'))]
  const visibleFloors = (data?.floors ?? []).filter(floor => !blockName || (floor.blockName ?? 'No block') === blockName)
  const facilityOptions = [...new Set((data?.hostels ?? []).flatMap(hostel => hostel.facilities))].sort((a, b) => a.localeCompare(b))
  const visibleHostels = (data?.hostels ?? []).filter(hostel => {
    const query = hostelSearch.trim().toLocaleLowerCase()
    const matchesSearch = !query || [hostel.name, hostel.code, hostel.location, hostel.description].some(value => value.toLocaleLowerCase().includes(query))
    const matchesFacility = !facilityFilter || hostel.facilities.includes(facilityFilter)
    const matchesAvailability = availabilityFilter !== 'available' || hostel.availableBeds > 0
    return matchesSearch && matchesFacility && matchesAvailability
  })
  useEffect(() => {
    if (!hostelId && data?.hostels.length) {
      if (invitedRoomId && data.items.length) setHostelId(data.items[0].hostelId)
      else if (!fullScreen) setHostelId(data.hostels[0].id)
    }
  }, [hostelId, invitedRoomId, fullScreen, data?.hostels, data?.items])
  useEffect(() => { if (hostelId && data?.floors.length && !visibleFloors.some(floor => floor.id === floorId)) setFloorId(visibleFloors[0]?.id ?? '') }, [hostelId, floorId, blockName, data?.floors])
  useEffect(() => { setSelected([]); setPage(1) }, [hostelId, floorId])

  if (availability.isPending && !data) return <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-6 text-sm text-slate-500">Loading released beds for your phase…</div>
  if (availability.isError && !data) { const key = accommodationErrorKey(availability.error.message); return <div role="alert" className="mt-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">{key ? t(key) : availability.error.message}<button type="button" onClick={() => void availability.refetch()} className="ml-2 font-semibold underline">Retry</button></div> }
  if (!data) return null
  const zone = data.phase.timezone || 'Asia/Kolkata'
  const byRoom = new Map<string, PhaseBed[]>()
  for (const bed of data.items) byRoom.set(bed.roomId, [...(byRoom.get(bed.roomId) ?? []), bed])
  const rooms = [...byRoom.values()]
  const routeHostel = data.hostels.find(hostel => hostel.id === routeHostelId)
  const noEligibleAvailability = data.hostels.length === 0 || data.hostels.every(hostel => hostel.availableBeds === 0)
  const capacityOptions = [...new Set(rooms.map(room => room[0].roomCapacity))].sort((a, b) => a - b)
  const visibleRooms = rooms.filter(beds => (capacityFilter === 'all' || String(beds[0].roomCapacity) === capacityFilter)
    && (availabilityFilter !== 'available' || beds.some(bed => bed.status === 'AVAILABLE')))
  const nights = Math.max(1, Math.round((Date.parse(data.phase.endsAt) - Date.parse(data.phase.startsAt)) / 86_400_000))
  const fmtDate = (value: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', timeZone: zone }).format(new Date(value))
  const fmtDateTime = (value: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', hourCycle: 'h12', timeZone: zone }).format(new Date(value))
  const fmtBookingOpen = (value: string) => new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h12', timeZone: zone }).format(new Date(value)).replace(/\b(am|pm)\b/i, part => part.toUpperCase())
  const bookingOpensInFuture = !!data.phase.bookingOpen && Date.parse(data.phase.bookingOpen) > Date.now()
  const checkoutLabel = hold.isPending ? 'Holding bed…'
    : bookingOpensInFuture ? `Opens ${fmtBookingOpen(data.phase.bookingOpen!)}`
    : !data.bookingOpenNow ? 'Booking window closed'
    : 'Hold bed for review →'
  const selectBed = (bed: PhaseBed) => {
    if (bed.status !== 'AVAILABLE') return
    setConfirmed(null); setActionError('')
    setSelected(selected[0]?.bedId === bed.bedId ? [] : [bed])
  }
  const requestAccommodation = () => registration.mutate({ path: '/student/phases/' + phaseId + '/attendance', method: 'PUT', data: { attendance: 'ATTENDING', accommodation: true, arrival: null, departure: null, request: null } })
  const commit = async () => {
    if (!selected.length || !acknowledged || activeHold) return
    setActionError(''); setConfirmed(null)
    try {
      const result = await hold.mutateAsync({ path: '/student/phases/' + phaseId + '/bookings/hold', method: 'POST', data: { bedId: selected[0].bedId, idempotencyKey: crypto.randomUUID() } })
      setActiveHold({ ...result, bed: selected[0] }); setSelected([]); setClockNow(Date.now())
    } catch (error) { setActionError(error instanceof Error ? error.message : 'A temporary hold could not be created. Refresh availability and try again.') }
  }
  const confirmReservation = async () => {
    if (!activeHold || Date.parse(activeHold.holdExpiresAt) <= Date.now()) return
    setActionError('')
    try {
      const saved = await confirm.mutateAsync({ path: '/student/phases/' + phaseId + '/bookings/confirm', method: 'POST', data: { bookingId: activeHold.bookingId, acknowledged: true } })
      void authorized('/pilot/telemetry', { method: 'POST', body: JSON.stringify({ kind: 'booking_confirmation_ms', durationMs: Date.now() - bookingPageStartedAt.current, hostelId: activeHold.bed.hostelId }) }).catch(() => undefined)
      setConfirmed(saved); setActiveHold(null); setAcknowledged(false)
      void availability.refetch()
    } catch (error) {
      setActionError(error instanceof Error ? error.message : 'The reservation could not be confirmed. Review My bookings for the current hold status.')
      void availability.refetch()
    }
  }
  const releaseTemporaryHold = async () => {
    if (!activeHold) return
    setActionError('')
    try {
      await releaseHold.mutateAsync({ path: '/student/events/' + data.phase.eventId + '/bookings/' + activeHold.bookingId, method: 'DELETE' })
      setActiveHold(null); setAcknowledged(false)
      void availability.refetch()
    } catch (error) { setActionError(error instanceof Error ? error.message : 'The hold could not be released. It will expire automatically.') }
  }
  const selectedSummary = selected.map(bed => `${bed.hostelName} · ${bed.blockName ? bed.blockName + ' · ' : ''}Room ${bed.roomNumber} · Bed ${bed.bedLabel}`).join(' + ')
  const corridorTitle = rooms.length ? `${rooms[0][0].blockName ?? data.hostels.find(hostel => hostel.id === hostelId)?.name ?? 'Hostel'} · ${rooms[0][0].floorLabel} · Rooms ${rooms[0][0].roomNumber}–${rooms.at(-1)?.[0].roomNumber}` : `${data.phase.name} rooms`

  return <section className={`${fullScreen ? 'space-y-8' : 'mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5'}`} aria-label="Phase accommodation search and booking">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h3 className="text-base font-semibold">{data.phase.name} · {fmtDate(data.phase.startsAt)} – {fmtDateTime(data.phase.endsAt)}</h3><p className="mt-1 text-sm text-slate-600">Only beds released to your verified Phase {data.phase.number} and accommodation category are shown.</p></div>
      {!fullScreen && <Link to="/student/accommodation" className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-blue-700 hover:underline">Open accommodation explorer <ExternalLink size={15} aria-hidden="true" /></Link>}
    </div>

    {fullScreen && routeHostelId && routeHostel && <section className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6">
      <nav aria-label="Accommodation breadcrumb" className="mb-4 text-xs text-slate-500"><Link to="/student/accommodation" className="underline underline-offset-2">Book accommodation</Link> / {routeRoomId ? <><Link to={`/student/accommodation/${routeHostel.id}`} className="underline underline-offset-2">{routeHostel.name}</Link> / Room {rooms.find(room => room[0].roomId === routeRoomId)?.[0]?.roomNumber ?? ''}</> : routeHostel.name}</nav>
      <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-center">
        <div className="aspect-[16/10] overflow-hidden rounded-2xl bg-slate-100"><img src={routeHostel.coverImage || hostelPhoto(routeHostel)} alt={`Hostel at IIT Patna · ${routeHostel.name}`} className="h-full w-full object-cover" /></div>
        <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-500">{routeHostel.code} · {routeHostel.location || 'Campus location not configured'}</p><h2 className="mt-1 font-serif text-3xl font-bold tracking-tight text-slate-950">{routeHostel.name}</h2><p className="mt-2 text-xs text-slate-600">{t('accommodation.categoryPolicy')}</p>{routeHostel.description && <p className="mt-3 text-sm leading-6 text-slate-600">{routeHostel.description}</p>}{routeHostel.facilities.length > 0 && <p className="mt-3 text-sm text-slate-700"><span className="font-medium">Configured facilities:</span> {routeHostel.facilities.join(' · ')}</p>}<div className="mt-4 flex flex-wrap gap-3 text-sm"><span><strong>{routeHostel.availableRooms}</strong> rooms with available beds</span><span><strong>{routeHostel.availableBeds}</strong> available beds</span></div><p className="mt-2 text-xs text-slate-500">{t('accommodation.schematicNotice')}</p></div>
      </div>
      {routeRoomId && <p className="mt-4 rounded-xl bg-slate-50 p-3 text-sm font-medium text-slate-800">Individual bed availability · Room {rooms.find(room => room[0].roomId === routeRoomId)?.[0]?.roomNumber ?? 'selected room'}</p>}
    </section>}

    {fullScreen && !routeHostelId && <>
      <div className="grid grid-cols-1 divide-y divide-slate-300 divide-dashed rounded-2xl border border-slate-200/90 bg-white md:grid-cols-12 md:divide-x md:divide-y-0">
        <div className="p-5 md:col-span-5"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Your assigned stay</p><p className="mt-1.5 font-serif text-lg font-bold leading-snug text-slate-950 sm:text-[21px]">{`Phase ${data.phase.number} · ${eventName ?? data.phase.name}`}</p></div>
        <div className="p-5 md:col-span-4"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Stay dates</p><p className="mt-1.5 text-sm font-medium leading-relaxed text-slate-800">{fmtDateTime(data.phase.startsAt)} →<br />{fmtDateTime(data.phase.endsAt)}</p></div>
        <div className="p-5 md:col-span-3"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">Booking window</p><p className="mt-1.5 flex items-center gap-2 text-sm font-bold text-slate-950"><span aria-hidden="true" className={`h-2 w-2 rounded-full ${data.bookingOpenNow ? 'bg-emerald-600' : 'bg-slate-400'}`} />{data.bookingOpenNow ? 'Open now' : bookingOpensInFuture ? `Opens ${fmtBookingOpen(data.phase.bookingOpen!)}` : 'Closed'}</p><p className="mt-0.5 text-xs text-slate-500">{data.hostels.length} hostels released</p></div>
      </div>
      <div className="mt-7 grid grid-cols-1 gap-6 md:grid-cols-12">
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:col-span-6">Search hostels<input value={hostelSearch} onChange={event => setHostelSearch(event.target.value)} placeholder="Hostel name, code or location" className="mt-1 w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#052C65] focus:outline-none focus:ring-0" /></label>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:col-span-3">Availability<select value={availabilityFilter} onChange={event => setAvailabilityFilter(event.target.value)} className="mt-1 w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-sm font-medium text-slate-900 focus:border-[#052C65] focus:outline-none focus:ring-0"><option value="all">All released hostels</option><option value="available">Available beds only</option></select></label>
        <label className="block text-[11px] font-semibold uppercase tracking-wider text-slate-500 md:col-span-3">Configured facilities<select value={facilityFilter} onChange={event => setFacilityFilter(event.target.value)} className="mt-1 w-full border-0 border-b border-slate-300 bg-transparent px-0 py-2 text-sm font-medium text-slate-900 focus:border-[#052C65] focus:outline-none focus:ring-0"><option value="">All facilities</option>{facilityOptions.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
      </div>
      {visibleHostels.length ? <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
        {visibleHostels.map(hostel => <article key={hostel.id} className="min-w-0">
          <div className="relative aspect-[16/9] w-full overflow-hidden rounded-xl bg-slate-100"><img src={hostelPhoto(hostel)} alt={`Hostel at IIT Patna · ${hostel.name}`} loading="lazy" className="h-full w-full object-cover" /></div>
          <div className="mt-3 flex items-start justify-between gap-4"><div className="min-w-0"><p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">{hostel.code} · {hostel.location || 'Campus location not configured'}</p><h4 className="mt-1 font-serif text-2xl font-bold tracking-tight text-slate-950 sm:text-[26px]">{hostel.name}</h4></div><div className="shrink-0 text-right"><p className="font-serif text-3xl font-bold leading-none text-slate-950 sm:text-[34px]">{hostel.availableBeds}</p><p className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500">Beds available</p></div></div>
          {hostel.description && <p className="mt-2 line-clamp-2 text-sm text-slate-600">{hostel.description}</p>}
          {!!hostel.facilities.length && <p className="mt-2 text-xs text-slate-600">{hostel.facilities.join(' · ')}</p>}
          <div className="mt-4 flex items-center gap-6 border-t border-slate-200/90 pt-3.5 text-xs text-slate-600 sm:text-sm"><span>Available rooms <strong className="ml-1 font-bold text-slate-950">{hostel.availableRooms}</strong></span><span>Released beds <strong className="ml-1 font-bold text-slate-950">{hostel.releasedBeds}</strong></span></div>
          <Link to={'/student/accommodation/' + hostel.id} className="mt-4 flex min-h-12 w-full items-center justify-center gap-1.5 rounded-lg bg-[#052C65] px-5 py-3.5 text-xs font-semibold text-white transition-all hover:bg-[#073982] active:scale-[0.99] sm:text-sm">Explore rooms →</Link>
        </article>)}
      </div> : <p className="mt-8 text-sm text-slate-600">No released hostels match these filters.</p>}
      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500" aria-label="Booking progress">
        {['Hostel','Block','Floor','Room','Bed','Review','Confirm'].map((step, index) => <span key={step} className={`rounded-full px-3 py-1.5 ${index === (confirmed ? 6 : selected.length ? 5 : hostelId ? (floorId ? 3 : 2) : 0) ? 'bg-slate-900 font-semibold text-white' : index < (confirmed ? 7 : selected.length ? 5 : hostelId ? (floorId ? 3 : 2) : 0) ? 'bg-emerald-50 font-medium text-emerald-700' : 'bg-slate-100'}`}>{index + 1}. {step}</span>)}
      </div>
    </>}

    {!data.attendanceConfirmed && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p>Confirm attendance before choosing a bed.</p><Link to="/student/overview" className="inline-flex min-h-9 items-center rounded-full bg-white px-4 font-semibold text-slate-800 shadow-sm">Go to Overview</Link></div>}
    {data.attendanceConfirmed && !data.accommodationRequested && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50/70 p-3"><p className="text-sm text-slate-700">Attendance is confirmed. Request hostel accommodation to select a bed.</p><button type="button" disabled={registration.isPending} onClick={requestAccommodation} className="inline-flex min-h-10 items-center rounded-lg bg-blue-600 px-4 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60">{registration.isPending ? 'Saving…' : 'Request accommodation'}</button></div>}
    {registration.error && <p role="alert" className="mt-2 text-sm text-red-700">{registration.error.message}</p>}
    {waitlist.error && <p role="alert" className="mt-2 text-sm text-red-700">{waitlist.error.message}</p>}
    {ownBookings.isError && <div role="alert" className="mt-3"><DataError message="Your current reservation or hold could not be checked. We have disabled new bed selection to avoid conflicting bookings." retry={() => void ownBookings.refetch()} /></div>}
    {ownBookings.isPending && <p role="status" className="mt-2 text-xs text-slate-500">Checking your current reservation and active holds…</p>}

    {(!fullScreen || hostelId) && <div className="mt-5 flex flex-col gap-4 border-y border-slate-200 py-4 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1 space-y-4">
        {!fullScreen && <div className="flex flex-wrap items-center gap-2" aria-label="Eligible hostels">
          {data.hostels.map(hostel => <button key={hostel.id} type="button" aria-pressed={hostelId === hostel.id} onClick={() => { setHostelId(hostel.id); setBlockName(''); setFloorId(''); setSelected([]); setPage(1) }} className={`min-h-10 rounded-full border px-4 text-sm font-medium transition-colors ${hostelId === hostel.id ? 'border-blue-600 bg-blue-600 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-blue-300'}`}>{hostel.name} <span className={hostelId === hostel.id ? 'ml-1 text-blue-100' : 'ml-1 text-slate-500'}>({hostel.availableBeds} available)</span></button>)}
        </div>}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {blockOptions.length > 1 && <label className="space-y-1 text-xs font-semibold text-slate-600">Block<select value={blockName} onChange={event => { setBlockName(event.target.value); setFloorId(''); setPage(1); setSelected([]) }} className="block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"><option value="">All blocks</option>{blockOptions.map(block => <option key={block} value={block}>{block}</option>)}</select></label>}
          <label className="space-y-1 text-xs font-semibold text-slate-600">Floor<select value={floorId} onChange={event => { setFloorId(event.target.value); setPage(1); setSelected([]) }} className="block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"><option value="">Select floor</option>{visibleFloors.map(floor => <option key={floor.id} value={floor.id}>{floor.label} · {floor.releasedBeds} released</option>)}</select></label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">Room capacity<select value={capacityFilter} onChange={event => setCapacityFilter(event.target.value)} className="block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"><option value="all">All capacities</option>{capacityOptions.map(capacity => <option key={capacity} value={capacity}>{capacity} beds</option>)}</select></label>
          <label className="space-y-1 text-xs font-semibold text-slate-600">Bed availability<select value={availabilityFilter} onChange={event => setAvailabilityFilter(event.target.value)} className="block min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm font-medium text-slate-800"><option value="all">Show all rooms</option><option value="available">Available beds only</option></select></label>
        </div>
        <p className="text-sm text-slate-600">Select one bed for your own reservation. Room invitations never reserve a bed.</p>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-2 text-xs text-slate-600 xl:max-w-56 xl:justify-end">
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded border-2 border-emerald-500 bg-white" />Available</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded border border-blue-600 bg-blue-600" />Selected</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded border border-amber-500 bg-amber-50" />Temporary hold</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded border border-slate-400 bg-slate-200" />Confirmed / unavailable</span>
        <span className="inline-flex items-center gap-1.5"><i className="size-3 rounded border border-rose-500 bg-rose-50" />Maintenance / protected</span>
      </div>
    </div>}

    {hostelId && <div className="mt-4 flex flex-wrap items-center justify-between gap-2"><div><p className="text-sm font-semibold">{corridorTitle}</p><p className="mt-0.5 text-xs text-slate-500">Room and bed availability · {data.total} released beds in this selection</p></div><p className="text-xs text-slate-500">Choose only beds listed for your assigned phase.</p></div>}
    {availability.isFetching && <p role="status" className="mt-2 text-xs text-slate-500">Updating bed availability…</p>}
    {hostelId && (visibleRooms.length ? <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {visibleRooms.map(beds => { const first = beds[0]; const availableCount = beds.filter(bed => bed.status === 'AVAILABLE').length; const roomState = availableCount > 0 && availableCount < first.roomCapacity ? t('accommodation.roomPartial') : availableCount >= first.roomCapacity ? t('accommodation.roomAvailable') : beds.length < first.roomCapacity ? t('accommodation.roomRestricted') : t('accommodation.roomFull'); return <article key={first.roomId} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between gap-2"><Link to={routeHostelId ? `/student/accommodation/${routeHostelId}/rooms/${first.roomId}` : `/student/accommodation/${first.hostelId}/rooms/${first.roomId}`} className="font-semibold text-slate-900 underline decoration-slate-300 underline-offset-4 hover:text-blue-800">Room {first.roomNumber}</Link><span className="text-right text-xs text-slate-600"><span className="block font-medium">{roomState}</span>{availableCount}/{first.roomCapacity} available</span></div><div className="mt-3 flex flex-wrap gap-2">{beds.map(bed => {
        const active = selected.some(item => item.bedId === bed.bedId)
        const disabled = bed.status !== 'AVAILABLE' || !data.attendanceConfirmed || !data.accommodationRequested || !!activeHold || ownBookings.isPending || ownBookings.isError
        const stateLabel = bed.status === 'HELD' ? activeHold?.bedId === bed.bedId ? t('accommodation.stateOwnHold') : t('accommodation.stateHeld') : bed.status === 'BOOKED' ? t('accommodation.stateBooked') : bed.status === 'MAINTENANCE' ? t('accommodation.stateMaintenance') : bed.status === 'PROTECTED' ? t('accommodation.stateProtected') : bed.status === 'UNAVAILABLE' ? t('accommodation.stateUnavailable') : t('accommodation.stateAvailable')
        return <button key={bed.bedId} type="button" aria-label={`Bed ${bed.bedLabel}: ${active ? 'Selected' : stateLabel}`} aria-pressed={active} disabled={disabled} title={bed.restriction ?? (bed.status === 'BOOKED' ? `Confirmed reservation in Phase ${data.phase.number}` : stateLabel)} onClick={() => selectBed(bed)} className={`min-h-11 min-w-20 rounded-lg border px-3 text-sm font-semibold transition-colors disabled:cursor-not-allowed ${active ? 'border-blue-600 bg-blue-600 text-white' : bed.status === 'AVAILABLE' ? 'border-emerald-500 bg-white text-emerald-800 hover:bg-emerald-50' : bed.status === 'HELD' ? 'border-amber-300 bg-amber-50 text-amber-900' : bed.status === 'MAINTENANCE' || bed.status === 'PROTECTED' ? 'border-rose-200 bg-rose-50 text-rose-800' : 'border-slate-200 bg-slate-100 text-slate-600'}`}>{active ? <span className="inline-flex items-center gap-1"><Check size={14} />{bed.bedLabel} · Selected</span> : <>{bed.bedLabel}<span className="block text-[10px] font-medium">{stateLabel}</span></>}</button>
      })}</div></article>})}
    </div> : <div className="mt-3 rounded-2xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-600">{data.floors.length ? 'No beds match the selected room filters.' : 'No beds are released for this hostel and floor combination.'}</div>)}
    {data.waitlistEnabled && data.bookingOpenNow && data.attendanceConfirmed && data.accommodationRequested && (data.waitlistEntry?.status === 'WAITING' || data.waitlistEntry?.status === 'OFFER_PENDING' || noEligibleAvailability) && <section className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4"><div><h4 className="font-semibold text-amber-950">{noEligibleAvailability ? t('accommodation.waitlistEmpty') : t('accommodation.waitlistTitle')}</h4><p className="mt-1 text-sm text-amber-900">{t('accommodation.waitlistDetail')}</p>{data.waitlistEntry?.status === 'OFFER_PENDING' && <p className="mt-2 text-sm font-semibold">{t('accommodation.waitlistOffer')}</p>}{data.waitlistEntry?.status === 'WAITING' && <p className="mt-2 text-sm font-semibold">{t('accommodation.waitlistJoined')}</p>}</div>{data.waitlistEntry?.status === 'WAITING' ? <button type="button" disabled={waitlist.isPending} onClick={() => waitlist.mutate({ path: `/student/phases/${phaseId}/waitlist`, method: 'DELETE' })} className="min-h-11 rounded-full border border-amber-300 bg-white px-4 text-sm font-semibold text-amber-950 disabled:opacity-50">{waitlist.isPending ? t('accommodation.waitlistUpdating') : t('accommodation.leaveWaitlist')}</button> : data.waitlistEntry?.status === 'OFFER_PENDING' ? <Link to="/student/notifications" className="inline-flex min-h-11 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white">{t('accommodation.reviewOffer')}</Link> : <button type="button" disabled={waitlist.isPending || data.waitlistEntry?.status === 'INELIGIBLE'} onClick={() => waitlist.mutate({ path: `/student/phases/${phaseId}/waitlist`, method: 'POST', data: {} })} className="min-h-11 rounded-full bg-slate-900 px-4 text-sm font-semibold text-white disabled:opacity-50">{waitlist.isPending ? t('accommodation.waitlistJoining') : data.waitlistEntry?.status === 'INELIGIBLE' ? t('accommodation.contactAccommodationSupport') : t('accommodation.joinWaitlist')}</button>}</section>}
    {data.total > data.limit && <div className="mt-10 flex items-center justify-end gap-2 border-t border-slate-200/80 pt-5 text-sm"><button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 disabled:opacity-40">Previous</button><span className="text-slate-500">Page {page} of {Math.ceil(data.total / data.limit)}</span><button type="button" disabled={page >= Math.ceil(data.total / data.limit)} onClick={() => setPage(page + 1)} className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 disabled:opacity-40">Next</button></div>}

    {!data.bookingOpenNow && <p className="mt-4 rounded-2xl border border-amber-200 bg-amber-50/80 px-4 py-3 text-sm text-amber-950">You can preview released beds now. Booking opens {data.phase.bookingOpen ? fmtDateTime(data.phase.bookingOpen) + ' IST' : 'when announced'} and closes {data.phase.bookingClose ? fmtDateTime(data.phase.bookingClose) + ' IST' : 'at the configured deadline'}.</p>}
    {activeHold && <section aria-labelledby="booking-review-title" className="mt-4 rounded-2xl border border-indigo-200 bg-indigo-50/70 p-4 sm:p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h4 id="booking-review-title" className="font-semibold text-slate-900">Review your reservation</h4><p className="mt-1 text-sm text-slate-700">{activeHold.bed.hostelName}{activeHold.bed.blockName ? ` · ${activeHold.bed.blockName}` : ''} · {activeHold.bed.floorLabel} · Room {activeHold.bed.roomNumber} · Bed {activeHold.bed.bedLabel}</p><p className="mt-1 text-xs text-slate-600">{data.phase.name} · {fmtDateTime(data.phase.startsAt)} – {fmtDateTime(data.phase.endsAt)}</p></div><span role="timer" aria-live="off" className="rounded-full bg-white px-3 py-1.5 text-xs font-semibold tabular-nums text-indigo-800">Hold expires in {Math.floor(Math.max(0, Date.parse(activeHold.holdExpiresAt) - clockNow) / 60_000)}:{String(Math.floor(Math.max(0, Date.parse(activeHold.holdExpiresAt) - clockNow) / 1000) % 60).padStart(2, '0')}</span></div><p className="mt-3 text-xs text-slate-600">This temporary hold is tied to your account and expires at {fmtDateTime(activeHold.holdExpiresAt)}. The server checks the deadline when you confirm.</p><div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={confirm.isPending || releaseHold.isPending || Date.parse(activeHold.holdExpiresAt) <= clockNow} onClick={() => void confirmReservation()} className="inline-flex min-h-11 items-center justify-center rounded-full bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:opacity-50">{confirm.isPending ? 'Confirming…' : 'Confirm reservation'}</button><button type="button" disabled={confirm.isPending || releaseHold.isPending} onClick={() => void releaseTemporaryHold()} className="inline-flex min-h-11 items-center justify-center rounded-full border border-slate-200 bg-white px-5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{releaseHold.isPending ? 'Releasing…' : 'Release hold'}</button></div></section>}
    {confirmed && <div role="status" className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4"><p className="font-semibold text-emerald-900">Your bed is confirmed · {confirmed.reference ?? 'Booking reference issued'}</p><div className="mt-2 flex flex-wrap gap-3 text-sm"><Link to="/student/bookings" className="font-medium text-emerald-900 underline underline-offset-2">View My bookings</Link><Link to="/student/stay/pass" className="font-medium text-emerald-900 underline underline-offset-2">View digital pass</Link><Link to="/student/roommates" className="font-medium text-emerald-900 underline underline-offset-2">Invite a roommate</Link></div></div>}
    {actionError && <p role="alert" className="mt-3 text-sm text-red-700">{accommodationErrorKey(actionError) ? t(accommodationErrorKey(actionError)!) : actionError} <Link to="/student/bookings" className="font-semibold underline">Review My bookings</Link></p>}
    {selected.length > 0 && !activeHold && <div className="sticky bottom-[calc(env(safe-area-inset-bottom)+0.75rem)] z-10 mt-4 flex flex-col gap-3 rounded-xl border border-blue-200 bg-white p-3 shadow-md sm:bottom-2 sm:flex-row sm:items-center sm:justify-between sm:p-4">
      <div className="min-w-0"><p className="truncate text-sm font-semibold">{selectedSummary}</p><p className="mt-0.5 text-xs text-slate-500">Phase {data.phase.number} · {nights} nights</p><label className="mt-2 flex items-start gap-2 text-xs text-slate-600"><input type="checkbox" checked={acknowledged} onChange={event => setAcknowledged(event.target.checked)} className="mt-0.5 accent-blue-600" />I have read and agree to the published campus accommodation instructions.</label></div>
      <button type="button" disabled={!data.bookingOpenNow || !data.attendanceConfirmed || !data.accommodationRequested || !acknowledged || hold.isPending || !!activeHold || ownBookings.isPending || ownBookings.isError} onClick={() => void commit()} className="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-slate-900 px-5 text-sm font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-500">{checkoutLabel}</button>
    </div>}
  </section>
}

export function StudentPhaseInventoryPage() {
  const { phaseId } = useParams()
  const phaseQuery = useM3<{ phase: { id: string; name: string; accommodationStart: string; accommodationEnd: string; event: { timezone: string } } }>(phaseId ? '/student/phases/' + phaseId : undefined)
  const bookings = useM3<{ items: StudentBookingRecord[] }>('/student/bookings')
  if (!phaseId) return <Nothing text="Phase inventory not found." />
  if (phaseQuery.isLoading || bookings.isLoading) return <div className="py-8 text-sm text-slate-500">Loading your accommodation…</div>
  if (phaseQuery.isError) return <DataError message={phaseQuery.error.message} retry={() => void phaseQuery.refetch()} />
  if (bookings.isError) return <DataError message={bookings.error.message} retry={() => void bookings.refetch()} />
  const phase = phaseQuery.data?.phase
  if (!phase) return <Nothing text="This phase is no longer available." />
  const currentClaim = bookings.data?.items.find(item => ['HOLD', 'CONFIRMED', 'WAITLISTED'].includes(item.status)
    && Date.parse(item.startsAt) < Date.parse(phase.accommodationEnd) && Date.parse(item.endsAt) > Date.parse(phase.accommodationStart))
  if (currentClaim?.status === 'HOLD') return <StudentPhaseBookingWindow phaseId={phaseId} fullScreen />
  if (currentClaim) return <div className="space-y-5"><Link to="/student/overview" className="text-sm font-medium text-blue-700 hover:underline">← Back to Overview</Link><section className="rounded-3xl bg-white p-6 shadow-sm"><p className="text-sm text-slate-500">{phase.name} · {phase.event.timezone}</p><h1 className="mt-2 text-2xl font-semibold">{currentClaim.status === 'CONFIRMED' ? 'Your bed is confirmed' : 'You are on the waitlist'}</h1><p className="mt-3 text-sm text-slate-700">{currentClaim.bed.room.floor.hostel.name}{currentClaim.bed.room.floor.block ? ' · ' + currentClaim.bed.room.floor.block.name : ''} · Room {currentClaim.bed.room.number} · Bed {currentClaim.bed.label}</p>{currentClaim.reference && <p className="mt-1 text-sm text-slate-500">Booking reference · {currentClaim.reference}</p>}<div className="mt-5 flex flex-wrap gap-3"><Link to={currentClaim.status === 'CONFIRMED' ? '/student/accommodation' : '/student/bookings'} className="inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-medium text-white">{currentClaim.status === 'WAITLISTED' ? 'View waitlist status' : 'View My Booking'}</Link>{currentClaim.status === 'CONFIRMED' && <Link to="/student/roommates" className="inline-flex min-h-10 items-center rounded-full border border-slate-200 px-4 text-sm font-medium">Invite Friends</Link>}</div></section></div>
  return <div className="space-y-5"><Link to="/student/overview" className="text-sm font-medium text-slate-600 hover:text-slate-900">← Overview</Link><div><h1 className="text-2xl font-semibold tracking-tight">Book accommodation</h1><p className="mt-1 text-sm text-slate-600">Explore hostels with beds released for your assigned phase.</p></div><StudentPhaseBookingWindow phaseId={phaseId} fullScreen /></div>
}

type EligibleStudentPhase = {
  eligibility: { state: string; reason: string }
  registration: { attendance: string; accommodation: boolean } | null
  phase: { id: string; name: string; number: number; accommodationStart: string; accommodationEnd: string; event: { name: string; timezone: string } }
}

export function StudentAccommodationPage() {
  const { hostelId: routeHostelId, roomId: routeRoomId } = useParams()
  const { t } = useTranslation()
  const phases = useM3<{ items: EligibleStudentPhase[] }>('/student/phases')
  const bookings = useM3<{ items: StudentBookingRecord[] }>('/student/bookings')
  if (phases.isLoading || bookings.isLoading) return <div className="py-8 text-sm text-slate-500">{t('accommodation.loading')}</div>
  if (phases.isError) return <DataError message={phases.error.message} retry={() => void phases.refetch()} />
  if (bookings.isError) return <DataError message={bookings.error.message} retry={() => void bookings.refetch()} />

  const validBookings = bookings.data?.items.filter(item => ['HOLD','CONFIRMED','WAITLISTED'].includes(item.status)) ?? []
  const currentBooking = validBookings.find(item => item.status === 'CONFIRMED') ?? validBookings.find(item => item.status === 'HOLD') ?? validBookings.find(item => item.status === 'WAITLISTED')
  const phaseRecord = currentBooking
    ? phases.data?.items.find(item => Date.parse(item.phase.accommodationStart) === Date.parse(currentBooking.startsAt) && Date.parse(item.phase.accommodationEnd) === Date.parse(currentBooking.endsAt))
    : phases.data?.items.find(item => Date.parse(item.phase.accommodationEnd) >= Date.now()) ?? phases.data?.items[0]
  const phase = phaseRecord?.phase
  const timezone = phase?.event.timezone ?? currentBooking?.event.timezone ?? 'Asia/Kolkata'
  const stayRange = phase ? `${time(phase.accommodationStart, timezone)} – ${time(phase.accommodationEnd, timezone)}` : ''

  return <div className="mx-auto w-full max-w-6xl space-y-8">
    <header className="mt-3 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><h1 className="font-serif text-4xl font-bold leading-none tracking-tight text-slate-950 sm:text-[44px]">{t('accommodation.title')}</h1><p className="max-w-[270px] text-xs leading-relaxed text-slate-600 sm:text-right sm:text-sm">{t('accommodation.subtitle')}</p></header>
    {!phase && !currentBooking ? <section className="rounded-3xl bg-white p-6 shadow-sm"><h2 className="text-lg font-semibold">{t('accommodation.noPhase')}</h2><p className="mt-2 text-sm text-slate-600">{t('accommodation.noPhaseDetail')}</p><Link to="/student/support" className="mt-4 inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white">{t('accommodation.contactSupport')}</Link></section>
      : currentBooking?.status === 'HOLD' && phase?.id ? <StudentPhaseBookingWindow phaseId={phase.id} fullScreen eventName={currentBooking.event.name} routeHostelId={routeHostelId} routeRoomId={routeRoomId} />
      : currentBooking ? <section className="rounded-3xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-sm text-slate-500">{currentBooking.event.name} · {phase?.name ?? currentBooking.phase?.name ?? 'Assigned phase'}</p><h2 className="mt-1 text-xl font-semibold">{currentBooking.status === 'CONFIRMED' ? 'Your reservation is confirmed' : currentBooking.status === 'HOLD' ? 'Finish your reservation' : 'You are on the waitlist'}</h2></div><span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${currentBooking.status === 'CONFIRMED' ? 'bg-emerald-50 text-emerald-800' : currentBooking.status === 'HOLD' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'}`}>{currentBooking.status === 'CONFIRMED' ? 'Confirmed' : currentBooking.status}</span></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Hostel & room</p><p className="mt-1 font-semibold">{currentBooking.bed.room.floor.hostel.name} · {currentBooking.bed.room.floor.block?.name ? `Block ${currentBooking.bed.room.floor.block.name} · ` : ''}Room {currentBooking.bed.room.number}</p><p className="mt-1 text-sm text-slate-600">Bed {currentBooking.bed.label}</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Your stay</p><p className="mt-1 font-semibold">{time(currentBooking.startsAt, timezone)} – {time(currentBooking.endsAt, timezone)}</p><p className="mt-1 text-sm text-slate-600">Booking reference · {currentBooking.reference ?? 'Pending'}</p></div></div>
        <div className="mt-5 flex flex-wrap gap-3"><Link to={currentBooking.status === 'CONFIRMED' ? '/student/accommodation' : '/student/bookings'} className="inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white">{currentBooking.status === 'HOLD' ? 'Review reservation' : currentBooking.status === 'WAITLISTED' ? 'View waitlist status' : 'View My Booking'}</Link>{currentBooking.status === 'CONFIRMED' && <><Link to="/student/roommates" className="inline-flex min-h-10 items-center rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700">Invite Friends</Link><Link to="/student/bookings?view=passes" className="inline-flex min-h-10 items-center rounded-full border border-slate-200 px-4 text-sm font-semibold text-slate-700">Digital pass</Link></>}</div>
      </section> : phase && <>
        <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white px-5 py-4 shadow-sm"><div><p className="text-xs font-medium text-slate-500">Your assigned stay</p><p className="mt-1 font-semibold">{phase.event.name} · Phase {phase.number}</p></div><p className="text-sm text-slate-600">{stayRange}</p></section>
        <StudentPhaseBookingWindow phaseId={phase.id} fullScreen eventName={phase.event.name} routeHostelId={routeHostelId} routeRoomId={routeRoomId} />
      </>}
  </div>
}

function DataError({ message, retry }: { message: string; retry: () => void }) {
  return <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800" role="alert"><p>{message}</p><button type="button" onClick={retry} className="mt-2 font-semibold underline">Try again</button></div>
}

