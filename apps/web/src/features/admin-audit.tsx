import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ErrorState, Loading, Table } from '@/components/ui/surfaces'
import { Button } from '@/components/ui/button'
import { getData, useSession } from '@/services/api'

type AuditEntry = { id: string; action: string; targetType: string | null; targetId: string | null; createdAt: string; actor: { id: string; name: string; role: string } | null; immersionId: string | null; inventoryHostelId: string | null }
type AuditPage = { items: AuditEntry[]; total: number; page: number; limit: number }
const inputClass = 'min-h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600'

export function AdminAuditPage() {
  const userId = useSession(state => state.session?.user.id)
  const [page, setPage] = useState(1)
  const [filters, setFilters] = useState({ q: '', from: '', to: '', actor: '', action: '', resource: '' })
  const [applied, setApplied] = useState(filters)
  const params = new URLSearchParams({ page: String(page), limit: '25' })
  for (const [key, value] of Object.entries(applied)) if (value.trim()) params.set(key, value.trim())
  const query = useQuery({ queryKey: ['admin-audit-log', userId, page, applied], queryFn: ({ signal }) => getData<AuditPage>(`/admin/audit-log?${params}`, signal), enabled: !!userId })
  const update = (key: keyof typeof filters, value: string) => setFilters(current => ({ ...current, [key]: value }))
  const maxPage = Math.max(1, Math.ceil((query.data?.total ?? 0) / 25))
  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><nav aria-label="Breadcrumb" className="text-xs text-slate-500"><Link to="/admin">Administration</Link> / Audit log</nav><h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">Audit log</h1><p className="mt-1 text-sm text-slate-600">Review recorded administrative and operational actions. Sensitive before-and-after payloads are not shown in this viewer.</p></div><Link to="/admin" className="text-sm font-medium text-blue-700 underline underline-offset-2">Administration overview</Link></header>
    <section className="rounded-3xl border border-white bg-white/95 p-4 shadow-sm sm:p-6" aria-label="Audit filters">
      <form className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" onSubmit={event => { event.preventDefault(); setPage(1); setApplied(filters) }}>
        <label className="text-xs font-semibold text-slate-700">Search<input className={`${inputClass} mt-1.5`} value={filters.q} onChange={event => update('q', event.target.value)} placeholder="Action, resource, ID, actor" maxLength={80}/></label>
        <label className="text-xs font-semibold text-slate-700">Actor<input className={`${inputClass} mt-1.5`} value={filters.actor} onChange={event => update('actor', event.target.value)} placeholder="Administrator name" maxLength={80}/></label>
        <label className="text-xs font-semibold text-slate-700">Action<input className={`${inputClass} mt-1.5`} value={filters.action} onChange={event => update('action', event.target.value)} placeholder="e.g. BOOKING" maxLength={80}/></label>
        <label className="text-xs font-semibold text-slate-700">Resource type<input className={`${inputClass} mt-1.5`} value={filters.resource} onChange={event => update('resource', event.target.value)} placeholder="e.g. STUDENT" maxLength={80}/></label>
        <label className="text-xs font-semibold text-slate-700">From<input type="date" className={`${inputClass} mt-1.5`} value={filters.from} onChange={event => update('from', event.target.value)}/></label>
        <label className="text-xs font-semibold text-slate-700">To<input type="date" className={`${inputClass} mt-1.5`} value={filters.to} onChange={event => update('to', event.target.value)}/></label>
        <div className="flex gap-2 sm:col-span-2 lg:col-span-3"><Button type="submit" className="min-h-10 rounded-full">Apply filters</Button><Button type="button" variant="outline" className="min-h-10 rounded-full" onClick={() => { const empty = { q: '', from: '', to: '', actor: '', action: '', resource: '' }; setFilters(empty); setApplied(empty); setPage(1) }}>Clear</Button></div>
      </form>
    </section>
    <section className="rounded-3xl border border-white bg-white/95 p-4 shadow-sm sm:p-6" aria-label="Audit entries">
      {query.isPending ? <Loading/> : query.isError ? <ErrorState message="Audit entries could not be loaded." retry={() => void query.refetch()}/> : query.data.items.length ? <>
        <p className="mb-3 text-sm text-slate-600">{query.data.total.toLocaleString()} matching records</p>
        <Table columns={['Time (IST)', 'Actor', 'Action', 'Resource']}>
          {query.data.items.map(item => <tr key={item.id} className="border-t border-slate-100 align-top"><td className="whitespace-nowrap text-xs">{new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(item.createdAt))}</td><td><span className="font-medium">{item.actor?.name ?? 'System'}</span><span className="block text-xs text-slate-500">{item.actor?.role ?? 'SYSTEM'}</span></td><td className="text-sm">{item.action.replaceAll('_', ' ').toLowerCase()}</td><td className="max-w-64 break-all text-xs text-slate-600">{[item.targetType, item.targetId].filter(Boolean).join(' · ') || '—'}</td></tr>)}
        </Table>
        <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4"><span className="text-xs text-slate-500">Page {page} of {maxPage}</span><div className="flex gap-2"><Button variant="outline" className="min-h-10 rounded-full" disabled={page <= 1} onClick={() => setPage(value => value - 1)}>Previous</Button><Button variant="outline" className="min-h-10 rounded-full" disabled={page >= maxPage} onClick={() => setPage(value => value + 1)}>Next</Button></div></div>
      </> : <p className="rounded-2xl bg-slate-50 p-5 text-sm text-slate-600">No audit records match these filters.</p>}
    </section>
  </div>
}
