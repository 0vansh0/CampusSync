import { useEffect, useState, type FormEvent } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { AlertTriangle, ArrowUpRight, BedDouble, CalendarCheck, CalendarDays, Clock3, Layers, MessageSquareWarning, Search, ShieldCheck, UserCheck, UserX, Users } from 'lucide-react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, ErrorState, Input, Loading, Modal, Table } from '@/components/ui/surfaces'
import { textareaClass } from '@/features/hostels/inventory'
import { AcademicSelect, adminRoot, Announcements, CapacityTable, Data, Field, fromLocal, Heading, human, localInput, Nothing, number, PageTable, Pager, params, Phase, pools, selectClass, time, useM3, useSave, type Announcement, type Capacity, type Event, type Page, type Registration, type Student } from './common'
import { PolicyFields, type Policy } from './wizard'
import { AdminOverview as BentoAdminOverview } from './immersions-overview'

export function AdminOverview() { return <BentoAdminOverview /> }

type BookingStats = { eligible: number; accommodationRequests: number; confirmed: number; activeHolds: number; cancelled: number; waitlisted: number; remainingBookableBeds: number;
  reservedPools: Array<{ pool: string; beds: number }>; hostelDistribution: Array<{ hostel: string; reservations: number }> }
type AdminBooking = { id: string; reference: string | null; status: string; startsAt: string; endsAt: string; holdExpiresAt: string | null;
  event: { id: string; name: string }; student: { registrationNo: string; accommodationCategory: string; user: { name: string; email: string } };
  bed: { label: string; room: { number: string; floor: { label: string; hostel: { name: string }; block: { name: string } | null } } } }

export function AdminBookings() {
  const [searchParams] = useSearchParams()
  const [eventId,setEventId] = useState(searchParams.get('eventId') ?? '')
  const [status,setStatus] = useState('')
  const bookingId = searchParams.get('bookingId') ?? undefined
  useEffect(() => { setEventId(searchParams.get('eventId') ?? '') }, [searchParams])
  const save = useSave<{ status: string }>()
  return <>
    <Heading title="Booking management" detail="Review student holds and confirmed beds by immersion." back={adminRoot} />
    <Data<Page<Event>> path="/admin/events?limit=100" render={events => <Field label="Immersion"><select className={selectClass} value={eventId} onChange={e=>setEventId(e.target.value)}><option value="">Select an immersion</option>{events.items.map(event=><option key={event.id} value={event.id}>{event.name} · {human(event.status)}</option>)}</select></Field>} />
    {eventId && <>
      <Data<BookingStats> path={'/admin/bookings/stats?eventId='+encodeURIComponent(eventId)} render={data => <>
        <dl className="grid grid-cols-2 gap-4 rounded-xl border border-border bg-white p-5 sm:grid-cols-3 xl:grid-cols-6">{[
          ['Eligible students',data.eligible],['Accommodation requests',data.accommodationRequests],['Confirmed',data.confirmed],['Active holds',data.activeHolds],['Beds remaining',data.remainingBookableBeds],['Waitlisted',data.waitlisted],
        ].map(([label,value])=><div key={label as string}><dt className="text-xs text-slate-600">{label}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{number.format(value as number)}</dd></div>)}</dl>
        <div className="grid gap-3 lg:grid-cols-2"><Card className="p-5"><h2 className="font-semibold">Reserved inventory pools</h2><ul className="mt-2 space-y-1 text-sm">{data.reservedPools.map(item=><li key={item.pool} className="flex justify-between"><span>{human(item.pool)}</span><span className="tabular-nums">{number.format(item.beds)}</span></li>)}</ul></Card>
          <Card className="p-5"><h2 className="font-semibold">Confirmed reservations by hostel</h2>{data.hostelDistribution.length ? <ul className="mt-2 space-y-1 text-sm">{data.hostelDistribution.map(item=><li key={item.hostel} className="flex justify-between"><span>{item.hostel}</span><span className="tabular-nums">{number.format(item.reservations)}</span></li>)}</ul> : <Nothing text="No confirmed hostel assignments." />}</Card></div>
      </>} />
      {!!save.error && <ErrorState message={save.error.message} />}
      <Field label="Booking status"><select className={selectClass} value={status} onChange={e=>setStatus(e.target.value)}><option value="">All records</option>{['HOLD','CONFIRMED','CANCELLED','EXPIRED'].map(value=><option key={value} value={value}>{human(value)}</option>)}</select></Field>
      <PageTable<AdminBooking> path={'/admin/bookings'+params({eventId,status:status||undefined,bookingId})} keyFor={item=>item.id} columns={['Reference','Student','Hostel / room','Accommodation dates','Status','Actions']} empty="No booking records exist for this immersion yet." cells={item=>[
        item.reference ?? 'Temporary hold',<span><span className="font-medium">{item.student.user.name}</span><span className="block text-xs text-slate-600">{item.student.registrationNo} · {item.student.accommodationCategory}</span></span>,
        <span>{item.bed.room.floor.hostel.name}{item.bed.room.floor.block ? ' · '+item.bed.room.floor.block.name : ''}<span className="block text-xs text-slate-600">{item.bed.room.floor.label} · Room {item.bed.room.number} · Bed {item.bed.label}</span></span>,
        time(item.startsAt)+' – '+time(item.endsAt),<Phase value={item.status} />,
        ['HOLD','CONFIRMED'].includes(item.status) ? <Modal trigger={<Button variant="outline">Cancel</Button>} title="Cancel booking" description="This releases the student claim while preserving the booking history."><AdminBookingCancel id={item.id} /></Modal> : '—',
      ]} />
    </>}
  </>
}

function AdminBookingCancel({ id }: { id: string }) {
  const [reason,setReason] = useState('')
  const save = useSave<{ status: string }>()
  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate({ path: '/admin/bookings/' + id + '/cancel', method: 'POST', data: { reason } })
  }
  return <form className="space-y-3" onSubmit={submit}>
    <Field label="Cancellation reason"><Input required minLength={1} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} placeholder="Explain why the booking must be cancelled" /></Field>
    {save.error && <ErrorState message={save.error.message} />}
    {save.isSuccess && <p role="status" className="text-sm font-medium text-emerald-800">Booking cancelled.</p>}
    <Button type="submit" disabled={!reason.trim() || save.isPending}>Cancel booking</Button>
  </form>
}

const tabs = [['Overview',''],['Eligible students','/eligibility'],['Attendance','/attendance'],['Hostel allocation','/allocation'],['Capacity analysis','/capacity'],
  ['Phases','/phases'],['Booking policies','/policy'],['Schedule','/schedule'],['Announcements','/announcements'],['Activity history','/activity']]
const nextStatus: Record<string, string | undefined> = { PUBLISHED: 'BOOKING_OPEN', BOOKING_OPEN: 'BOOKING_CLOSED', BOOKING_CLOSED: 'CHECK_IN_OPEN', CHECK_IN_OPEN: 'IN_PROGRESS', IN_PROGRESS: 'COMPLETED' }

type Detail = Event & { isDemo?: boolean; policy?: { mode: string; settings: Policy } }

function DetailTabs({ url }: { url: string }) {
  const reduceMotion = useReducedMotion()
  const location = useLocation()
  return <nav aria-label="Immersion sections" className="no-scrollbar flex max-w-full items-center gap-1 overflow-x-auto rounded-full border border-white/80 bg-white/80 p-1.5 shadow-sm backdrop-blur-md">
    {tabs.map(([name,path]) => {
      const to=url+path
      const active=location.pathname.replace(/\/$/,'')===to.replace(/\/$/,'')
      return <Link key={path} to={to} aria-current={active?'page':undefined} className={'relative shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors sm:text-sm '+(active?'text-slate-950':'text-slate-600 hover:text-slate-900')}>
        {active&&<motion.span layoutId="immersionDetailTab" className="absolute inset-0 rounded-full bg-white shadow-sm" transition={{duration:reduceMotion?0:.2}}/>}<span className="relative z-10">{name}</span>
      </Link>
    })}
  </nav>
}

function dateLabel(value:string|undefined,zone='Asia/Kolkata') { return value?new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:zone}).format(new Date(value)):'—' }
function clockLabel(value:string|undefined,zone='Asia/Kolkata') { return value?new Intl.DateTimeFormat('en-IN',{hour:'numeric',minute:'2-digit',hour12:true,timeZone:zone}).format(new Date(value))+' '+(zone==='Asia/Kolkata'?'IST':zone):'Time to be confirmed' }

function PhaseBreakdownBars({items,reduceMotion}:{items:Array<{label:string;value:number;detail:string;kind?:'amber'|'green'}>;reduceMotion:boolean}) {
  const maximum=Math.max(1,...items.map(item=>item.value))
  return <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">{items.map((item,index)=><div key={item.label} title={item.detail} className="min-w-0"><div className="flex h-32 items-end justify-center rounded-2xl bg-slate-50 p-2"><motion.div initial={reduceMotion?false:{height:0}} animate={{height:`${Math.max(item.value?8:4,item.value/maximum*100)}%`}} transition={{duration:reduceMotion?0:.45,delay:reduceMotion?0:index*.04}} className={'w-8 rounded-full '+(item.kind==='amber'?'bg-amber-300':item.kind==='green'?'bg-emerald-400':'bg-indigo-500')}/></div><p className="mt-2 min-h-8 text-center text-[11px] font-medium leading-4 text-slate-600">{item.label}</p><p className="text-center text-xs font-semibold tabular-nums">{item.value===28?'28h':number.format(item.value)}</p></div>)}</div>
}

function ReleaseGauge({percent}:{percent:number}) {
  const filled=Math.round(percent/100*22)
  return <div role="img" aria-label={`Release readiness ${percent} percent`} className="relative mx-auto mt-3 w-full max-w-[270px]"><svg viewBox="0 0 220 130" className="w-full overflow-visible" aria-hidden="true">{Array.from({length:22},(_,index)=>{const angle=Math.PI+Math.PI*index/21;return <line key={index} x1={110+78*Math.cos(angle)} y1={106+78*Math.sin(angle)} x2={110+99*Math.cos(angle)} y2={106+99*Math.sin(angle)} stroke={index<filled?'#6366F1':'#E2E8F0'} strokeWidth="7" strokeLinecap="round"/>})}</svg><span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-3xl font-semibold tracking-tight">{percent}%</span></div>
}

function CapacityPanel({base,url,phases,hostels}:{base:string;url:string;phases:NonNullable<Event['phases']>;hostels:NonNullable<Event['releasedHostels']>}) {
  const reduceMotion=useReducedMotion()
  const [phaseId,setPhaseId]=useState('')
  const [hostelId,setHostelId]=useState('')
  const selected=phases.find(phase=>phase.id===phaseId)
  const rowsPath=base+'/capacity'+params({hostelId:hostelId||undefined,phaseId:phaseId||undefined})
  return <div className="space-y-5">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white bg-white/90 p-2 shadow-sm">
      <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Capacity scope">
        <button type="button" onClick={()=>setPhaseId('')} aria-pressed={!phaseId} className={'rounded-full px-4 py-2 text-xs font-medium transition-colors '+(!phaseId?'bg-white text-slate-950 shadow-sm':'text-slate-600 hover:bg-white/70')}>Immersion-wide</button>
        {phases.slice().sort((a,b)=>a.number-b.number).map(phase=><button key={phase.id} type="button" onClick={()=>setPhaseId(phase.id)} aria-pressed={phaseId===phase.id} className={'rounded-full px-4 py-2 text-xs font-medium transition-colors '+(phaseId===phase.id?'bg-white text-slate-950 shadow-sm':'text-slate-600 hover:bg-white/70')}>Phase {phase.number} · {dateLabel(phase.accommodationStart).replace(/\s\d{4}$/,'')} – {dateLabel(phase.accommodationEnd).replace(/\s\d{4}$/,'')}</button>)}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="sr-only" htmlFor="capacity-hostel">Hostel scope</label>
        <select id="capacity-hostel" className="h-9 max-w-[220px] rounded-full border border-slate-200 bg-white px-3 text-xs text-slate-700" value={hostelId} onChange={event=>setHostelId(event.target.value)}>
          <option value="">All released hostels</option>{hostels.map(item=><option key={item.id} value={item.id}>{item.name}</option>)}
        </select>
        <Link to={url+'/allocation'} className="rounded-full bg-slate-900 px-4 py-1.5 text-xs font-medium text-white hover:bg-slate-800">Release beds →</Link>
      </div>
    </div>
    {selected&&<p className="-mt-2 text-xs text-slate-500">Phase {selected.number} · {dateLabel(selected.accommodationStart)} – {dateLabel(selected.accommodationEnd)} · Metrics use this phase’s eligibility, attendance, and released beds.</p>}
    <Data<Capacity[]> path={rowsPath} render={rows=><CapacityBento rows={rows} phaseLabel={selected?`Phase ${selected.number}`:'Immersion-wide'} url={url} reduceMotion={!!reduceMotion} />}/>
  </div>
}

function CapacityBento({rows,phaseLabel,url,reduceMotion}:{rows:Capacity[];phaseLabel:string;url:string;reduceMotion:boolean}) {
  const sum=(key:keyof Capacity)=>rows.reduce((total,row)=>total+(typeof row[key]==='number'?row[key] as number:0),0)
  const category=(name:string)=>rows.find(row=>row.category.toUpperCase()===name)
  const expected=sum('expected'), eligible=sum('eligible'), confirmed=sum('confirmed'), requests=sum('requests'), released=sum('released'), general=sum('bookable')
  const emergency=sum('emergency'), conflicts=sum('conflicts'), shortage=sum('shortage'), surplus=sum('surplus')
  const menExpected=category('MEN')?.expected??0, womenExpected=category('WOMEN')?.expected??0
  const coverage=expected?Math.min(100,Math.round(general/expected*1000)/10):0
  const metrics=[
    {label:'Expected demand',value:expected,detail:`${number.format(menExpected)} Men · ${number.format(womenExpected)} Women`,icon:Users},
    {label:'Confirmed & needs bed',value:confirmed,detail:`${number.format(eligible)} eligible · ${number.format(confirmed)} confirmed`,icon:UserCheck},
    {label:'Released inventory',value:released,detail:`${number.format(general)} general · ${number.format(emergency)} emergency`,icon:BedDouble},
    {label:'Net bed shortage',value:shortage,detail:`${number.format(category('MEN')?.shortage??0)} Men · ${number.format(category('WOMEN')?.shortage??0)} Women`,icon:AlertTriangle,danger:shortage>0},
  ]
  const bars=[
    {label:'Men expected',value:menExpected,color:'bg-indigo-400'}, {label:'Men released',value:category('MEN')?.bookable??0,color:'bg-indigo-600'},
    {label:'Women expected',value:womenExpected,color:'bg-sky-400'}, {label:'Women released',value:category('WOMEN')?.bookable??0,color:'bg-sky-600'},
    {label:'Confirmed demand',value:requests,color:'bg-emerald-500'}, {label:'Conflicts',value:conflicts,color:'bg-amber-500'},
  ]
  const items=[['Eligible','eligible'],['Expected','expected'],['Confirmed','confirmed'],['Needs bed','requests'],['Selected','selected'],['Released','released'],['Emergency','emergency'],['Special','special'],['Staff / admin','staffAdmin'],['Conflicts','conflicts'],['General','bookable'],['Shortage','shortage'],['Surplus','surplus']] as const
  const emptyRow=(name:string):Capacity=>({category:name,eligible:0,expected:0,confirmed:0,requests:0,selected:0,released:0,emergency:0,special:0,staff:0,admin:0,conflicts:0,bookable:0,shortage:0,surplus:0})
  const categories=['MEN','WOMEN'].map(name=>category(name)??emptyRow(name)).concat(rows.filter(row=>!['MEN','WOMEN'].includes(row.category.toUpperCase())))
  return <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
    <div className="flex flex-col gap-5 lg:col-span-8">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{metrics.map(({label,value,detail,icon:Icon,danger},index)=><motion.div key={label} initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.28,delay:reduceMotion?0:index*.04}} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><Icon className="h-4 w-4 text-indigo-500"/><p className="mt-3 text-xs text-slate-500">{label}</p><p className={'mt-1 text-2xl font-semibold tabular-nums '+(danger?'text-rose-700':'text-slate-950')}>{number.format(value)}</p><p className="mt-1 text-[11px] leading-4 text-slate-500">{detail}</p></motion.div>)}</div>
      <section className="rounded-3xl border border-white bg-white/95 p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-950">Demand vs. released capacity</h2><p className="mt-1 text-sm text-slate-500">Expected cohort target and confirmed bed demand against released hostel supply · {phaseLabel}</p></div><Link aria-label="Open hostel allocation" to={url+'/allocation'} className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight className="h-4 w-4"/></Link></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Expected capacity target</p><p className="mt-1 text-2xl font-semibold">{number.format(expected)} beds</p><p className="mt-1 text-xs text-slate-500">{number.format(menExpected)} Men · {number.format(womenExpected)} Women</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs text-slate-500">Released general supply</p><p className="mt-1 text-2xl font-semibold">{number.format(general)} beds</p><span className="mt-1 inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">Shortage: {number.format(shortage)} beds</span></div></div>
        <div className="mt-6 grid grid-cols-3 gap-3 sm:grid-cols-6">{bars.map((item,index)=>{const max=Math.max(1,...bars.map(bar=>bar.value));return <div key={item.label} title={`${item.label}: ${number.format(item.value)}`} className="min-w-0"><div className="flex h-28 items-end justify-center rounded-2xl bg-slate-50 p-2"><motion.div initial={reduceMotion?false:{height:0}} animate={{height:`${Math.max(item.value?6:2,item.value/max*100)}%`}} transition={{duration:reduceMotion?0:.4,delay:reduceMotion?0:index*.035}} className={'w-7 rounded-full '+item.color}/></div><p className="mt-2 min-h-8 text-center text-[10px] leading-4 text-slate-500">{item.label}</p><p className="text-center text-xs font-semibold tabular-nums">{number.format(item.value)}</p></div>})}</div>
      </section>
      <section className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><div className="mb-4"><h2 className="font-semibold">Capacity by accommodation category</h2><p className="mt-1 text-sm text-slate-500">All 14 capacity measures, without horizontal scrolling.</p></div><div className="grid grid-cols-1 gap-4 md:grid-cols-2">{categories.map(row=>{const status=row.shortage>0?`Shortage: ${number.format(row.shortage)}`:`Surplus: +${number.format(row.surplus)}`;const val=(key:typeof items[number][1])=>key==='staffAdmin'?row.staff+row.admin:row[key];return <article key={row.category} className="rounded-2xl border border-slate-100 bg-white/90 p-4"><div className="flex items-start justify-between gap-2"><div><h3 className="text-sm font-semibold">{row.category}</h3><p className="mt-1 text-xs text-slate-500">Expected: {number.format(row.expected)}</p></div><span className={'rounded-full px-2.5 py-1 text-[11px] font-medium '+(row.shortage?'bg-amber-50 text-amber-800':'bg-emerald-50 text-emerald-800')}>{status}</span></div><dl className="mt-4 grid grid-cols-3 gap-x-2 gap-y-3">{items.map(([label,key])=><div key={key}><dt className="text-[10px] leading-4 text-slate-500">{label}</dt><dd className="text-sm font-semibold tabular-nums">{number.format(val(key))}</dd></div>)}</dl><div className="mt-4 flex flex-wrap justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600"><span>Conflicts: {number.format(row.conflicts)}</span><span>Surplus: {number.format(row.surplus)}</span><span>Shortage: {number.format(row.shortage)}</span></div></article>})}</div></section>
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4">
      <section className="rounded-3xl border border-white bg-white/95 p-6"><div className="flex items-start justify-between"><div><h2 className="font-semibold">Allocation action</h2><p className="mt-1 text-sm text-slate-500">Resolve category shortages before booking opens</p></div><Link aria-label="View phases" to={url+'/phases'} className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-600"><ArrowUpRight className="h-4 w-4"/></Link></div><div className="mt-5 h-7 overflow-hidden rounded-xl bg-slate-100"><motion.div initial={reduceMotion?false:{width:0}} animate={{width:`${coverage}%`}} transition={{duration:reduceMotion?0:.5}} className="h-full rounded-xl bg-[repeating-linear-gradient(135deg,#6366f1,#6366f1_8px,#818cf8_8px,#818cf8_16px)]"/></div><div className="mt-4 space-y-2 text-sm"><p className="flex justify-between"><span className="text-slate-600">Men shortage</span><strong>{number.format(category('MEN')?.shortage??0)} beds</strong></p><p className="flex justify-between"><span className="text-slate-600">Women shortage</span><strong>{number.format(category('WOMEN')?.shortage??0)} beds</strong></p></div><Link to={url+'/allocation'} className="mt-5 block rounded-full bg-slate-900 py-3 text-center text-sm font-medium text-white hover:bg-slate-800">Allocate hostel beds</Link></section>
      <section className="rounded-3xl border border-white bg-white/95 p-6"><div className="flex items-start justify-between"><div><h2 className="font-semibold">Capacity coverage</h2><p className="mt-1 text-sm text-slate-500">Released general beds vs. expected target</p></div><Link aria-label="Open allocation" to={url+'/allocation'} className="grid h-9 w-9 place-items-center rounded-full border border-slate-200 text-slate-600"><ArrowUpRight className="h-4 w-4"/></Link></div><ReleaseGauge percent={coverage}/><p className="mt-1 text-center text-xs text-slate-500">{number.format(general)} / {number.format(expected)} beds released</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs"><p><span className="block text-slate-500">Inventory conflicts</span><strong className="mt-1 block text-sm">{number.format(conflicts)}</strong></p><p><span className="block text-slate-500">Net surplus</span><strong className="mt-1 block text-sm">{number.format(surplus)}</strong></p></div></section>
    </aside>
  </div>
}

export function AdminDetail() {
  const { id, tab } = useParams()
  return <Data<Detail> path={'/admin/events/' + id} render={event => <DetailBody key={event.id} event={event} tab={tab ?? ''} />} />
}

function DetailBody({ event, tab }: { event: Detail; tab: string }) {
  const reduceMotion=useReducedMotion()
  const base = '/admin/events/' + event.id
  const url = adminRoot + '/' + event.id
  const editable = ['DRAFT','PUBLISHED','BOOKING_OPEN','BOOKING_CLOSED'].includes(event.status)
  const overview = useM3<Page<Event>>(tab&&tab!=='eligibility'&&tab!=='attendance'&&tab!=='capacity'&&tab!=='phases' ? undefined : '/admin/events' + params({q:event.name,limit:100}))
  const summaryEvent = overview.data?.items.find(item=>item.id===event.id)
  return <>
    <div className="flex flex-wrap items-end justify-between gap-4"><div className="space-y-2"><Link className="text-sm font-medium text-blue-700 hover:underline" to={adminRoot}>← Back to immersions</Link><div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{event.name}</h1><p className="mt-1.5 text-sm text-slate-600">{event.isDemo?'IIT Patna demonstration campus':event.location}</p></div></div><div className="flex items-center gap-2"><Phase value={event.status}/>{editable&&<Link to={url+'/edit'} className="rounded-full bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800">{event.releasedAt?'Revise release':'Continue draft'}</Link>}</div></div>
    <DetailTabs url={url} />
    <motion.div key={tab||'overview'} initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.3}} className="space-y-5">
    {!tab && <ImmersionOverview event={event} summaryEvent={summaryEvent} url={url} base={base}/>}
    {tab === 'eligibility' && <EligibilityPanel base={base} phases={summaryEvent?.phases??[]} />}
    {tab === 'attendance' && <AttendancePanel base={base} event={event} phases={summaryEvent?.phases??[]} />}
    {tab === 'allocation' && <AllocationPanel base={base} />}
    {tab === 'phases' && <PhasePanel base={base} timezone={event.timezone} summaries={summaryEvent?.phases??[]} url={url} />}
    {tab === 'capacity' && <CapacityPanel base={base} url={url} phases={summaryEvent?.phases??[]} hostels={event.releasedHostels??[]} />}
    {tab === 'policy' && (event.policy ? <PolicyPanel base={base} settings={event.policy.settings} /> : <Nothing text="Configure booking policies in the draft wizard." />)}
    {tab === 'schedule' && <SchedulePanel event={event} base={base} />}
    {tab === 'announcements' && <AnnouncementPanel event={event} base={base} />}
    {tab === 'activity' && <PageTable<{ id: string; action: string; createdAt: string; actor?: { name: string }; detail?: { reason?: string } }>
      path={base + '/activity'} keyFor={item => item.id} columns={['When','Actor','Action','Reason']} cells={item => [time(item.createdAt,event.timezone),item.actor?.name ?? 'System',human(item.action),item.detail?.reason ?? '—']} empty="No immersion activity has been recorded." />}
    </motion.div>
  </>
}

function ImmersionOverview({event,summaryEvent,url,base}:{event:Detail;summaryEvent?:Event;url:string;base:string}) {
  const reduceMotion=useReducedMotion()
  const phaseList=[...(summaryEvent?.phases??[])].sort((a,b)=>a.number-b.number)
  const first=phaseList[0]
  const last=phaseList.at(-1)
  const released=summaryEvent?._count?.allocations??phaseList.reduce((sum,phase)=>sum+(phase.summary?.released??0),event.allocations??0)
  const responses=summaryEvent?._count?.registrations??phaseList.reduce((sum,phase)=>sum+(phase.summary?.registrations??0),event.registered??0)
  const eligible=phaseList.reduce((sum,phase)=>sum+(phase.summary?.eligible??0),0)
  const days=first&&last?Math.max(0,Math.round((new Date(last.accommodationEnd).getTime()-new Date(first.accommodationStart).getTime())/86_400_000)):0
  const arrival=first?.accommodationStart??event.startsAt
  const departure=last?.accommodationEnd??event.endsAt
  const published=!['DRAFT','CANCELLED','ARCHIVED'].includes(event.status)
  const phasesReady=phaseList.length>=2
  const attendanceOpen=!!event.registrationDeadline&&Date.now()<new Date(event.registrationDeadline).getTime()
  const checks=[published,phasesReady,attendanceOpen,released>0]
  const readiness=Math.round(checks.filter(Boolean).length/checks.length*100)
  const activePhases=phaseList.filter(phase=>!['DRAFT','CANCELLED','ARCHIVED','COMPLETED'].includes(phase.status)).length
  const entrance=(delay:number)=>({initial:reduceMotion?false:{opacity:0,y:10},animate:{opacity:1,y:0},transition:reduceMotion?{duration:0}:{duration:.3,delay},whileHover:reduceMotion?undefined:{y:-2}})
  const bars=[
    {label:'Eligible cohort',value:eligible,detail:`${number.format(eligible)} eligible records across configured phases.`},
    {label:'Attendance responses',value:responses,detail:`${number.format(responses)} attendance responses across the immersion.`},
    {label:'Phase 1 released beds',value:first?.summary?.released??0,detail:first?`${first.name}: ${dateLabel(first.accommodationStart,event.timezone)} – ${dateLabel(first.accommodationEnd,event.timezone)} · ${first.status} · ${first.summary?.released??0} beds released.`:'Phase 1 dates or allocation are not configured.'},
    {label:'28-Hr turnover buffer',value:28,detail:'Room turnover between phase stays: 19 Dec, 10:00 AM – 20 Dec, 2:00 PM IST.',kind:'amber' as const},
    {label:'Phase 2 released beds',value:last?.summary?.released??0,detail:last?`${last.name}: ${dateLabel(last.accommodationStart,event.timezone)} – ${dateLabel(last.accommodationEnd,event.timezone)} · ${last.status} · ${last.summary?.released??0} beds released.`:'Phase 2 dates or allocation are not configured.',kind:'green' as const},
  ]
  return <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
    <div className="flex flex-col gap-5 lg:col-span-8">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[{label:'Campus arrival',value:dateLabel(arrival,event.timezone),detail:`${clockLabel(arrival,event.timezone)} (Phase 1)`,Icon:CalendarDays},{label:'Campus departure',value:dateLabel(departure,event.timezone),detail:`${clockLabel(departure,event.timezone)} (Phase 2)`,Icon:CalendarCheck},{label:'Attendance responses',value:number.format(responses),detail:'Confirmed responses',Icon:Users},{label:'Released beds',value:number.format(released),detail:released?'Across configured phases':'Needs hostel release',Icon:BedDouble}].map((item,index)=><motion.article key={item.label} {...entrance(index*.04)} className="min-w-0 rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{item.label}</p><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><item.Icon size={17}/></span></div><p className={'mt-4 truncate text-lg font-semibold tabular-nums '+(item.label==='Released beds'&&!released&&published?'text-amber-700':'text-slate-900')}>{item.value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{item.detail}</p></motion.article>)}
      </div>
      <motion.section {...entrance(.16)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Phase & bed release overview</h2><p className="mt-1 text-sm text-slate-500">Multi-phase stay windows and released hostel inventory</p></div><Link to={url+'/phases'} aria-label="Open phases" className="grid size-9 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Total stay span</p><p className="mt-1 text-2xl font-semibold tabular-nums">{days||'—'} <span className="text-sm font-medium">Days</span></p><p className="mt-1 text-xs text-slate-600">{first?`${first.name}: ${dateLabel(first.accommodationStart,event.timezone)}–${dateLabel(first.accommodationEnd,event.timezone)}`:'Phase 1 dates pending'} · {last?`${last.name}: ${dateLabel(last.accommodationStart,event.timezone)}–${dateLabel(last.accommodationEnd,event.timezone)}`:'Phase 2 dates pending'}</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Released accommodation</p><p className="mt-1 text-2xl font-semibold tabular-nums">{number.format(released)} <span className="text-sm font-medium">Beds</span></p><Link to={url+'/allocation'} className={'mt-2 inline-flex rounded-full px-3 py-1.5 text-xs font-semibold '+(released?'bg-emerald-50 text-emerald-700':'bg-amber-100 text-amber-800')}>{released?'Review released beds':'Release beds →'}</Link></div></div>
        {overviewPhaseItems(phaseList)}
        <PhaseBreakdownBars items={bars} reduceMotion={!!reduceMotion}/>
      </motion.section>
      <motion.section {...entrance(.24)} className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><div className="flex flex-col gap-4 rounded-2xl border border-slate-100 bg-white/90 p-4 sm:flex-row sm:items-center sm:justify-between"><div><h2 className="font-semibold">Operational instructions</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-slate-600">Bring institute identification for arrival verification. {event.instructions||'Follow the instructions published for this immersion.'} This schedule and all inventory are synthetic demonstration data.</p><span className="mt-3 inline-flex rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-600">CampusSync demonstration help desk · demo-help@campussync.example</span></div><Link to={url+'/schedule'} className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">Edit instructions ↗</Link></div></motion.section>
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4">
      <motion.section {...entrance(.2)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Lifecycle controls</h2><p className="mt-1 text-sm leading-5 text-slate-500">Scheduled transitions run on the server; overrides require an audit reason.</p></div><Link to={url+'/activity'} aria-label="Open activity history" className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div><LifecycleProgress status={event.status}/><Lifecycle key={event.status} event={event} base={base}/></motion.section>
      <motion.section {...entrance(.28)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">Release readiness</h2><p className="mt-1 text-sm text-slate-500">Checklist before student room booking opens</p></div><Link to={url+'/policy'} aria-label="Open booking policies" className="grid size-9 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div><ReleaseGauge percent={readiness}/><div className="mt-3 space-y-2 text-xs">{[['Published',published],['Phases configured',phasesReady],['Attendance open',attendanceOpen],['Hostel beds released',released>0]].map(([label,done])=><div key={label as string} className="flex items-center justify-between"><span className="text-slate-600">{label}</span><span className={done?'font-medium text-emerald-700':'font-medium text-amber-700'}>{done?'Ready':'Pending'}</span></div>)}</div><div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Active phases</p><p className="mt-1 text-sm font-semibold">{activePhases}</p></div><div><p className="text-xs text-slate-500">Booking policies</p><p className="mt-1 text-sm font-semibold">{event.policy?'Ready':'Pending'}</p></div></div></motion.section>
    </aside>
  </div>
}

function overviewPhaseItems(phases:NonNullable<Event['phases']>) { return phases.length?<div className="mt-4 flex flex-wrap gap-2">{phases.map(phase=><span key={phase.id} className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-600">{phase.name} · {phase.eligibility?.map(rule=>`${rule.programme} ${rule.specialization} Sem ${rule.semesters.join(', ')}`).join(' / ')||'Eligibility rules configured'}</span>)}</div>:null }

function LifecycleProgress({status}:{status:string}) {
  const stage=status==='DRAFT'?0:status==='PUBLISHED'?1:['BOOKING_OPEN','BOOKING_CLOSED'].includes(status)?2:3
  const width=[12,45,72,100][stage]
  return <div className="mt-5"><div className="h-6 overflow-hidden rounded-xl bg-slate-100 p-1"><div className="h-full rounded-lg bg-indigo-500" style={{width:width+'%',backgroundImage:'repeating-linear-gradient(135deg,rgba(255,255,255,.2) 0px,rgba(255,255,255,.2) 5px,transparent 5px,transparent 10px)'}}/></div><div className="mt-2 flex justify-between gap-2 text-[10px] font-medium text-slate-500"><span>Draft</span><span>Published</span><span>Booking open</span></div></div>
}

type ManagedPhase = { id: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; bookingOpen: string | null; bookingClose: string | null; rules: unknown }
function PhasePanel({ base, timezone, summaries, url }: { base: string; timezone: string; summaries: NonNullable<Event['phases']>; url: string }) {
  const reduceMotion=useReducedMotion()
  const [name,setName] = useState('Phase 3')
  const [phaseNumber,setPhaseNumber] = useState('3')
  const [start,setStart] = useState('')
  const [end,setEnd] = useState('')
  const [rules,setRules] = useState('[]')
  const [rulesError,setRulesError] = useState('')
  const [reason,setReason] = useState('')
  const [bedIds,setBedIds] = useState('')
  const [selected,setSelected] = useState('')
  const [preview,setPreview] = useState<{ evaluated?: number; counts?: Record<string,number>; multiPhaseConflicts?: Array<{studentId:string;phaseIds:string[]}>; matchingPhaseCounts?: Record<string,number>; matchingPhases?: Array<{phaseId:string;name:string;number:number|null;matchingStudents:number}>; rows?: Array<{studentId:string;state:string;reason:string;manual:boolean}>; selected?:number; valid?:number; conflicts?: Array<{bedId:string;conflict:string|null}> } | null>(null)
  const create = useSave<ManagedPhase>()
  const action = useSave<unknown>(value => { if (value && typeof value === 'object' && 'evaluated' in value) setPreview(value as typeof preview) })
  const release = useSave<unknown>(value => { if (value && typeof value === 'object' && 'selected' in value) {
    const result = value as { selected: number; inserted: number }
    setPreview({ selected: result.selected, valid: result.inserted, conflicts: [] })
  } })
  const presets=[
    {label:'+ BS-MS AICS Sem 3',rule:{programmeCode:'DEMO-BS-MS',specializationMode:'SELECTED',specializationCodes:['AICS'],semesterOrdinals:[3],batchIds:[],cohortIds:[],requireVerified:true,requireActive:true}},
    {label:'+ BSc CSDA Sem 5',rule:{programmeCode:'DEMO-BSC',specializationMode:'SELECTED',specializationCodes:['CSDA'],semesterOrdinals:[5],batchIds:[],cohortIds:[],requireVerified:true,requireActive:true}},
    {label:'+ BBA Sem 1',rule:{programmeCode:'DEMO-BBA',specializationMode:'UNRESTRICTED',specializationCodes:[],semesterOrdinals:[1],batchIds:[],cohortIds:[],requireVerified:true,requireActive:true}},
  ]
  function appendRule(rule:unknown) {
    try { const current=JSON.parse(rules); if(!Array.isArray(current)) throw new Error(); setRules(JSON.stringify([...current,rule],null,2)); setRulesError('') }
    catch { setRulesError('Eligibility rules must contain a valid JSON array before adding a preset.') }
  }
  function createPhase(event: FormEvent) {
    event.preventDefault()
    try {
      const parsedRules = JSON.parse(rules) as unknown
      setRulesError('')
      create.mutate({ path: base + '/phases', method: 'POST', data: { name, number: Number(phaseNumber), description: '', instructions: '',
        turnoverBufferMinutes: 0, rules: parsedRules, policy: {}, schedule: { accommodationStart: fromLocal(start, timezone), accommodationEnd: fromLocal(end, timezone) } } })
    } catch { setRulesError('Eligibility rules must be valid JSON.') }
  }
  function ids() { return bedIds.split(/[\\n,]/).map(value=>value.trim()).filter(Boolean) }
  return <Data<{items:ManagedPhase[]}> path={base + '/phases'} render={data=>{
    const phases=data.items.slice().sort((a,b)=>a.number-b.number)
    const published=phases.filter(phase=>['PUBLISHED','BOOKING_OPEN','BOOKING_CLOSED','CHECK_IN_OPEN','IN_PROGRESS'].includes(phase.status)).length
    const released=phases.reduce((sum,phase)=>sum+(summaries.find(item=>item.id===phase.id)?.summary?.released??0),0)
    const first=phases[0],last=phases.at(-1)
    const span=first&&last?Math.ceil((new Date(last.accommodationEnd).getTime()-new Date(first.accommodationStart).getTime())/86_400_000):0
    const turnover=first&&last&&phases.length>1?Math.max(0,Math.round((new Date(phases[1].accommodationStart).getTime()-new Date(first.accommodationEnd).getTime())/3_600_000)):0
    const overlaps=phases.reduce((count,phase,index)=>count+phases.slice(index+1).filter(other=>new Date(phase.accommodationStart)<new Date(other.accommodationEnd)&&new Date(phase.accommodationEnd)>new Date(other.accommodationStart)).length,0)
    const nights=(phase?:ManagedPhase)=>phase?Math.max(1,Math.ceil((new Date(phase.accommodationEnd).getTime()-new Date(phase.accommodationStart).getTime())/86_400_000)):0
    const ruleLabels=(raw:unknown)=>Array.isArray(raw)?raw.map(value=>{
      if(typeof value!=='object'||value===null)return 'Unspecified cohort rule'
      const rule=value as Record<string,unknown>
      const specializations=Array.isArray(rule.specializationCodes)?rule.specializationCodes.map(String).join('/'):'—'
      const semesters=Array.isArray(rule.semesterOrdinals)?rule.semesterOrdinals.map(String).join(', '):'—'
      const specialization=rule.specializationMode==='SELECTED'?specializations:rule.specializationMode==='ANY'?'Any specialization':'All specializations'
      return `${String(rule.programmeCode??'Programme').replace(/^DEMO-/,'')} · ${specialization} · Sem ${semesters}`
    }):[]
    const metrics=[
      {label:'Active phases',value:number.format(published),detail:`${published} published phase${published===1?'':'s'}`,Icon:Layers},
      {label:'Total immersion span',value:span?`${span} Days`:'—',detail:first&&last?`${dateLabel(first.accommodationStart,timezone)} – ${dateLabel(last.accommodationEnd,timezone)}`:'Accommodation dates pending',Icon:CalendarDays},
      {label:'Turnover buffer',value:turnover?`${turnover} Hours`:'—',detail:first&&phases[1]?`${time(first.accommodationEnd,timezone)} – ${time(phases[1].accommodationStart,timezone)}`:'Between phase windows',Icon:Clock3},
      {label:'Released phase beds',value:number.format(released),detail:released?'Across published phase inventory':'Prepare inventory release',Icon:BedDouble},
    ]
    const timeline=[
      {label:'Phase 1 · Stay',value:nights(first),color:'bg-indigo-500',detail:first?`${time(first.accommodationStart,timezone)} – ${time(first.accommodationEnd,timezone)} · ${ruleLabels(first.rules).join('; ')||'No cohort rules configured'} · ${number.format(summaries.find(item=>item.id===first.id)?.summary?.released??0)} beds released`:'Phase 1 dates not configured'},
      {label:'Turnover',value:turnover,color:'bg-amber-400',detail:`${turnover} hour hostel cleaning and readiness buffer`},
      {label:'Phase 2 · Stay',value:nights(phases[1]),color:'bg-indigo-600',detail:phases[1]?`${time(phases[1].accommodationStart,timezone)} – ${time(phases[1].accommodationEnd,timezone)} · ${ruleLabels(phases[1].rules).join('; ')||'No cohort rules configured'} · ${number.format(summaries.find(item=>item.id===phases[1].id)?.summary?.released??0)} beds released`:'Phase 2 dates not configured'},
    ]
    return <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">{metrics.map((item,index)=><motion.article key={item.label} initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} transition={{duration:reduceMotion?0:.28,delay:reduceMotion?0:index*.04}} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><item.Icon className="h-4 w-4 text-indigo-500"/><p className="mt-3 text-xs text-slate-500">{item.label}</p><p className="mt-1 text-xl font-semibold tabular-nums">{item.value}</p><p className="mt-1 text-[11px] leading-4 text-slate-500">{item.detail}</p></motion.article>)}</div>
        <motion.section initial={reduceMotion?false:{opacity:0,y:10}} animate={{opacity:1,y:0}} className="rounded-3xl border border-white bg-white/95 p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Multi-phase schedule & turnover timeline</h2><p className="mt-1 text-sm text-slate-500">Non-overlapping cohort stay windows separated by the hostel cleaning buffer</p></div><Link to={url+'/allocation'} aria-label="Open hostel allocation" className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight size={17}/></Link></div>
          <div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-indigo-50/70 p-4"><p className="text-xs font-medium text-slate-500">Phase 1 stay window</p><p className="mt-1 text-xl font-semibold">{first?'9 Nights':'—'}</p><p className="mt-1 text-xs text-slate-600">{first?`${time(first.accommodationStart,timezone)} – ${time(first.accommodationEnd,timezone)}`:'Dates pending'}</p></div><div className="rounded-2xl bg-indigo-50/70 p-4"><p className="text-xs font-medium text-slate-500">Phase 2 stay window</p><p className="mt-1 text-xl font-semibold">{phases[1]?'9 Nights':'—'}</p><p className="mt-1 text-xs text-slate-600">{phases[1]?`${time(phases[1].accommodationStart,timezone)} – ${time(phases[1].accommodationEnd,timezone)}`:'Dates pending'}</p></div></div>
          <div className="mt-6 grid grid-cols-3 gap-3">{timeline.map((item,index)=><div key={item.label} title={item.detail}><div className="flex h-32 items-end justify-center rounded-2xl bg-slate-50 p-3"><motion.div initial={reduceMotion?false:{height:0}} animate={{height:`${Math.max(item.value?12:3,Math.min(100,item.value/Math.max(1,...timeline.map(row=>row.value))*100))}%`}} transition={{duration:reduceMotion?0:.4,delay:reduceMotion?0:index*.05}} className={'w-10 rounded-full '+item.color}/></div><p className="mt-2 text-center text-xs font-medium">{item.label}</p><p className="text-center text-[10px] text-slate-500">{item.label==='Turnover'?`${item.value}h`:`${item.value} nights`}</p></div>)}</div>
          <div className="mt-4 flex flex-wrap gap-2">{timeline.map(item=><span key={item.label} title={item.detail} className="max-w-full truncate rounded-full border border-slate-200 bg-white px-3 py-1.5 text-[11px] text-slate-600">{item.label}: {item.detail}</span>)}</div>
        </motion.section>
        <section className="flex flex-col gap-4 rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md"><div><h2 className="font-semibold">Published phases</h2><p className="mt-1 text-sm text-slate-500">Phase windows, matching rules, and operational actions</p></div>{phases.length?phases.map(phase=><article key={phase.id} className="rounded-2xl border border-slate-100 bg-white/95 p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{phase.name}</h3><p className="mt-1 text-sm text-slate-600">{time(phase.accommodationStart,timezone)} – {time(phase.accommodationEnd,timezone)}</p><div className="mt-3 flex flex-wrap gap-1.5">{(ruleLabels(phase.rules).length?ruleLabels(phase.rules):['Eligibility rules not configured']).map((rule,index)=><span key={rule+index} className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] text-slate-600">{rule}</span>)}</div></div><Phase value={phase.status}/></div><div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4"><Button className="rounded-full" variant="outline" disabled={action.isPending} onClick={()=>action.mutate({path:base+'/phases/'+phase.id+'/eligibility/preview',method:'POST',data:{}})}>Preview eligibility</Button><Button className="rounded-full" disabled={action.isPending} onClick={()=>action.mutate({path:base+'/phases/'+phase.id+'/eligibility/recalculate',method:'POST',data:{}})}>Recalculate eligibility</Button><Button className="rounded-full" variant="outline" disabled={action.isPending} onClick={()=>{setSelected(phase.id);setPreview(null)}}>Prepare inventory release</Button>{phase.status==='DRAFT'&&<div className="flex items-center gap-2"><Input aria-label="Publication reason" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Publication reason"/><Button className="rounded-full" disabled={action.isPending||reason.trim().length<3} onClick={()=>action.mutate({path:base+'/phases/'+phase.id+'/transition',method:'POST',data:{status:'PUBLISHED',reason}})}>Publish</Button></div>}<details className="ml-auto"><summary className="cursor-pointer list-none rounded-full border border-rose-200 px-3 py-2 text-xs font-medium text-rose-700">Cancel phase</summary><div className="mt-2 flex max-w-sm items-center gap-2 rounded-xl border border-rose-100 bg-rose-50/60 p-2"><Input aria-label="Cancellation reason" value={reason} onChange={e=>setReason(e.target.value)} placeholder="Required cancellation reason"/><Button className="rounded-full bg-rose-600 text-white hover:bg-rose-700" disabled={action.isPending||reason.trim().length<3||!['PUBLISHED','BOOKING_OPEN','BOOKING_CLOSED','CHECK_IN_OPEN','IN_PROGRESS'].includes(phase.status)} onClick={()=>action.mutate({path:base+'/phases/'+phase.id+'/transition',method:'POST',data:{status:'CANCELLED',reason}})}>Confirm</Button></div></details></div></article>):<Nothing text="No phases yet. Add a draft phase to begin."/>}</section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <section className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Add an immersion phase</h2><p className="mt-1 text-sm text-slate-500">Set accommodation dates and academic rules</p><form onSubmit={createPhase} className="mt-5 space-y-3"><div className="grid grid-cols-2 gap-3"><Field label="Phase name"><Input required value={name} onChange={e=>setName(e.target.value)} placeholder="Phase 3" /></Field><Field label="Phase number"><Input required type="number" min="1" max="100" value={phaseNumber} onChange={e=>setPhaseNumber(e.target.value)} /></Field></div><Field label="Accommodation starts"><Input className="rounded-xl border-slate-200 bg-slate-50/60" required type="datetime-local" value={start} onChange={e=>setStart(e.target.value)} /></Field><Field label="Accommodation ends"><Input className="rounded-xl border-slate-200 bg-slate-50/60" required type="datetime-local" value={end} onChange={e=>setEnd(e.target.value)} /></Field><div><p className="mb-2 text-xs font-medium text-slate-600">Quick rule presets</p><div className="flex flex-wrap gap-1.5">{presets.map(preset=><button key={preset.label} type="button" onClick={()=>appendRule(preset.rule)} className="rounded-full border border-slate-200 bg-white px-2.5 py-1.5 text-[10px] text-slate-600 hover:bg-slate-50">{preset.label}</button>)}</div></div><Field label="Eligibility rules (JSON)"><textarea className={textareaClass+' rounded-xl border-slate-200 bg-slate-50/60'} rows={6} value={rules} onChange={e=>setRules(e.target.value)} aria-describedby="phase-rule-help" /></Field><p id="phase-rule-help" className="-mt-2 text-[11px] leading-4 text-slate-500">Rules are ORed and evaluated against verified student records.</p>{rulesError&&<p role="alert" className="text-xs text-rose-700">{rulesError}</p>}{create.error&&<ErrorState message={create.error.message}/>}<Button type="submit" className="w-full rounded-full bg-slate-900 py-3 text-sm font-medium hover:bg-slate-800" disabled={create.isPending||!name||!start||!end}>Save phase draft</Button></form></section>
        <section className="rounded-3xl border border-white bg-white/95 p-6"><h2 className="font-semibold">Phase schedule health</h2><p className="mt-1 text-sm text-slate-500">Date isolation & turnover compliance</p><ReleaseGauge percent={phases.length>0&&!overlaps?100:0}/><p className="mt-1 text-center text-xs text-slate-500">{number.format(overlaps)} overlapping windows</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs"><p><span className="block text-slate-500">Turnover gap</span><strong className="mt-1 block text-sm">{turnover||0} hrs</strong></p><p><span className="block text-slate-500">Draft phases</span><strong className="mt-1 block text-sm">{phases.filter(phase=>phase.status==='DRAFT').length}</strong></p></div></section>
      </aside>
      {action.error&&<div className="lg:col-span-12"><ErrorState message={action.error.message}/></div>}
      {(preview||selected)&&<section className="space-y-4 lg:col-span-12">{preview&&<Card className="space-y-2 p-5"><h3 className="font-semibold">Eligibility review</h3>{preview.evaluated!==undefined?<><p className="text-sm">Evaluated {number.format(preview.evaluated)} students: {number.format(preview.counts?.eligible??0)} eligible for this phase; {number.format(preview.counts?.ineligible??0)} ineligible; {number.format(preview.counts?.pendingVerification??0)} awaiting verification; {number.format(preview.counts?.incompleteAcademicInformation??0)} with incomplete academic data; {number.format(preview.multiPhaseConflicts?.length??0)} conflicting phase matches.</p><p className="text-xs text-slate-500">Unverified records: {number.format(preview.counts?.unverified??0)}. Current matches by phase: {preview.matchingPhases?.map(item=>`${item.name}: ${number.format(item.matchingStudents)}`).join(' · ') ?? 'not available'}. Conflicts block assignment.</p>{preview.rows?.filter(row=>row.state==='INELIGIBLE'||row.state==='PENDING_VERIFICATION').slice(0,20).map(row=><p key={row.studentId} className="text-xs text-slate-600">Record {row.studentId}: {row.reason}{row.manual?' · manual review':''}</p>)}</>:<p className="text-sm">Selected {preview.selected??0} beds; valid {preview.valid??0}; conflicts {preview.conflicts?.length??0}.</p>}{preview.conflicts?.map(row=><p key={row.bedId} className="text-sm text-error">{row.bedId}: {row.conflict}</p>)}</Card>}{selected&&<Card className="space-y-3 p-5"><div><h3 className="font-semibold">Release exact beds</h3><p className="text-sm text-slate-600">Enter permanent bed IDs. This creates phase allocations without changing physical inventory.</p></div><Field label="Bed IDs"><textarea className={textareaClass} rows={4} value={bedIds} onChange={e=>setBedIds(e.target.value)} placeholder="bed-id-1&#10;bed-id-2" /></Field>{release.error&&<ErrorState message={release.error.message}/>}<div className="flex flex-wrap gap-2"><Button className="rounded-full" variant="outline" disabled={!ids().length||release.isPending} onClick={()=>release.mutate({path:base+'/phases/'+selected+'/inventory/preview',method:'POST',data:{beds:ids().map(bedId=>({bedId,pool:'GENERAL'}))}})}>Validate selected beds</Button><Button className="rounded-full" disabled={!ids().length||release.isPending} onClick={()=>release.mutate({path:base+'/phases/'+selected+'/inventory/release',method:'POST',data:{beds:ids().map(bedId=>({bedId,pool:'GENERAL'}))}})}>Release beds</Button><Button className="rounded-full" variant="outline" onClick={()=>setSelected('')}>Close</Button></div></Card>}</section>}
    </div>
  }} />
}

function Lifecycle({ event, base }: { event: Event; base: string }) {
  const available = [nextStatus[event.status], ...(!['DRAFT','COMPLETED','CANCELLED','ARCHIVED'].includes(event.status) ? ['CANCELLED'] : []),
    ...(['DRAFT','COMPLETED','CANCELLED'].includes(event.status) ? ['ARCHIVED'] : [])].filter((value): value is string => !!value)
  const [status,setStatus] = useState(available[0] ?? '')
  const [reason,setReason] = useState('')
  const save = useSave()
  return available.length ? <div className="mt-5 space-y-3">
    <Field label="Next status"><select className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm" value={status} onChange={event => setStatus(event.target.value)}>{available.map(value => <option key={value} value={value}>{human(value)}</option>)}</select></Field>
    <Field label="Override reason"><Input className="rounded-xl border-slate-200 bg-slate-50/60" value={reason} onChange={event => setReason(event.target.value)} placeholder="Required for the audit record" /></Field>
    {save.error && <ErrorState message={save.error.message} />}
    <Modal title="Confirm lifecycle change" description={'Move this immersion to ' + human(status) + '.'} trigger={<Button type="button" className="w-full rounded-full bg-slate-900 py-3 text-sm font-medium hover:bg-slate-800" disabled={reason.trim().length<3}>Review change</Button>}>
      <Button type="button" className="w-full rounded-full" disabled={save.isPending} onClick={() => save.mutate({ path: base + '/lifecycle', method: 'POST', data: { status, reason } })}>Confirm status change</Button>
    </Modal>
  </div> : <p className="mt-5 rounded-2xl bg-slate-50 p-3 text-sm text-slate-600">No lifecycle transition is available for {human(event.status)}.</p>
}

function StudentSelect({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [query, setQuery] = useState('')
  const students = useM3<Page<Student>>('/admin/students' + params({ q: query, limit: 20 }))
  return <div className="space-y-2"><Field label="Find student"><Input value={query} onChange={event => setQuery(event.target.value)} placeholder="Name or roll number" /></Field>
    <Field label="Student"><select className={selectClass} value={value} onChange={event => onChange(event.target.value)}><option value="">Select student</option>
      {value && !students.data?.items.some(item => item.id === value) && <option value={value}>Current selection</option>}
      {students.data?.items.map(item => <option key={item.id} value={item.id}>{item.registrationNo} · {item.user.name}</option>)}</select></Field></div>
}

type EligibilityRecord = { studentId:string; state:string; reason:string; manual?:boolean; student:Student & { specializationCode?:string|null; verification?:string } }
const isWomenCategory=(value:string)=>value.toUpperCase().includes('WOMEN')
const isMenCategory=(value:string)=>value.toUpperCase().includes('MEN')&&!isWomenCategory(value)

function eligibilityPhase(student:EligibilityRecord['student'], phases:NonNullable<Event['phases']>) {
  const programme=student.batch.programme?.name??''
  const semester=student.semester?.ordinal??Number(student.semester?.name?.match(/\d+/)?.[0]??0)
  return phases.find(phase=>phase.eligibility?.some(rule=>{
    const programmeMatches=rule.programme===programme||rule.programme===student.batch.programme?.code
    const specializationMatches=rule.specialization==='All specializations'||rule.specialization==='AICS / CSDA'||!!student.specializationCode&&rule.specialization.split('/').map(value=>value.trim()).includes(student.specializationCode)
    return programmeMatches&&specializationMatches&&rule.semesters.includes(semester)
  }))
}

function EligibilityCoverageGauge({percent}:{percent:number}) {
  const filled=Math.round(percent/100*22)
  return <div role="img" aria-label={`Verification coverage ${percent} percent`} className="relative mx-auto mt-3 w-full max-w-[260px]"><svg viewBox="0 0 220 130" className="w-full overflow-visible" aria-hidden="true">{Array.from({length:22},(_,index)=>{const angle=Math.PI+Math.PI*index/21;return <line key={index} x1={110+78*Math.cos(angle)} y1={106+78*Math.sin(angle)} x2={110+99*Math.cos(angle)} y2={106+99*Math.sin(angle)} stroke={index<filled?'#6366F1':'#E2E8F0'} strokeWidth="7" strokeLinecap="round"/>})}</svg><span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-3xl font-semibold tracking-tight">{percent}%</span></div>
}

function EligibilityBars({items,reduceMotion}:{items:Array<{label:string;value:number;detail:string;kind?:'blue'|'sky'|'pink'}>;reduceMotion:boolean}) {
  const max=Math.max(1,...items.map(item=>item.value))
  return <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{items.map((item,index)=><div key={item.label} title={item.detail} className="min-w-0"><div className="flex h-32 items-end justify-center rounded-2xl bg-slate-50 p-2"><motion.div initial={reduceMotion?false:{height:0}} animate={{height:`${Math.max(item.value?8:4,item.value/max*100)}%`}} transition={{duration:reduceMotion?0:.45,delay:reduceMotion?0:index*.04}} className={'w-8 rounded-full '+(item.kind==='sky'?'bg-sky-400':item.kind==='pink'?'bg-fuchsia-300':'bg-indigo-500')}/></div><p className="mt-2 min-h-8 text-center text-[11px] font-medium leading-4 text-slate-600">{item.label}</p><p className="text-center text-xs font-semibold tabular-nums">{number.format(item.value)}</p></div>)}</div>
}

function EligibilityPanel({ base, phases }: { base: string; phases:NonNullable<Event['phases']> }) {
  const [student, setStudent] = useState('')
  const [state,setState] = useState('MANUALLY_APPROVED')
  const [reason,setReason] = useState('')
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('ALL')
  const [page,setPage]=useState(1)
  const reduceMotion=useReducedMotion()
  const save = useSave(() => setReason(''))
  const roster=useM3<Page<EligibilityRecord>>(base+'/eligibility'+params({page,limit:100}))
  if(roster.isLoading)return <Loading/>
  if(roster.isError||!roster.data)return <ErrorState message={roster.error?.message??'Eligibility records are unavailable.'} retry={()=>void roster.refetch()}/>
  const records=roster.data.items
  const eligible=records.filter(item=>['ELIGIBLE','MANUALLY_APPROVED'].includes(item.state))
  const men=eligible.filter(item=>isMenCategory(item.student.accommodationCategory)).length
  const women=eligible.filter(item=>isWomenCategory(item.student.accommodationCategory)).length
  const pending=records.filter(item=>item.state==='PENDING_VERIFICATION').length
  const excluded=records.filter(item=>item.state==='EXCLUDED'||item.state==='INELIGIBLE').length
  const manual=records.filter(item=>item.manual||item.state==='MANUALLY_APPROVED').length
  const verified=eligible.filter(item=>item.student.verification==='VERIFIED').length
  const coverage=eligible.length?Math.round(verified/eligible.length*100):0
  const phaseOne=eligible.filter(item=>eligibilityPhase(item.student,phases)?.number===1).length
  const phaseTwo=eligible.filter(item=>eligibilityPhase(item.student,phases)?.number===2).length
  const matches=(item:EligibilityRecord)=>{
    const phase=eligibilityPhase(item.student,phases)
    const text=`${item.student.user.name} ${item.student.registrationNo} ${item.student.batch.name} ${item.student.batch.programme?.name??''}`.toLowerCase()
    if(query.trim()&&!text.includes(query.trim().toLowerCase()))return false
    if(filter==='PHASE_1'&&phase?.number!==1)return false
    if(filter==='PHASE_2'&&phase?.number!==2)return false
    if(filter==='MEN'&&!isMenCategory(item.student.accommodationCategory))return false
    if(filter==='WOMEN'&&!isWomenCategory(item.student.accommodationCategory))return false
    if(filter==='MANUAL'&&!(item.manual||item.state==='MANUALLY_APPROVED'))return false
    if(filter==='ELIGIBLE'&&!['ELIGIBLE','MANUALLY_APPROVED'].includes(item.state))return false
    return true
  }
  const filtered=records.filter(matches)
  const cohortLabels=new Map<string,{count:number;phase:NonNullable<Event['phases']>[number]|undefined}>()
  for(const item of eligible){const student=item.student;const phase=eligibilityPhase(student,phases);const label=`${student.batch.programme?.name??student.batch.name} ${student.specializationCode??''} Sem ${student.semester?.ordinal??'—'}`.trim();const current=cohortLabels.get(label)??{count:0,phase};current.count++;cohortLabels.set(label,current)}
  const cohortEntries=[...cohortLabels.entries()].slice(0,2)
  const barItems=[...cohortEntries.map(([label,value])=>({label,value:value.count,detail:`${value.phase?.name??'No phase match'} · ${value.phase?dateLabel(value.phase.accommodationStart)+' – '+dateLabel(value.phase.accommodationEnd):'No matching phase rule'}. Matched rule: ${label}`})),{label:'Men category',value:men,detail:`${men} eligible students in the Men accommodation category.`,kind:'blue' as const},{label:'Women category',value:women,detail:`${women} eligible students in the Women accommodation category.`,kind:'pink' as const}]
  const entrance=(delay:number)=>({initial:reduceMotion?false:{opacity:0,y:10},animate:{opacity:1,y:0},transition:reduceMotion?{duration:0}:{duration:.3,delay},whileHover:reduceMotion?undefined:{y:-2}})
  return <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
    <div className="flex flex-col gap-5 lg:col-span-8">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[{label:'Eligible students',value:eligible.length,detail:'Verified & approved',Icon:Users},{label:'Phase 1 cohort',value:phaseOne,detail:'BSc CSDA Sem 5 · 10–19 Dec',Icon:CalendarDays},{label:'Phase 2 cohort',value:phaseTwo,detail:'BS–MS AICS Sem 3 · 20–29 Dec',Icon:CalendarCheck},{label:'Category split',value:`${men} Men · ${women} Women`,detail:`${excluded} excluded · ${pending} pending`,Icon:ShieldCheck}].map((item,index)=><motion.article key={item.label} {...entrance(index*.04)} className="min-w-0 rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{item.label}</p><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><item.Icon size={17}/></span></div><p className="mt-4 truncate text-lg font-semibold tabular-nums">{item.value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{item.detail}</p></motion.article>)}
      </div>
      <motion.section {...entrance(.16)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Cohort & phase eligibility</h2><p className="mt-1 text-sm text-slate-500">Breakdown of eligible students by academic programme, phase, and hostel category</p></div><Link to={adminRoot+'/'+base.split('/').at(-1)+'/phases'} aria-label="Open phases" className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Total eligible</p><p className="mt-1 text-2xl font-semibold">{eligible.length} <span className="text-sm font-medium">Students</span></p><p className="mt-1 text-xs text-slate-600">{coverage}% verified profiles</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Manual overrides</p><p className="mt-1 text-2xl font-semibold">{manual} <span className="text-sm font-medium">Exceptions</span></p><p className="mt-1 text-xs text-slate-600">Rule-matched cohorts</p></div></div><EligibilityBars items={barItems} reduceMotion={!!reduceMotion}/></motion.section>
      <motion.section {...entrance(.24)} className="rounded-3xl border border-white/80 bg-white/75 p-4 backdrop-blur-md sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Eligible students</h2><p className="mt-1 text-sm text-slate-500">Search and review records for this immersion</p></div><label className="relative block min-w-52 flex-1 sm:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><Input value={query} onChange={event=>{setQuery(event.target.value);setPage(1)}} placeholder="Filter by name, roll number, or batch..." className="rounded-full border-slate-200 bg-white pl-9" aria-label="Filter eligible students"/></label></div><div className="mt-4 flex gap-2 overflow-x-auto pb-1">{[['ALL','All'],['PHASE_1','Phase 1'],['PHASE_2','Phase 2'],['MEN','MEN'],['WOMEN','WOMEN'],['MANUAL','Manually approved']].map(([value,label])=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>setFilter(value)} className={'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium '+(filter===value?'bg-slate-900 text-white':'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>{label}</button>)}</div><div className="mt-4 space-y-3">{filtered.map((item,index)=>{const matchedPhase=eligibilityPhase(item.student,phases);const name=item.student.user.name;const initials=name.split(/\s+/).map(part=>part[0]).slice(0,2).join('').toUpperCase();const programme=item.student.batch.programme?.name??'Programme';const semester=item.student.semester?.ordinal;const academic=`${programme}${item.student.specializationCode?' · '+item.student.specializationCode:''}${semester?' · Semester '+semester:''}`;const eligibleStatus=['ELIGIBLE','MANUALLY_APPROVED'].includes(item.state);return <motion.article key={item.studentId} {...entrance(index*.025)} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white/90 p-4 transition-colors hover:bg-white"><div className="flex min-w-52 flex-1 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full border border-indigo-100 bg-indigo-50 text-xs font-semibold text-indigo-700">{initials}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{item.student.registrationNo} · {name}</p><p className="mt-1 truncate text-xs text-slate-500">{item.student.batch.name} · {academic}</p></div></div><div className="min-w-48 flex-1"><div className="flex flex-wrap gap-1.5"><span className="rounded-full bg-slate-100 px-2.5 py-1 text-[10px] font-semibold text-slate-600">{human(item.student.accommodationCategory).toUpperCase()}</span>{matchedPhase?<span className="rounded-full bg-indigo-50 px-2.5 py-1 text-[10px] font-semibold text-indigo-700">{matchedPhase.name} · {matchedPhase.number===1?'10–19':'20–29'} Dec</span>:<span className="rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-semibold text-amber-800">No phase match</span>}</div><p className="mt-1.5 text-xs leading-5 text-slate-500">{item.reason||`${item.student.verification==='VERIFIED'?'Verified':'Academic review'} ${item.student.user.isDemo?'synthetic ':''}${programme} ${item.student.specializationCode??''} Semester ${semester??'—'} student`}</p></div><div className="flex items-center gap-2"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold '+(eligibleStatus?'bg-emerald-50 text-emerald-700':'bg-amber-50 text-amber-800')}>{eligibleStatus?'Eligible':human(item.state)}</span><Button type="button" variant="outline" className="rounded-full" onClick={()=>setStudent(item.studentId)}>Edit status</Button></div></motion.article>})}{!filtered.length&&<Nothing text={records.length?'No eligibility records match these filters.':'No eligibility records have been created for this immersion yet.'}/>}</div>{roster.data.total>roster.data.limit&&<div className="mt-4"><Pager {...roster.data} onChange={setPage}/></div>}</motion.section>
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4"><motion.section {...entrance(.2)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div><h2 className="text-lg font-semibold">Add or override eligibility</h2><p className="mt-1 text-sm text-slate-500">Grant manual approval, exclude, or hold a student record</p></div><div className="mt-5 space-y-3"><StudentSelect value={student} onChange={setStudent}/><Field label="Eligibility state"><select className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm" value={state} onChange={event=>setState(event.target.value)}>{['MANUALLY_APPROVED','EXCLUDED','PENDING_VERIFICATION','INELIGIBLE'].map(value=><option key={value} value={value}>{human(value)}</option>)}</select></Field><Field label="Reason"><Input required minLength={1} maxLength={500} value={reason} onChange={event=>setReason(event.target.value)} placeholder="Add a reason for the audit record" className="rounded-xl border-slate-200 bg-slate-50/60"/></Field><Button className="w-full rounded-full bg-slate-900 py-3 text-sm font-medium hover:bg-slate-800" type="button" disabled={!student||!reason.trim()||save.isPending} onClick={()=>save.mutate({path:base+'/eligibility/'+student,method:'PUT',data:{state,reason}})}>{save.isPending?'Saving…':'Save eligibility exception'}</Button>{save.error&&<ErrorState message={save.error.message} />}{save.isSuccess&&<p role="status" className="text-sm text-emerald-700">Eligibility exception saved.</p>}</div></motion.section>
      <motion.section {...entrance(.28)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Verification coverage</h2><p className="mt-1 text-sm text-slate-500">Eligible records ready for room booking</p></div><Link to={adminRoot+'/'+base.split('/').at(-1)+'/attendance'} aria-label="Open attendance" className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div><EligibilityCoverageGauge percent={coverage}/><p className="mt-2 text-center text-xs text-slate-500">{verified} / {eligible.length} eligible verified</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Pending review</p><p className="mt-1 text-sm font-semibold">{pending}</p></div><div><p className="text-xs text-slate-500">Excluded</p><p className="mt-1 text-sm font-semibold">{excluded}</p></div></div></motion.section></aside>
  </div>
}

export function AttendanceFields({ value, setValue, zone }: { value: Registration; setValue: (next: Registration) => void; zone: string }) {
  const [error, setError] = useState('')
  const patch = (data: Partial<Registration>) => setValue({ ...value, ...data })
  return <div className="space-y-3">
    <Field label="Attendance response"><select className={selectClass} value={value.attendance} onChange={event => {
      const attendance = event.target.value
      setValue(attendance === 'ATTENDING' ? { ...value, attendance } : { attendance, accommodation: false, arrival: null, departure: null, request: null })
    }}>{['UNDECIDED','ATTENDING','NOT_ATTENDING'].map(state => <option key={state} value={state}>{human(state)}</option>)}</select></Field>
    {value.attendance === 'ATTENDING' && <>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value.accommodation} onChange={event => patch({ accommodation: event.target.checked })} /> I need hostel accommodation</label>
      <div className="grid gap-3 sm:grid-cols-2">{([['arrival','Estimated arrival'],['departure','Estimated departure']] as const).map(([key,label]) =>
        <Field key={key} label={label} hint={'Optional · ' + zone}><Input type="datetime-local" defaultValue={localInput(value[key],zone)} onBlur={event => {
          try { patch({ [key]: fromLocal(event.target.value,zone) ?? null }); setError('') } catch (error) { setError((error as Error).message) }
        }} /></Field>)}</div>
      <Field label="Accommodation request" hint="Optional. Keep requests brief and avoid sensitive information."><textarea className={textareaClass}
        maxLength={500} value={value.request ?? ''} onChange={event => patch({ request: event.target.value })} /></Field>
    </>}
    {error && <ErrorState message={error} />}
  </div>
}
export const blankRegistration: Registration = { attendance: 'UNDECIDED', accommodation: false, arrival: null, departure: null, request: null }

type AttendanceRecord=Registration & {studentId:string;student:Student & {specializationCode?:string|null}}
function AttendanceCoverageGauge({percent}:{percent:number}) {
  const filled=Math.round(percent/100*22)
  return <div role="img" aria-label={`Attendance response coverage ${percent} percent`} className="relative mx-auto mt-3 w-full max-w-[260px]"><svg viewBox="0 0 220 130" className="w-full overflow-visible" aria-hidden="true">{Array.from({length:22},(_,index)=>{const angle=Math.PI+Math.PI*index/21;return <line key={index} x1={110+78*Math.cos(angle)} y1={106+78*Math.sin(angle)} x2={110+99*Math.cos(angle)} y2={106+99*Math.sin(angle)} stroke={index<filled?'#6366F1':'#E2E8F0'} strokeWidth="7" strokeLinecap="round"/>})}</svg><span className="absolute bottom-0 left-1/2 -translate-x-1/2 text-3xl font-semibold tracking-tight">{percent}%</span></div>
}
function AttendanceBars({items,reduceMotion}:{items:Array<{label:string;value:number;detail:string;kind?:'sky'|'rose'}>;reduceMotion:boolean}) {
  const max=Math.max(1,...items.map(item=>item.value))
  return <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">{items.map((item,index)=><div key={item.label} title={item.detail} className="min-w-0"><div className="flex h-32 items-end justify-center rounded-2xl bg-slate-50 p-2"><motion.div initial={reduceMotion?false:{height:0}} animate={{height:`${Math.max(item.value?8:4,item.value/max*100)}%`}} transition={{duration:reduceMotion?0:.45,delay:reduceMotion?0:index*.035}} className={'w-8 rounded-full '+(item.kind==='sky'?'bg-sky-400':item.kind==='rose'?'bg-rose-300':'bg-indigo-500')}/></div><p className="mt-2 min-h-8 text-center text-[11px] font-medium leading-4 text-slate-600">{item.label}</p><p className="text-center text-xs font-semibold tabular-nums">{number.format(item.value)}</p></div>)}</div>
}
function AttendancePanel({ base, event, phases }: { base: string; event: Event; phases:NonNullable<Event['phases']> }) {
  const [student,setStudent] = useState('')
  const [reason,setReason] = useState('')
  const [response,setResponse] = useState<Registration>(blankRegistration)
  const [query,setQuery]=useState('')
  const [filter,setFilter]=useState('ALL')
  const [page,setPage]=useState(1)
  const reduceMotion=useReducedMotion()
  const save = useSave(() => setReason(''))
  const roster=useM3<Page<AttendanceRecord>>(base+'/attendance'+params({page,limit:100}))
  if(roster.isLoading)return <Loading/>
  if(roster.isError||!roster.data)return <ErrorState message={roster.error?.message??'Attendance records are unavailable.'} retry={()=>void roster.refetch()}/>
  const records=roster.data.items
  const attending=records.filter(item=>item.attendance==='ATTENDING').length
  const needsBed=records.filter(item=>item.attendance==='ATTENDING'&&item.accommodation).length
  const dayScholars=records.filter(item=>item.attendance==='ATTENDING'&&!item.accommodation).length
  const notAttending=records.filter(item=>item.attendance==='NOT_ATTENDING').length
  const undecided=records.filter(item=>item.attendance==='UNDECIDED').length
  const requests=records.filter(item=>!!item.request?.trim()).length
  const customTimes=records.filter(item=>!!item.arrival||!!item.departure).length
  const eligible=phases.reduce((sum,phase)=>sum+(phase.summary?.eligible??0),0)||records.length
  const responseRate=eligible?Math.min(100,Math.round(records.length/eligible*100)):0
  const phaseOneDemand=records.filter(item=>item.attendance==='ATTENDING'&&item.accommodation&&eligibilityPhase(item.student,phases)?.number===1).length
  const phaseTwoDemand=records.filter(item=>item.attendance==='ATTENDING'&&item.accommodation&&eligibilityPhase(item.student,phases)?.number===2).length
  const matches=(item:AttendanceRecord)=>{
    const name=item.student.user.name
    const text=`${name} ${item.student.registrationNo} ${item.student.batch.name}`.toLowerCase()
    if(query.trim()&&!text.includes(query.trim().toLowerCase()))return false
    if(filter==='ATTENDING'&&item.attendance!=='ATTENDING')return false
    if(filter==='NEEDS_BED'&&!(item.attendance==='ATTENDING'&&item.accommodation))return false
    if(filter==='NOT_ATTENDING'&&item.attendance!=='NOT_ATTENDING')return false
    if(filter==='UNDECIDED'&&item.attendance!=='UNDECIDED')return false
    if(filter==='REQUEST'&&!item.request?.trim())return false
    return true
  }
  const filtered=records.filter(matches)
  const bars=[
    {label:'Eligible',value:eligible,detail:`${eligible} phase-matched students across the configured phases.`},
    {label:'Attending',value:attending,detail:`${attending} students confirmed attendance.`},
    {label:'Needs bed',value:needsBed,detail:`${needsBed} attending students requested a hostel bed.`},
    {label:'Phase 1 demand',value:phaseOneDemand,detail:`${phaseOneDemand} beds requested for Phase 1 (${phases.find(item=>item.number===1)?dateLabel(phases.find(item=>item.number===1)!.accommodationStart)+' – '+dateLabel(phases.find(item=>item.number===1)!.accommodationEnd):'dates not configured'}).`},
    {label:'Phase 2 demand',value:phaseTwoDemand,detail:`${phaseTwoDemand} beds requested for Phase 2 (${phases.find(item=>item.number===2)?dateLabel(phases.find(item=>item.number===2)!.accommodationStart)+' – '+dateLabel(phases.find(item=>item.number===2)!.accommodationEnd):'dates not configured'}).`,kind:'sky' as const},
    {label:'Declined',value:notAttending,detail:`${notAttending} students declined attendance.`,kind:'rose' as const},
  ]
  const entrance=(delay:number)=>({initial:reduceMotion?false:{opacity:0,y:10},animate:{opacity:1,y:0},transition:reduceMotion?{duration:0}:{duration:.3,delay},whileHover:reduceMotion?undefined:{y:-2}})
  function selectStudent(id:string){setStudent(id);const item=records.find(record=>record.studentId===id);setResponse(item?{attendance:item.attendance,accommodation:item.accommodation,arrival:item.arrival,departure:item.departure,request:item.request}:blankRegistration)}
  return <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
    <div className="flex flex-col gap-5 lg:col-span-8">
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {[{label:'Attending',value:attending,detail:`${eligible?Math.round(attending/eligible*100):0}% of eligible cohort`,Icon:UserCheck},{label:'Needs hostel bed',value:needsBed,detail:`${dayScholars} day scholars`,Icon:BedDouble},{label:'Not attending / undecided',value:`${notAttending} / ${undecided}`,detail:`${notAttending} declined · ${undecided} pending`,Icon:UserX},{label:'Special requests',value:requests,detail:`${customTimes} custom arrival/departure`,Icon:MessageSquareWarning}].map((item,index)=><motion.article key={item.label} {...entrance(index*.04)} className="min-w-0 rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{item.label}</p><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-600"><item.Icon size={17}/></span></div><p className="mt-4 truncate text-lg font-semibold tabular-nums">{item.value}</p><p className="mt-1 text-xs leading-5 text-slate-500">{item.detail}</p></motion.article>)}
      </div>
      <motion.section {...entrance(.16)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Attendance & accommodation demand</h2><p className="mt-1 text-sm text-slate-500">Confirmed responses vs. hostel bed requirements across phases</p></div><Link to={adminRoot+'/'+base.split('/').at(-1)+'/allocation'} aria-label="Open hostel allocation" className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div><div className="mt-5 grid gap-3 sm:grid-cols-2"><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Confirmed attending</p><p className="mt-1 text-2xl font-semibold">{attending} <span className="text-sm font-medium">Students</span></p><p className="mt-1 text-xs text-slate-600">{responseRate}% response rate across eligible phases</p></div><div className="rounded-2xl bg-slate-50 p-4"><p className="text-xs font-medium text-slate-500">Beds requested</p><p className="mt-1 text-2xl font-semibold">{needsBed} <span className="text-sm font-medium">Beds</span></p><p className="mt-1 text-xs text-slate-600">Phase 1: {phaseOneDemand} · Phase 2: {phaseTwoDemand}</p></div></div><AttendanceBars items={bars} reduceMotion={!!reduceMotion}/></motion.section>
      <motion.section {...entrance(.24)} className="rounded-3xl border border-white/80 bg-white/75 p-4 backdrop-blur-md sm:p-5"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-semibold">Attendance responses</h2><p className="mt-1 text-sm text-slate-500">Search and review student responses for this immersion</p></div><label className="relative block min-w-52 flex-1 sm:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"/><Input value={query} onChange={event=>{setQuery(event.target.value);setPage(1)}} placeholder="Search student name or roll number..." className="rounded-full border-slate-200 bg-white pl-9" aria-label="Search attendance responses"/></label></div><div className="mt-4 flex gap-2 overflow-x-auto pb-1">{[['ALL','All'],['ATTENDING','Attending'],['NEEDS_BED','Needs Bed'],['NOT_ATTENDING','Not Attending'],['UNDECIDED','Undecided'],['REQUEST','Has Request']].map(([value,label])=><button key={value} type="button" aria-pressed={filter===value} onClick={()=>{setFilter(value);setPage(1)}} className={'shrink-0 rounded-full px-3 py-1.5 text-xs font-medium '+(filter===value?'bg-slate-900 text-white':'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50')}>{label}</button>)}</div><div className="mt-4 space-y-3">{filtered.map((item,index)=>{const phase=eligibilityPhase(item.student,phases);const name=item.student.user.name;const initials=name.split(/\s+/).map(part=>part[0]).slice(0,2).join('').toUpperCase();const statusClass=item.attendance==='ATTENDING'?'bg-emerald-50 text-emerald-700':item.attendance==='NOT_ATTENDING'?'bg-rose-50 text-rose-700':'bg-amber-50 text-amber-800';return <motion.article key={item.studentId} {...entrance(index*.025)} className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-100 bg-white/90 p-4 transition-colors hover:bg-white"><div className="flex min-w-48 flex-1 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-full border border-indigo-100 bg-indigo-50 text-xs font-semibold text-indigo-700">{initials}</span><div className="min-w-0"><p className="truncate text-sm font-semibold">{item.student.registrationNo} · {name}</p><p className="mt-1 text-xs text-slate-500">{phase?`${phase.name} · ${phase.number===1?'10–19':'20–29'} Dec`:'No phase match'}</p></div></div><div className="min-w-48 flex-1"><span className={'inline-flex rounded-full px-2.5 py-1 text-[10px] font-semibold '+(item.accommodation?'bg-indigo-50 text-indigo-700':'bg-slate-100 text-slate-600')}>Needs bed: {item.accommodation?'Yes':'No'}</span><p className="mt-1.5 text-xs leading-5 text-slate-600">{item.arrival||item.departure?`${item.arrival?time(item.arrival,event.timezone):'Standard arrival'} · ${item.departure?time(item.departure,event.timezone):'Standard departure'}`:'Standard phase window'}</p>{item.request&&<p className="mt-1 max-w-lg truncate text-xs text-slate-500" title={item.request}>Request · {item.request}</p>}</div><div className="flex items-center gap-2"><span className={'rounded-full px-2.5 py-1 text-xs font-semibold '+statusClass}>{human(item.attendance)}</span><Button type="button" variant="outline" className="rounded-full" onClick={()=>selectStudent(item.studentId)}>Override</Button></div></motion.article>})}{!filtered.length&&<Nothing text={records.length?'No responses match these filters.':'No attendance responses have been received yet.'}/>}</div>{roster.data.total>roster.data.limit&&<div className="mt-4"><Pager {...roster.data} onChange={setPage}/></div>}</motion.section>
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4"><motion.section {...entrance(.2)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div><h2 className="text-lg font-semibold">Record attendance exception</h2><p className="mt-1 text-sm text-slate-500">Manually update a student's attendance status with an audit reason</p></div><div className="mt-5 space-y-3"><StudentSelect value={student} onChange={selectStudent}/><AttendanceFields key={student} value={response} setValue={setResponse} zone={event.timezone}/><Field label="Override reason"><Input required minLength={1} maxLength={500} className="rounded-xl border-slate-200 bg-slate-50/60" value={reason} onChange={event=>setReason(event.target.value)} placeholder="Required audit note"/></Field><Button className="w-full rounded-full bg-slate-900 py-3 text-sm font-medium hover:bg-slate-800" type="button" disabled={!student||!reason.trim()||save.isPending} onClick={()=>save.mutate({path:base+'/attendance/'+student,method:'PUT',data:{reason,response}})}>{save.isPending?'Saving…':'Save attendance exception'}</Button>{save.error&&<ErrorState message={save.error.message} />}{save.isSuccess&&<p role="status" className="text-sm text-emerald-700">Attendance response saved.</p>}</div></motion.section>
      <motion.section {...entrance(.28)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Response coverage</h2><p className="mt-1 text-sm text-slate-500">Eligible students with confirmed attendance</p></div><Link to={adminRoot+'/'+base.split('/').at(-1)+'/capacity'} aria-label="Open capacity analysis" className="grid size-9 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-600 hover:bg-slate-100"><ArrowUpRight size={17}/></Link></div><AttendanceCoverageGauge percent={eligible?Math.min(100,Math.round(attending/eligible*100)):0}/><p className="mt-2 text-center text-xs text-slate-500">{attending} / {eligible} eligible attending</p><div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Needs bed</p><p className="mt-1 text-sm font-semibold">{needsBed} ({eligible?Math.round(needsBed/eligible*100):0}%)</p></div><div><p className="text-xs text-slate-500">Declined</p><p className="mt-1 text-sm font-semibold">{notAttending}</p></div></div></motion.section></aside>
  </div>
}

type Allocation = { id: string; category: string; pool: string; bed: { label: string; room: { number: string; floor: { label: string; block?: { name: string }; hostel: { name: string } } } } }
function AllocationPanel({ base }: { base: string }) {
  const [selected,setSelected] = useState<Allocation>()
  const [pool,setPool] = useState('GENERAL')
  const [reason,setReason] = useState('')
  const save = useSave(() => { setSelected(undefined); setReason('') })
  return <>
    <p className="text-sm text-slate-600">Bed assignments are exclusive for the published accommodation dates. General capacity describes a future booking pool.</p>
    {selected && <Card className="space-y-3 p-4"><h2 className="font-semibold">Change the pool for bed {selected.bed.label}</h2>
      <Field label="Inventory pool"><select className={selectClass} value={pool} onChange={event => setPool(event.target.value)}>{pools.map(value => <option key={value} value={value}>{human(value)}</option>)}</select></Field>
      <Field label="Reason"><Input value={reason} onChange={event => setReason(event.target.value)} /></Field>
      <Button type="button" disabled={!reason.trim() || save.isPending} onClick={() => save.mutate({ path: base + '/allocations/' + selected.id + '/pool', method: 'PATCH', data: { pool, reason } })}>Confirm pool change</Button>
      <Button variant="ghost" type="button" onClick={() => setSelected(undefined)}>Cancel</Button>{save.error && <ErrorState message={save.error.message} />}
    </Card>}
    <PageTable<Allocation> path={base + '/allocations'} keyFor={item => item.id} columns={['Hostel','Block / floor','Room','Bed','Category','Pool','Action']} cells={item => [item.bed.room.floor.hostel.name,[item.bed.room.floor.block?.name,item.bed.room.floor.label].filter(Boolean).join(' / '),
      item.bed.room.number,item.bed.label,item.category,human(item.pool),<Button type="button" variant="ghost" onClick={() => { setSelected(item); setPool(item.pool) }}>Change pool</Button>]} empty="No beds have been released." />
  </>
}

function PolicyPanel({ base, settings }: { base: string; settings: Policy }) {
  const [policy,setPolicy] = useState(settings)
  const save = useSave()
  return <Card className="space-y-4 p-5"><p className="text-sm text-slate-600">These rules are stored for future reservations. Booking transactions are coming in Milestone 4.</p>
    <PolicyFields value={policy} onChange={setPolicy} /><Button type="button" disabled={save.isPending} onClick={() => save.mutate({ path: base + '/policy', method: 'PUT', data: policy })}>Save booking policy</Button>
    {save.error && <ErrorState message={save.error.message} />}{save.isSuccess && <p role="status" className="text-sm text-slate-700">Booking policy saved.</p>}</Card>
}

function SchedulePanel({ event, base }: { event: Event; base: string }) {
  const [target,setTarget] = useState('ALL')
  const [batch,setBatch] = useState('')
  const [student,setStudent] = useState('')
  const [members,setMembers] = useState<string[]>([])
  const [error,setError] = useState('')
  const save = useSave()
  function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault()
    const fields = new FormData(form.currentTarget)
    try {
      setError('')
      const value = (name: string) => String(fields.get(name) ?? '').trim()
      if ((target === 'BATCH' && !batch) || (target === 'STUDENT' && !student) || (target === 'GROUP' && !members.length)) throw new Error('Select the window recipients.')
      save.mutate({ path: base + '/windows', method: 'POST', data: {
        startsAt: fromLocal(value('start'),event.timezone), endsAt: fromLocal(value('end'),event.timezone), reason: value('reason') || undefined,
        batchId: target === 'BATCH' ? batch : undefined, studentId: target === 'STUDENT' ? student : undefined,
        studentIds: target === 'GROUP' ? members : undefined, groupKey: target === 'GROUP' ? value('group') : undefined,
      } })
    } catch (error) { setError((error as Error).message) }
  }
  return <>
    <dl className="grid gap-4 rounded-xl border border-border bg-white p-4 sm:grid-cols-2 xl:grid-cols-4">{[
      ['Accommodation begins',event.accommodationStart],['Accommodation ends',event.accommodationEnd],['Registration deadline',event.registrationDeadline],
      ['Booking opens',event.bookingOpen],['Booking closes',event.bookingClose],['Check-in opens',event.checkInOpen],['Check-in closes',event.checkInClose],
    ].map(([label,value]) => <div key={label}><dt className="text-xs font-semibold text-slate-600">{label}</dt><dd className="mt-1 text-sm">{time(value,event.timezone)}</dd></div>)}</dl>
    {event.releasedAt && <details className="rounded-xl border border-border bg-white p-4"><summary className="cursor-pointer font-semibold">Add booking window</summary>
      <form className="mt-4 space-y-3" onSubmit={submit}><div className="grid gap-3 sm:grid-cols-2">
        <Field label="Recipients"><select className={selectClass} value={target} onChange={event => setTarget(event.target.value)}>{['ALL','BATCH','GROUP','STUDENT'].map(value => <option key={value} value={value}>{human(value)}</option>)}</select></Field>
        <Field label="Window starts"><Input type="datetime-local" name="start" required /></Field><Field label="Window ends"><Input type="datetime-local" name="end" required /></Field>
        <Field label="Reason"><Input name="reason" required={target === 'STUDENT'} /></Field>
        {target === 'BATCH' && <AcademicSelect resource="batches" label="Target batch" value={batch} onChange={setBatch} />}
        {(target === 'STUDENT' || target === 'GROUP') && <StudentSelect value={student} onChange={setStudent} />}
        {target === 'GROUP' && <><Field label="Group name"><Input name="group" required /></Field><Button type="button" variant="outline" disabled={!student || members.includes(student)} onClick={() => setMembers([...members,student])}>Add selected student · {members.length} members</Button></>}
      </div><p className="text-xs text-slate-600">Times use {event.timezone}. Windows affect the published schedule for their recipients.</p>
        <Button type="submit" disabled={save.isPending}>Save booking window</Button></form></details>}
    {(error || save.error) && <ErrorState message={error || save.error?.message || 'Could not save the window.'} />}
    <PageTable<{ id: string; startsAt: string; endsAt: string; batchId?: string; studentId?: string; groupKey?: string }>
      path={base + '/windows'} keyFor={item => item.id} columns={['Recipients','Start','End','Phase','Action']} cells={item => [
        item.groupKey || (item.studentId ? 'Student exception' : item.batchId ? 'Batch' : 'Entire immersion'),time(item.startsAt,event.timezone),time(item.endsAt,event.timezone),
        <Phase value={Date.parse(item.endsAt) <= Date.now() ? 'CLOSED' : Date.parse(item.startsAt) > Date.now() ? 'UPCOMING' : 'ACTIVE'} />,
        <Modal title="Remove booking window?" description="Affected students will receive a schedule update." trigger={<Button type="button" variant="ghost">Remove</Button>}><Button type="button" onClick={() => save.mutate({ path: base + '/windows/' + item.id, method: 'DELETE' })}>Confirm removal</Button></Modal>,
      ]} empty="Students use the general booking schedule until a separate window is set." />
  </>
}

function AnnouncementPanel({ event, base }: { event: Event; base: string }) {
  const [draft,setDraft] = useState<Partial<Announcement>>({})
  const [error,setError] = useState('')
  const save = useSave(() => setDraft({}))
  function submit(form: FormEvent<HTMLFormElement>) {
    form.preventDefault()
    try {
      setError('')
      save.mutate({ path: base + '/announcements' + (draft.id ? '/' + draft.id : ''), method: draft.id ? 'PATCH' : 'POST', data: {
        title: draft.title, body: draft.body, batchId: draft.batchId || null, priority: draft.priority ?? 0, status: draft.status ?? 'DRAFT',
        publishAt: draft.publishAt ? fromLocal(draft.publishAt,event.timezone) : undefined,
      } })
    } catch (error) { setError((error as Error).message) }
  }
  return <>
    <form onSubmit={submit} className="space-y-4 rounded-xl border border-border bg-white p-5">
      <h2 className="font-semibold">{draft.id ? 'Edit announcement' : 'New announcement'}</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Title"><Input required value={draft.title ?? ''} onChange={event => setDraft({ ...draft, title: event.target.value })} /></Field>
        <AcademicSelect resource="batches" label="Target batch" optional="All eligible students" value={draft.batchId ?? ''} onChange={value => setDraft({ ...draft, batchId: value })} />
        <Field label="Priority"><select className={selectClass} value={draft.priority ?? 0} onChange={event => setDraft({ ...draft, priority: Number(event.target.value) })}><option value="0">Standard</option><option value="1">Important</option><option value="3">Urgent</option></select></Field>
        <Field label="Announcement status"><select className={selectClass} value={draft.status ?? 'DRAFT'} onChange={event => setDraft({ ...draft, status: event.target.value })}>
          {['DRAFT','PUBLISHED','SCHEDULED','ARCHIVED'].map(value => <option key={value} value={value}>{human(value)}</option>)}</select></Field>
        {draft.status === 'SCHEDULED' && <Field label="Publish at"><Input type="datetime-local" required value={draft.publishAt ?? ''} onChange={event => setDraft({ ...draft, publishAt: event.target.value })} /></Field>}
      </div>
      <Field label="Message"><textarea required value={draft.body ?? ''} onChange={event => setDraft({ ...draft, body: event.target.value })} className={textareaClass} /></Field>
      <Button type="submit" disabled={save.isPending}>Save announcement</Button>
      {(error || save.error) && <ErrorState message={error || save.error?.message || 'Could not save announcement.'} />}
    </form>
    <PageTable<Announcement> path={base + '/announcements'} keyFor={item => item.id} columns={['Announcement','Status','Publish time','Action']}
      cells={item => [item.title,<Phase value={item.status ?? 'DRAFT'} />,time(item.publishAt,event.timezone),<Button type="button" variant="ghost" onClick={() => setDraft({ ...item, publishAt: localInput(item.publishAt,event.timezone) })}>Edit</Button>]} empty="No announcements have been created." />
  </>
}

export function StaffDetail({ id }: { id: string }) {
  return <Data<{ event: Event; capacity: Capacity[]; arrivals: Array<{ arrival: string | null; _count: number }>; announcements: Announcement[] }> path={'/staff/events/' + id} render={data => <>
    <Heading title={data.event.name} detail={data.event.location} back="/staff/immersions" actions={<Phase value={data.event.status} />} />
    <Card className="space-y-2 p-5"><h2 className="font-semibold">Campus instructions</h2><p className="whitespace-pre-wrap text-sm">{data.event.instructions || 'No campus instructions have been supplied.'}</p><p className="text-sm">{data.event.emergencyContact}</p></Card>
    <h2 className="font-semibold">Assigned hostel capacity</h2><CapacityTable rows={data.capacity} />
    <h2 className="font-semibold">Expected arrivals by accommodation category</h2>
    <p className="text-sm text-slate-600">These counts cover attendance responses in categories supported by your hostel. Individual hostel assignments will be available after reservations are implemented.</p>
    {data.arrivals.length ? <Table columns={['Estimated arrival','Responses']}>{data.arrivals.map(row => <tr key={row.arrival ?? 'unknown'}><td>{time(row.arrival,data.event.timezone)}</td><td>{row._count}</td></tr>)}</Table> : <Nothing text="No estimated arrivals have been submitted." />}
    <h2 className="font-semibold">Announcements</h2><Announcements records={data.announcements} />
  </>} />
}



