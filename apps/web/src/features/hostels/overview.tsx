import { useState } from 'react'
import { Link } from 'react-router-dom'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, BedDouble, Building2, CheckCircle2, DoorOpen, Layers, Plus, Wrench } from 'lucide-react'
import { Badge, Input } from '@/components/ui/surfaces'
import { count, Heading, itemName, Menu, Nothing, Pager, params, Result, selectClass, Status, type Institute, type Item, type Page, type Stats } from './inventory'

const number = count
const audienceLabel = (value: string) => value.toLowerCase().replace(/^./, initial => initial.toUpperCase())

export function Analytics({ hostelId, instituteId }: { hostelId?: string; instituteId?: string }) {
  return <Result<Stats> path={'/stats' + params({ hostelId, instituteId })}>{data => <div className="space-y-5">
    <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
      <Metric title="Physical beds" value={data.totals.physicalBeds} subtitle="Permanent inventory" icon={BedDouble} tint="bg-indigo-50 text-indigo-700" />
      <Metric title="Operational" value={data.totals.operationalBeds} subtitle="Ready for allocation review" icon={CheckCircle2} tint="bg-emerald-50 text-emerald-700" />
      <Metric title="Rooms" value={data.totals.rooms} subtitle="Across selected scope" icon={DoorOpen} tint="bg-sky-50 text-sky-700" />
      <Metric title="Maintenance" value={data.totals.maintenanceBeds} subtitle="Beds currently under maintenance" icon={Wrench} tint="bg-amber-50 text-amber-700" />
    </div>
    <div className="grid gap-5 lg:grid-cols-12">
      <CapacityChart hostels={data.hostels} className="lg:col-span-8" />
      <RoomMix capacities={data.capacities} className="lg:col-span-4" />
    </div>
  </div>}</Result>
}

export function InstituteSelect({ value, onChange, all = false }: { value: string; onChange: (value: string) => void; all?: boolean }) {
  return <Result<Institute[]> path="/institutes">{items => <label className="block min-w-40">
    <span className="sr-only">Institute</span>
    <select aria-label="Institute" className={`${selectClass} min-h-9 rounded-xl border-slate-200 px-3 py-1.5 text-sm`} value={value} onChange={event => onChange(event.target.value)}>
      <option value="">{all ? 'All institutes' : 'Select institute'}</option>
      {items.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </label>}</Result>
}

export function HostelIndex() {
  const [instituteId, setInstitute] = useState('')
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState('')
  const [sort, setSort] = useState('name')
  const [page, setPage] = useState(1)
  const reduceMotion = useReducedMotion()
  const entrance = (index: number) => reduceMotion ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: .28, delay: index * .045 } }
  return <div className="space-y-5">
    <Heading title="Hostel inventory" description="Manage hostel records, physical capacity and operational restrictions."
      actions={<Link to="new" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white transition-colors hover:bg-slate-800"><Plus size={16} aria-hidden="true" />New hostel</Link>} />
    <Menu />
    <div className="flex flex-wrap items-center gap-2.5 rounded-2xl border border-white bg-white/85 p-2.5">
      <InstituteSelect value={instituteId} all onChange={value => { setInstitute(value); setPage(1) }} />
      <label className="min-w-44 flex-1"><span className="sr-only">Search hostels</span><Input aria-label="Search hostels" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} placeholder="Search hostels or codes" className="min-h-9 rounded-xl border-slate-200" /></label>
      <label><span className="sr-only">Saved status</span><select aria-label="Saved status" className={`${selectClass} min-h-9 w-auto min-w-36 rounded-xl border-slate-200 py-1.5`} value={status} onChange={event => { setStatus(event.target.value); setPage(1) }}>
        <option value="">All statuses</option><option value="ACTIVE">Operational</option><option value="TEMPORARILY_CLOSED">Temporarily closed</option><option value="MAINTENANCE">Maintenance</option><option value="ARCHIVED">Archived</option>
      </select></label>
      <label><span className="sr-only">Sort hostels</span><select aria-label="Sort hostels" className={`${selectClass} min-h-9 w-auto min-w-32 rounded-xl border-slate-200 py-1.5`} value={sort} onChange={event => { setSort(event.target.value); setPage(1) }}>
        <option value="name">Sort: Name</option><option value="newest">Newest first</option><option value="oldest">Oldest first</option>
      </select></label>
    </div>

    <Result<Stats> path={'/stats' + params({ instituteId })}>{data => {
      const roomsMix = data.capacities.map(row => `${number.format(row.count)} ${row.capacity}-bed`).join(' · ') || 'No rooms recorded'
      const activeCategories = new Map<string, number>()
      for (const hostel of data.hostels.filter(item => item.status === 'ACTIVE')) activeCategories.set(hostel.audience, (activeCategories.get(hostel.audience) ?? 0) + 1)
      const metrics = [
        { title: 'Active hostels', value: data.totals.activeHostels, subtitle: [...activeCategories].map(([audience, value]) => `${number.format(value)} ${audienceLabel(audience)}`).join(' · ') || 'No hostels configured', icon: Building2, tint: 'bg-indigo-50 text-indigo-700' },
        { title: 'Blocks & floors', value: `${number.format(data.totals.blocks)} / ${number.format(data.totals.floors)}`, subtitle: `${number.format(data.totals.blocks)} blocks · ${number.format(data.totals.floors)} floors`, icon: Layers, tint: 'bg-sky-50 text-sky-700' },
        { title: 'Total rooms', value: data.totals.rooms, subtitle: roomsMix, icon: DoorOpen, tint: 'bg-violet-50 text-violet-700' },
        { title: 'Physical beds', value: data.totals.physicalBeds, subtitle: `${number.format(data.totals.operationalBeds)} operational`, icon: BedDouble, tint: 'bg-emerald-50 text-emerald-700' },
      ]
      return <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-5 lg:col-span-8">
          <section aria-label="Hostel inventory metrics" className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            {metrics.map(({ title, value, subtitle, icon: Icon, tint }, index) => <motion.article key={title} {...entrance(index)} className="rounded-3xl border border-white bg-white/95 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
              <div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{title}</p><span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tint}`}><Icon size={17} aria-hidden="true" /></span></div>
              <p className="mt-4 break-words text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{typeof value === 'number' ? number.format(value) : value}</p><p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{subtitle}</p>
            </motion.article>)}
          </section>

          <CapacityChart hostels={data.hostels} className="rounded-3xl" />

          <motion.section {...entrance(5)} className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-base font-semibold">Hostel directory</h2><p className="mt-1 text-sm text-slate-500">Physical inventory and operating status by hostel</p></div><span className="text-xs text-slate-500">{number.format(data.hostels.length)} in scope</span></div>
            <Result<Page<Item>> path={'/hostels' + params({ instituteId, q: search, status, sort, page, limit: 12 })}>{hostels => <>
              {hostels.items.length ? <div className="mt-4 space-y-2">{hostels.items.map((item, index) => {
                const stats = data.hostels.find(hostel => hostel.id === item.id)
                return <motion.article key={item.id} {...entrance(index + 6)} className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4 transition-colors hover:bg-white">
                  <div className="flex min-w-0 items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-50 text-indigo-700"><Building2 size={18} aria-hidden="true" /></span><div className="min-w-0"><h3 className="truncate font-semibold"><Link to={item.id} className="hover:text-blue-700">{itemName(item)}</Link></h3><p className="mt-0.5 truncate text-xs text-slate-500">{item.code} · {audienceLabel(item.audience ?? 'Unspecified')}</p></div></div>
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-2 sm:ml-auto"><span className="text-sm tabular-nums text-slate-600">{number.format(stats?.operational ?? 0)} / {number.format(stats?.physical ?? 0)} beds operational</span><Status value={item.effective} /><Link to={`${item.id}/explorer`} className="inline-flex min-h-9 items-center gap-1 text-sm font-medium text-indigo-700 hover:underline">Inspect rooms <ArrowUpRight size={15} aria-hidden="true" /></Link></div>
                </motion.article>
              })}</div> : <div className="mt-4"><Nothing text="No hostels match these filters." /></div>}
              <div className="mt-4"><Pager {...hostels} onChange={setPage} /></div>
            </>}</Result>
          </motion.section>
        </div>

        <aside className="flex flex-col gap-5 lg:col-span-4">
          <RoomMix capacities={data.capacities} />
          <ReadinessGauge totals={data.totals} />
        </aside>
      </div>
    }}</Result>
  </div>
}

function Metric({ title, value, subtitle, icon: Icon, tint }: { title: string; value: number; subtitle: string; icon: typeof BedDouble; tint: string }) {
  return <article className="rounded-3xl border border-white bg-white/95 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
    <div className="flex items-start justify-between gap-2"><p className="text-sm font-medium text-slate-600">{title}</p><span className={`grid size-9 place-items-center rounded-xl ${tint}`}><Icon size={17} aria-hidden="true" /></span></div>
    <p className="mt-4 text-2xl font-semibold tracking-tight tabular-nums">{number.format(value)}</p><p className="mt-1 text-xs text-slate-500">{subtitle}</p>
  </article>
}

function CapacityChart({ hostels, className = '' }: { hostels: Stats['hostels']; className?: string }) {
  const physical = hostels.reduce((sum, hostel) => sum + hostel.physical, 0)
  const operational = hostels.reduce((sum, hostel) => sum + hostel.operational, 0)
  const readiness = physical ? operational / physical * 100 : 0
  const max = Math.max(1, ...hostels.map(hostel => hostel.physical))
  return <section className={`border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 ${className}`}>
    <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Hostel bed distribution</h2><p className="mt-1 text-sm text-slate-500">Physical capacity vs. operational availability across hostels</p></div><span className="rounded-full bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-600">Live inventory</span></div>
    <div className="mt-5 grid gap-3 sm:grid-cols-2">
      <div className="rounded-2xl bg-slate-50/90 p-4"><p className="text-xs font-medium text-slate-500">Physical capacity</p><div className="mt-1 flex items-baseline justify-between gap-2"><p className="text-2xl font-semibold tabular-nums">{number.format(physical)}</p><span className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-600">{hostels.length} hostels</span></div></div>
      <div className="rounded-2xl bg-emerald-50/80 p-4"><p className="text-xs font-medium text-slate-500">Operational beds</p><div className="mt-1 flex items-baseline justify-between gap-2"><p className="text-2xl font-semibold tabular-nums">{number.format(operational)}</p><span className="rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-semibold text-emerald-800">{readiness.toFixed(1)}% ready</span></div></div>
    </div>
    {hostels.length ? <div className="mt-5 grid grid-cols-2 gap-3 border-b border-slate-100 pb-5 sm:grid-cols-3">
      {hostels.map(hostel => <div key={hostel.id} className="rounded-2xl bg-slate-50/60 px-3 pb-3 pt-4">
        <div className="flex h-36 items-end justify-center gap-3" aria-label={`${hostel.name}: ${hostel.physical} physical and ${hostel.operational} operational beds`}>
          <Bar value={hostel.physical} max={max} color="bg-slate-300" label="Physical" title={`${hostel.name} · ${hostel.physical} physical beds · ${hostel.rooms} rooms · ${audienceLabel(hostel.audience)}`} />
          <Bar value={hostel.operational} max={max} color="bg-indigo-500" label="Operational" title={`${hostel.name} · ${hostel.operational} operational of ${hostel.physical} physical beds · ${hostel.rooms} rooms · ${audienceLabel(hostel.audience)}`} />
        </div><p className="mt-3 truncate text-center text-xs font-semibold text-slate-700" title={hostel.name}>{hostel.name}</p><p className="mt-1 text-center text-[11px] text-slate-500">{audienceLabel(hostel.audience)} · {number.format(hostel.rooms)} rooms</p>
      </div>)}
    </div> : <p className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">No hostel inventory is available in this scope.</p>}
    <div className="mt-4 flex flex-wrap gap-4 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-slate-300" />Physical beds</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-indigo-500" />Operational beds</span></div>
  </section>
}

function Bar({ value, max, color, label, title }: { value: number; max: number; color: string; label: string; title: string }) {
  return <div className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1" title={title}><span className="text-[10px] font-medium tabular-nums text-slate-500">{number.format(value)}</span><div className={`w-full max-w-9 rounded-full ${color}`} style={{ height: `${value ? Math.max(6, value / max * 100) : 2}%` }} /><span className="text-[10px] text-slate-400">{label}</span></div>
}

function RoomMix({ capacities, className = '' }: { capacities: Stats['capacities']; className?: string }) {
  const total = capacities.reduce((sum, row) => sum + row.count, 0)
  const colors = ['bg-slate-300', 'bg-indigo-500', 'bg-sky-400', 'bg-violet-400', 'bg-slate-500']
  return <section className={`rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 ${className}`}>
    <div><h2 className="text-lg font-semibold">Room configuration</h2><p className="mt-1 text-sm text-slate-500">Bed sharing split & bulk tools</p></div>
    <div className="mt-5 flex h-7 overflow-hidden rounded-xl bg-slate-100" role="img" aria-label={`Room capacity distribution across ${total} rooms`}>
      {capacities.map((row, index) => <span key={row.capacity} className={`${colors[index % colors.length]} h-full min-w-0`} style={{ flexGrow: row.count }} title={`${row.capacity}-bed rooms: ${number.format(row.count)}`} />)}
      {!total && <span className="h-full w-full bg-slate-200" />}
    </div>
    <div className="mt-4 space-y-2">{capacities.length ? capacities.map((row, index) => <div key={row.capacity} className="flex items-center justify-between gap-3 text-sm"><span className="inline-flex items-center gap-2 text-slate-600"><i className={`size-2.5 rounded-full ${colors[index % colors.length]}`} />{row.capacity}-bed rooms</span><span className="font-semibold tabular-nums">{number.format(row.count)}</span></div>) : <p className="text-sm text-slate-500">No room capacities recorded.</p>}</div>
    <div className="mt-5 grid gap-2 border-t border-slate-100 pt-4 sm:grid-cols-2">
      <Link to="/admin/hostels/generate" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"><Layers size={15} aria-hidden="true" />Generate rooms</Link>
      <Link to="/admin/hostels/import" className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Import CSV/XLSX</Link>
    </div>
  </section>
}

function ReadinessGauge({ totals }: { totals: Stats['totals'] }) {
  const physical = totals.physicalBeds
  const operational = totals.operationalBeds
  const ratio = physical ? Math.max(0, Math.min(100, operational / physical * 100)) : 0
  return <section className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
    <div className="flex items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">Operational readiness</h2><p className="mt-1 text-sm text-slate-500">Live physical bed availability</p></div><Link to="/admin/hostels/maintenance" aria-label="Manage hostel maintenance" className="grid size-9 place-items-center rounded-full border border-slate-200 text-slate-600 hover:bg-slate-50"><ArrowUpRight size={17} aria-hidden="true" /></Link></div>
    <div className="relative mx-auto mt-4 h-36 w-64 max-w-full"><svg viewBox="0 0 240 145" className="h-full w-full" role="img" aria-label={`${ratio.toFixed(1)} percent of physical beds are operational`}>
      {Array.from({ length: 22 }, (_, index) => { const angle = Math.PI + (Math.PI * index) / 21; const cx = 120 + 88 * Math.cos(angle); const cy = 124 + 88 * Math.sin(angle); const active = index < Math.round((ratio / 100) * 22); return <line key={index} x1={cx - 5 * Math.sin(angle)} y1={cy + 5 * Math.cos(angle)} x2={cx + 5 * Math.sin(angle)} y2={cy - 5 * Math.cos(angle)} stroke={active ? '#6366F1' : '#E2E8F0'} strokeWidth="7" strokeLinecap="round" /> })}
    </svg><span className="absolute left-1/2 top-[39%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{ratio.toFixed(1)}%</span><div className="absolute inset-x-0 bottom-0 text-center"><p className="text-3xl font-semibold tracking-tight tabular-nums">{ratio.toFixed(1)}%</p><p className="mt-0.5 text-xs text-slate-500">{number.format(operational)} / {number.format(physical)} beds</p></div></div>
    <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Blocked</p><p className="mt-1 text-lg font-semibold tabular-nums">{number.format(totals.blockedBeds)}</p></div><div><p className="text-xs text-slate-500">Maintenance</p><p className="mt-1 text-lg font-semibold tabular-nums">{number.format(totals.maintenanceBeds)}</p></div></div>
    <p className="mt-3 text-xs text-slate-500">{number.format(totals.archivedInventory)} archived inventory records</p>
  </section>
}

export function HostelDetails({ hostelId }: { hostelId: string }) {
  return <><Result<Item> path={'/hostels/' + hostelId}>{hostel => <>
    <Heading title={itemName(hostel)} description={hostel.code + ' · ' + (hostel.institute?.name ?? '')} actions={<div className="flex flex-wrap gap-2"><Link to="edit" className="inline-flex min-h-10 items-center rounded-full border border-slate-200 bg-white px-4 text-sm font-medium hover:bg-slate-50">Edit hostel</Link><Link to="explorer" className="inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800">Open explorer</Link></div>} />
    <div className="rounded-3xl border border-white bg-white/90 p-5 sm:p-6">
      <div className="flex flex-wrap gap-2"><Status value={hostel.status} />{hostel.isDemo && <Badge>Synthetic inventory</Badge>}</div>
      {hostel.description && <p className="mt-4 max-w-2xl whitespace-pre-wrap text-sm text-slate-700">{hostel.description}</p>}
      <dl className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[['Eligibility', hostel.audience], ['Location', hostel.location], ['Contact', hostel.contact], ['Facilities', hostel.facilities?.join(', ')]].map(([label, value]) => <div key={label}><dt className="text-xs font-semibold text-slate-500">{label}</dt><dd className="mt-1 break-words text-sm">{value || '—'}</dd></div>)}
      </dl>
      {hostel.coverImage && <img src={hostel.coverImage} alt={'Cover for ' + hostel.name} referrerPolicy="no-referrer" className="mt-5 h-48 w-full rounded-2xl object-cover" />}
    </div>
  </>}</Result><Analytics hostelId={hostelId} /></>
}
