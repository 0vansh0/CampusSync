import { useId, useState, type ReactNode } from 'react'
import { ArrowLeft, ChevronLeft, ChevronRight } from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { Empty, ErrorState, Input, Loading } from '@/components/ui/surfaces'
import { getData, useSession } from '@/services/api'

export const inventory = '/inventory'
export const root = '/admin/hostels'
export const resources = ['hostels', 'blocks', 'floors', 'rooms', 'beds'] as const
export type Resource = typeof resources[number]
export const kind = { hostels: 'HOSTEL', blocks: 'BLOCK', floors: 'FLOOR', rooms: 'ROOM', beds: 'BED' } as const
export const singular = { hostels: 'hostel', blocks: 'block', floors: 'floor', rooms: 'room', beds: 'bed' } as const
export const physicalStatuses = ['ACTIVE', 'TEMPORARILY_CLOSED', 'MAINTENANCE', 'BLOCKED', 'ARCHIVED']
export const statusText: Record<string, string> = {
  ACTIVE: 'Operational', TEMPORARILY_CLOSED: 'Temporarily closed', MAINTENANCE: 'Maintenance',
  BLOCKED: 'Blocked', ARCHIVED: 'Archived', RETIRED: 'Retired',
}

export interface Item {
  id: string; name?: string; code?: string; label?: string; number?: string; status: string; effective: string;
  instituteId?: string; hostelId?: string; blockId?: string | null; roomId?: string; floorId?: string; capacity?: number;
  level?: number; audience?: string; description?: string; location?: string; coverImage?: string | null; notes?: string | null;
  contact?: string | null; wing?: string | null; type?: string; photos?: string[]; facilities?: string[];
  accessibility?: string[]; isDemo?: boolean; protectedBeds?: number; institute?: { name: string };
  floor?: { id: string; label: string; hostelId: string; blockId: string | null; block?: { code: string } | null };
  block?: { code: string } | null;
  room?: { number: string; floor: NonNullable<Item['floor']> };
  createdAt: string; updatedAt: string;
}
export interface Institute { id: string; name: string; code: string; isDemo: boolean }
export interface Page<T> { items: T[]; total: number; page: number; limit: number }
export interface Stats {
  totals: Record<string, number>;
  hostels: { id: string; name: string; code: string; audience: string; status: string; blocks: number; floors: number; rooms: number; physical: number; operational: number }[];
  capacities: { capacity: number; count: number }[];
  categories: { audience: string; count: number }[];
}
export interface Restriction {
  id: string; kind: string; targetId: string; hostelId: string; state: string; reason: string; startsAt: string;
  endsAt?: string; cancelledAt?: string; hostel: { name: string }; block?: { name: string }; floor?: { label: string };
  room?: { number: string }; bed?: { label: string };
}
export interface Summary { rooms: number; beds: number; updated: number; skipped: number }
export interface Issue { line: number; message: string }
export interface Preview {
  summary: Summary; issues: Issue[]; token: string;
  rows: { line: number; hostel: string; block: string; floor: string; number: string; capacity: number; labels: string[]; action: string }[];
}

export const itemName = (item: Item) => item.name ?? item.label ?? item.number ?? item.id
export const count = new Intl.NumberFormat('en-IN')
export const dateTime = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' })
export const timestamp = (value: string) => dateTime.format(new Date(value))
export function params(values: Record<string, string | number | undefined>) {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) if (value !== undefined && value !== '') query.set(key, String(value))
  return query.size ? '?' + query.toString() : ''
}

export function useInventory<T>(path: string | undefined, poll?: number) {
  const user = useSession(state => state.session?.user.id)
  return useQuery({
    queryKey: ['inventory', user, path], enabled: !!path,
    queryFn: ({ signal }) => getData<T>(inventory + path, signal), staleTime: poll ? 0 : 10_000, refetchInterval: poll,
  })
}

export function Result<T>({ path, children }: { path: string; children: (data: T) => ReactNode }) {
  const query = useInventory<T>(path)
  if (query.isLoading) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  return query.data ? <>{children(query.data)}</> : null
}

export function Heading({ title, description, back, actions }: { title: string; description?: string; back?: string; actions?: ReactNode }) {
  return <div className="space-y-3">
    {back && <Link to={back} className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-700"><ArrowLeft size={15} /> Back to hostel inventory</Link>}
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{title}</h1>{description && <p className="mt-2 text-sm leading-6 text-slate-600">{description}</p>}</div>
      {actions}
    </div>
  </div>
}

export function Menu({ hostelId }: { hostelId?: string }) {
  const base = hostelId ? root + '/' + hostelId : root
  const links = hostelId
    ? [['Details', base], ['Blocks', base + '/blocks'], ['Floors', base + '/floors'], ['Rooms', base + '/rooms'], ['Beds', base + '/beds'], ['Explorer', base + '/explorer'], ['Maintenance', base + '/maintenance'], ['Activity', base + '/activity']]
    : [['Overview', base], ['Generate rooms', base + '/generate'], ['Import inventory', base + '/import'], ['Import history', base + '/imports'], ['Maintenance', base + '/maintenance'], ['Activity', base + '/activity']]
  return <nav aria-label={hostelId ? 'Hostel inventory sections' : 'Inventory tools'} className="inline-flex max-w-full flex-wrap gap-1 rounded-full border border-slate-200/70 bg-white/80 p-1 shadow-sm">
    {links.map(([label, to]) => <NavLink key={to} to={to} end className={({ isActive }) => 'rounded-full px-3 py-2 text-sm font-medium transition-colors ' + (isActive ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900')}>{label}</NavLink>)}
  </nav>
}

export function Status({ value }: { value: string }) {
  const color = value === 'ACTIVE' ? 'bg-green-50 text-green-800' : value === 'MAINTENANCE' ? 'bg-amber-50 text-amber-800'
    : value === 'BLOCKED' || value === 'TEMPORARILY_CLOSED' ? 'bg-red-50 text-red-800' : 'bg-slate-100 text-slate-700'
  return <span className={'inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-semibold ' + color}><span className="size-1.5 rounded-full bg-current" aria-hidden="true" />{statusText[value] ?? value}</span>
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return <label className="block min-w-0 text-sm font-medium"><span className="mb-1.5 block">{label}</span>{children}{hint && <span className="mt-1 block text-xs font-normal text-slate-600">{hint}</span>}</label>
}

export const selectClass = 'min-h-11 w-full rounded-lg border border-border bg-white px-3 text-sm text-foreground'
export const textareaClass = 'min-h-24 w-full rounded-lg border border-border bg-white px-3 py-2 text-sm text-foreground'

export function Pager({ page, limit, total, onChange }: { page: number; limit: number; total: number; onChange: (page: number) => void }) {
  const max = Math.max(1, Math.ceil(total / limit))
  if (total < 10 || max <= 1) return null
  return <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
    <p>{count.format((page - 1) * limit + 1) + '–' + count.format(Math.min(page * limit, total)) + ' of ' + count.format(total)}</p>
    <div className="flex items-center gap-2">
      <Button type="button" variant="outline" onClick={() => onChange(page - 1)} disabled={page <= 1} aria-label="Previous page"><ChevronLeft /></Button>
      <span>Page {page} of {max}</span>
      <Button type="button" variant="outline" onClick={() => onChange(page + 1)} disabled={page >= max} aria-label="Next page"><ChevronRight /></Button>
    </div>
  </div>
}

export function Picker({ resource, label, filters, value, onChange, optional, disabled }: {
  resource: Resource; label: string; filters?: Record<string, string | undefined>; value: string; onChange: (value: string, item?: Item) => void;
  optional?: string; disabled?: boolean;
}) {
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<Item>()
  const searchId = useId()
  const query = useInventory<Page<Item>>(disabled ? undefined : '/' + resource + params({ ...filters, q: search, page, limit: 25 }))
  const items = query.data?.items ?? []
  const visible = !!items.find(item => item.id === value)
  const optionLabel = (item: Item) => [itemName(item), item.code, item.room?.number, (item.floor ?? item.room?.floor)?.label,
    (item.block ?? (item.floor ?? item.room?.floor)?.block)?.code].filter(Boolean).join(' · ')
  return <div className="min-w-0 space-y-2">
    <Field label={label}>
      <select className={selectClass} value={value} disabled={disabled} onChange={event => {
        const item = items.find(item => item.id === event.target.value)
        setSelected(item)
        onChange(event.target.value, item)
      }}>
        <option value="">{optional ?? 'Select ' + singular[resource]}</option>
        {value && !visible && <option value={value}>{selected?.id === value ? optionLabel(selected) : 'Current selection'}</option>}
        {items.map(item => <option value={item.id} key={item.id}>{optionLabel(item)}</option>)}
      </select>
    </Field>
    {!disabled && <div className="flex items-center gap-1">
      <label className="sr-only" htmlFor={searchId}>Find {resource}</label>
      <Input id={searchId} placeholder={'Find ' + resource} className="min-h-9" value={search} onChange={event => { setSearch(event.target.value); setPage(1) }} />
      {page > 1 && <Button type="button" variant="outline" className="min-h-9 px-2" onClick={() => setPage(value => value - 1)} aria-label={'Previous ' + resource}><ChevronLeft /></Button>}
      {!!query.data && page * query.data.limit < query.data.total && <Button type="button" variant="outline" className="min-h-9 px-2" onClick={() => setPage(value => value + 1)} aria-label={'Next ' + resource}><ChevronRight /></Button>}
    </div>}
    {query.isError && <p role="alert" className="text-xs text-error">{query.error.message}</p>}
    {query.isFetching && <p role="status" className="sr-only">Loading {resource}</p>}
  </div>
}

export function Nothing({ text }: { text: string }) { return <Empty>{text}</Empty> }
