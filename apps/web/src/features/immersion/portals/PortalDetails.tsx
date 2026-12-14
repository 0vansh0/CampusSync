import { useEffect, useState } from "react";

import { Link, useParams } from "react-router-dom";

import { BedDouble, Clock3 } from "lucide-react";

import { Button } from "@/components/ui/button";

import { Card, ErrorState } from "@/components/ui/surfaces";

import { Announcements, Data, Heading, Nothing, Phase, time, useSave, Announcement, Event, Registration } from "../common";

import { AttendanceFields, blankRegistration, StaffDetail } from "../admin";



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
