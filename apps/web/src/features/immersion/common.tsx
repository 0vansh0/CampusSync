import { useState, type ReactNode } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, NavLink } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Badge, ErrorState, Loading, Table } from '@/components/ui/surfaces'
import { authorized, getData, useSession } from '@/services/api'
import { Field, Nothing, Pager, params, selectClass } from '@/features/hostels/inventory'
import { formatLocalizedDate, formatLocalizedNumber } from '@/i18n/format'
import { useRealtimeStatus } from '@/services/realtime'
export { Field, Nothing, Pager, params, selectClass }

export const apiRoot = '/immersion'
export const adminRoot = '/admin/immersions'
export const statuses = ['DRAFT','PUBLISHED','BOOKING_OPEN','BOOKING_CLOSED','CHECK_IN_OPEN','IN_PROGRESS','COMPLETED','CANCELLED','ARCHIVED']
export const pools = ['GENERAL','EMERGENCY_RESERVE','SPECIAL_ACCOMMODATION','STAFF_RESERVED','ADMIN_RESERVED']
export const human = (value: string) => value.toLowerCase().replaceAll('_', ' ').replace(/^./, first => first.toUpperCase())
export const time = (value: string | null | undefined, zone = 'Asia/Kolkata') => value ? formatLocalizedDate(value, { dateStyle: 'medium', timeStyle: 'short' }, zone) : '—'
export const number = { format: formatLocalizedNumber }
export const endpoint = <T,>(path: string, method: string, payload?: unknown) => authorized<T>(apiRoot + path, { method, body: payload === undefined ? undefined : JSON.stringify(payload) })

export interface Page<T> { items: T[]; total: number; page: number; limit: number; hasNext?: boolean }
export interface Named {
  id: string; name: string; code?: string; instituteId?: string; yearId?: string; programmeId?: string; cohortId?: string | null; archivedAt?: string | null;
  timezone?: string; isDemo?: boolean; startsAt?: string; endsAt?: string; admissionYear?: number; ordinal?: number;
}
export interface Event {
  id: string; name: string; status: string; timezone: string; startsAt: string; endsAt: string; bookingOpen?: string; bookingClose?: string;
  location: string; description: string; instructions: string; emergencyContact: string; registrationDeadline?: string;
  accommodationStart?: string; accommodationEnd?: string; checkInOpen?: string; checkInClose?: string; releasedAt?: string; expectedAttendance?: number;
  programme?: { name: string }; semester?: { name: string }; registered?: number; allocations?: number;
  releasedHostels?: Array<{ id: string; name: string }>; phases?: Array<{ id: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; turnoverBufferMinutes: number;
    eligibility?: Array<{ programme: string; specialization: string; semesters: number[] }>;
    registrationStatus?: string; bookingStatus?: string;
    summary?: { eligible: number; registrations: number; attending: number; released: number; available: number; confirmed: number; groups: number; waitlisted: number } }>;
  _count?: { eligibility: number; registrations: number; allocations: number };
}
export interface Capacity {
  category: string; eligible: number; expected: number; confirmed: number; requests: number; selected: number; conflicts: number; released: number;
  emergency: number; special: number; staff: number; admin: number; bookable: number; shortage: number; surplus: number;
}
export interface Student {
  id: string; registrationNo: string; batchId: string; semesterId: string | null; accommodationCategory: string; verification: string; academicStatus: string;
  user: { name: string; email: string; isDemo: boolean }; batch: Named & { programme?: Named; cohort?: Named | null }; semester?: Named | null;
}
export interface Registration {
  attendance: string; accommodation: boolean; arrival: string | null; departure: string | null; request: string | null;
}
export interface Announcement { id: string; title: string; body: string; priority: number; status?: string; publishAt?: string | null; batchId?: string | null }

export function useM3<T>(path?: string) {
  const user = useSession(state => state.session?.user.id)
  const realtime = useRealtimeStatus()
  const operationalPath = !!path && (/^\/(admin\/(bookings|dashboard|overview|events|arrival|capacity)|student\/(bookings|phases)|staff\/(arrival|arrival-queue|dashboard|check-in|check-out|occupancy|keys)|operations\/staff\/(checkouts|housekeeping|maintenance))/.test(path))
  return useQuery({ queryKey: ['immersion', user, path], enabled: !!path, queryFn: ({ signal }) => getData<T>(apiRoot + path, signal), staleTime: 8000,
    refetchInterval: operationalPath && realtime.state !== 'live' ? 20_000 : false, refetchIntervalInBackground: false, refetchOnWindowFocus: true })
}

export function useSave<T>(onSaved?: (result: T) => void) {
  const cache = useQueryClient()
  return useMutation({
    mutationFn: ({ path, method, data }: { path: string; method: string; data?: unknown }) => endpoint<T>(path, method, data),
    onSuccess: data => { void cache.invalidateQueries({ queryKey: ['immersion'] }); onSaved?.(data) },
  })
}

export function Data<T>({ path, render }: { path: string; render: (data: T) => ReactNode }) {
  const query = useM3<T>(path)
  if (query.isLoading) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  return query.data ? <>{render(query.data)}</> : null
}

export function Heading({ title, detail, actions, back }: { title: string; detail?: string; actions?: ReactNode; back?: string }) {
  return <div className="space-y-2">
    {back && <Link className="text-sm font-medium text-blue-700 hover:underline" to={back}>← Back to immersions</Link>}
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>{detail && <p className="mt-2 text-sm text-slate-600">{detail}</p>}</div>{actions}
    </div>
  </div>
}

export function Nav({ label, items }: { label: string; items: Array<[string, string]> }) {
  return <nav aria-label={label} className="flex flex-wrap gap-1 border-b border-border pb-2">
    {items.map(([name, path]) => <NavLink end to={path} key={path}
      className={({ isActive }) => 'rounded-lg px-3 py-2 text-sm font-medium ' + (isActive ? 'bg-blue-50 text-blue-700' : 'text-slate-600 hover:bg-slate-100')}>{name}</NavLink>)}
  </nav>
}

export function Phase({ value }: { value: string }) {
  const color = ['ELIGIBLE','PUBLISHED','ATTENDING','BOOKING_OPEN','ACTIVE','VERIFIED','IN_PROGRESS','MANUALLY_APPROVED'].includes(value) ? 'bg-emerald-50 text-emerald-800'
    : ['CANCELLED','EXCLUDED','REJECTED','INELIGIBLE'].includes(value) ? 'bg-red-50 text-red-800'
    : value.includes('PENDING') || value === 'UPCOMING' ? 'bg-amber-50 text-amber-800' : 'bg-slate-100 text-slate-700'
  return <span className={'rounded-md px-2 py-1 text-xs font-semibold whitespace-nowrap ' + color}>{human(value)}</span>
}

export function AcademicSelect({ resource, value, onChange, label, filter, optional }: {
  resource: string; value: string; onChange: (id: string, item?: Named) => void; label: string;
  filter?: (item: Named) => boolean; optional?: string;
}) {
  const [query, setQuery] = useState('')
  const data = useM3<Page<Named>>('/admin/academic/' + resource + params({ limit: 100, q: query }))
  const records = (data.data?.items ?? []).filter(item => !filter || filter(item))
  return <div className="space-y-1">
    <Field label={label}><select className={selectClass} value={value} onChange={event => onChange(event.target.value, records.find(item => item.id === event.target.value))}>
      <option value="">{optional ?? 'Select ' + label.toLowerCase()}</option>
      {value && !records.some(item => item.id === value) && <option value={value}>Current selection</option>}
      {records.map(item => <option key={item.id} value={item.id}>{item.name}{item.isDemo ? ' · Demo' : item.code ? ' · ' + item.code : ''}</option>)}
    </select></Field>
    {data.data?.hasNext && <input aria-label={'Search ' + label.toLowerCase()} className={selectClass} placeholder={'Find ' + label.toLowerCase()} value={query} onChange={event => setQuery(event.target.value)} />}
    {data.isError && <p role="alert" className="text-xs text-error">{data.error.message}</p>}
  </div>
}

export function PageTable<T>({ path, keyFor, columns, cells, empty }: {
  path: string; keyFor: (item: T) => string; columns: string[]; cells: (item: T) => ReactNode[]; empty: string;
}) {
  const [page, setPage] = useState(1)
  const url = path + (path.includes('?') ? '&' : '?') + 'page=' + page
  return <Data<Page<T>> path={url} render={data => <>
    {data.items.length ? <Table columns={columns}>{data.items.map(item => <tr key={keyFor(item)}>
      {cells(item).map((cell, index) => <td key={index}>{cell}</td>)}
    </tr>)}</Table> : <Nothing text={empty} />}
    <Pager {...data} onChange={setPage} />
  </>} />
}

export function CapacityTable({ rows }: { rows: Capacity[] }) {
  const columns = ['Category','Eligible','Expected','Confirmed','Needs bed','Selected','Released','Emergency','Special','Staff / admin','Conflicts','General','Shortage','Surplus']
  return rows.length ? <Table columns={columns}>{rows.map(row => <tr key={row.category}>
    <td className="font-semibold">{row.category}</td>{[row.eligible,row.expected,row.confirmed,row.requests,row.selected,row.released,row.emergency,row.special,row.staff + row.admin,row.conflicts,row.bookable,row.shortage,row.surplus].map((value,index) =>
      <td key={index} className={index === 11 && value ? 'font-semibold text-error' : 'tabular-nums'}>{number.format(value)}</td>)}
  </tr>)}</Table> : <Nothing text="There is no capacity to display yet." />
}

export function Announcements({ records }: { records: Announcement[] }) {
  return records.length ? <ul className="divide-y divide-border rounded-xl border border-border bg-white px-5">{records.map(record =>
    <li key={record.id} className="py-4"><h3 className="flex flex-wrap items-center gap-2 font-semibold">{record.title}{record.priority > 0 && <Badge>Important</Badge>}</h3>
      <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{record.body}</p></li>)}</ul> : <Nothing text="No announcements have been published." />
}

export function LinkButton({ to, children }: { to: string; children: ReactNode }) {
  return <Button asChild variant="outline"><Link to={to}>{children}</Link></Button>
}

export function localInput(instant: string | undefined | null, zone: string) {
  if (!instant) return ''
  const components = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(new Date(instant)).map(part => [part.type, part.value]))
  return components.year + '-' + components.month + '-' + components.day + 'T' + components.hour + ':' + components.minute
}

export function fromLocal(value: string, zone: string) {
  if (!value) return undefined
  const wall = Date.parse(value + 'Z')
  if (!Number.isFinite(wall)) throw new Error('Enter a valid date and time.')
  let guess = wall
  for (let index = 0; index < 3; index++) guess += wall - Date.parse(localInput(new Date(guess).toISOString(), zone) + 'Z')
  const instant = new Date(guess).toISOString()
  if (localInput(instant, zone) !== value) throw new Error('The selected time does not exist in this timezone.')
  return instant
}
