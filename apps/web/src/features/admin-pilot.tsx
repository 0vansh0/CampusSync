import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Activity, AlertTriangle, Clock3, LifeBuoy, ShieldCheck } from 'lucide-react'
import { authorized, getData, useSession } from '@/services/api'
import { ErrorState, Loading } from '@/components/ui/surfaces'

type PilotData = {
  generatedAt: string
  windowDays: number
  instituteId: string
  metrics: { medianTimeToBookMs: number | null; bookingSamples: number; apiUiErrorRate: number | null; httpRequestCount: number; clientErrorEvents: number; averageGateQueueMs: number | null; gateSamples: number; supportOpen: number; supportResolved: number; medianSupportResolutionMs: number | null; sampleLimit: number; telemetrySource: string; processMetricsSource: string; instituteScope: string }
  hostels: Array<{ id: string; name: string; flags: Array<{ flagKey: string; enabled: boolean; role: string | null; updatedAt: string }>; telemetry: Record<string, number> }>
  flags: Array<{ id: string; flagKey: string; enabled: boolean; role: string | null; hostelId: string | null; updatedAt: string }>
  readiness: { passed: number; total: number; ticks: boolean[]; basis: string }
}

const formatDuration = (ms: number | null) => ms === null ? 'Not measured' : ms < 60_000 ? `${Math.round(ms / 1000)}s` : `${Math.floor(ms / 60_000)}m ${Math.round(ms % 60_000 / 1000)}s`
const flagLabels: Record<string, string> = { campus_sync_assistant: 'CampusSync Assistant', self_service_slot_change: 'Self-service slot change', qr_fast_lane: 'QR fast lane' }

function Kpi({ title, value, detail, icon: Icon }: { title: string; value: string; detail: string; icon: typeof Clock3 }) {
  return <article className="rounded-3xl border border-white bg-white/95 p-5 shadow-sm xl:col-span-3 sm:col-span-6"><div className="flex items-start justify-between"><div><p className="text-sm text-slate-600">{title}</p><p className="mt-3 text-3xl font-semibold tracking-tight tabular-nums">{value}</p></div><span className="grid size-10 place-items-center rounded-2xl bg-blue-50 text-blue-800"><Icon size={19}/></span></div><p className="mt-3 text-xs leading-5 text-slate-600">{detail}</p></article>
}

export default function AdminPilotPage() {
  const userId = useSession(state => state.session?.user.id)
  const client = useQueryClient()
  const query = useQuery({ queryKey: ['admin-pilot', userId], queryFn: ({ signal }) => getData<PilotData>('/admin/pilot', signal), refetchInterval: 15_000, refetchOnWindowFocus: true })
  const toggle = useMutation({ mutationFn: (input: { flagKey: string; hostelId: string; enabled: boolean }) => authorized('/admin/pilot/flags', { method: 'PUT', body: JSON.stringify(input) }), onSuccess: () => client.invalidateQueries({ queryKey: ['admin-pilot', userId] }) })
  if (query.isPending) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  const data = query.data
  const errorPercent = data.metrics.apiUiErrorRate === null ? 'Not measured' : `${(data.metrics.apiUiErrorRate * 100).toFixed(2)}%`
  const eventCounts = (hostelId: string, key: string) => data.hostels.find(hostel => hostel.id === hostelId)?.telemetry[key] ?? 0
  const isEnabled = (flagKey: string, hostelId: string) => data.flags.find(flag => flag.flagKey === flagKey && flag.hostelId === hostelId && flag.role === null)?.enabled ?? false
  const gaugeCount = data.readiness.ticks.filter(Boolean).length
  return <main className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.16em] text-blue-800">Pilot operations</p><h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Status &amp; Pilot Telemetry</h1><p className="mt-2 text-sm text-slate-600">Measured samples over the last {data.windowDays} days for institute {data.instituteId}. Missing measurements are shown as unavailable.</p></div><p className="text-xs text-slate-600">Updated {new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(data.generatedAt))}</p></header>
    <section aria-label="Pilot key performance indicators" className="grid grid-cols-1 gap-4 sm:grid-cols-12">
      <Kpi title="Median time to book" value={formatDuration(data.metrics.medianTimeToBookMs)} detail={`${data.metrics.bookingSamples} client timing samples; source: institute-scoped database telemetry, max ${data.metrics.sampleLimit}; not a server transaction benchmark.`} icon={Clock3}/>
      <Kpi title="API / UI error rate" value={errorPercent} detail={`${data.metrics.clientErrorEvents} institute-scoped client error events; rate uses ${data.metrics.httpRequestCount} requests counted in this API process only.`} icon={AlertTriangle}/>
      <Kpi title="Average gate queue time" value={formatDuration(data.metrics.averageGateQueueMs)} detail={`${data.metrics.gateSamples} reported check-in timing samples; source: institute-scoped database telemetry, max ${data.metrics.sampleLimit}.`} icon={Activity}/>
      <Kpi title="Support tickets" value={`${data.metrics.supportOpen} open`} detail={`${data.metrics.supportResolved} resolved/closed · median resolution ${formatDuration(data.metrics.medianSupportResolutionMs)} · scoped to this institute.`} icon={LifeBuoy}/>
    </section>
    <section className="grid gap-4 xl:grid-cols-12">
      <article className="rounded-3xl border border-white bg-white p-5 shadow-sm xl:col-span-4"><div className="flex items-center gap-2"><ShieldCheck size={18} className="text-emerald-700"/><h2 className="font-semibold">Measured readiness checks</h2></div><div className="mt-5 flex items-center gap-2" role="img" aria-label={`${gaugeCount} of ${data.readiness.total} measured readiness checks pass`}><svg viewBox="0 0 220 115" className="h-32 w-full" aria-hidden="true">{data.readiness.ticks.map((on, index) => { const angle = Math.PI + (index / Math.max(1, data.readiness.total - 1)) * Math.PI; const x1 = 110 + Math.cos(angle) * 78; const y1 = 98 + Math.sin(angle) * 78; const x2 = 110 + Math.cos(angle) * 96; const y2 = 98 + Math.sin(angle) * 96; return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} stroke={on ? '#15803D' : '#CBD5E1'} strokeWidth="7" strokeLinecap="round"/> })}<text x="110" y="88" textAnchor="middle" className="fill-slate-900" fontSize="25" fontWeight="700">{gaugeCount}/{data.readiness.total}</text></svg></div><p className="mt-2 text-xs leading-5 text-slate-600">{data.readiness.basis}</p><p className="mt-2 text-xs text-slate-500">Scope: API process · Refreshed {new Date(data.generatedAt).toLocaleString()}</p></article>
      <article className="rounded-3xl border border-white bg-white p-5 shadow-sm xl:col-span-8"><div className="flex flex-wrap items-center justify-between gap-2"><div><h2 className="font-semibold">Per-hostel rollout &amp; health</h2><p className="mt-1 text-sm text-slate-600">Institute-scoped, aggregate telemetry · 7-day window · timing sample cap {data.metrics.sampleLimit} · refreshed {new Date(data.generatedAt).toLocaleString()}</p></div><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">Pilot controls</span></div>
        <div className="mt-4 space-y-3">{data.hostels.map(hostel => <section key={hostel.id} className="rounded-2xl border border-slate-200 p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="font-semibold">{hostel.name}</h3><p className="mt-1 text-xs text-slate-600">Booking timing samples: {eventCounts(hostel.id, 'booking_confirmation_ms')} · Gate completions: {eventCounts(hostel.id, 'gate_queue_ms')} · Client errors: {eventCounts(hostel.id, 'client_error')}</p></div><div className="flex flex-wrap gap-2">{Object.entries(flagLabels).map(([flagKey, label]) => <label key={flagKey} className="flex min-h-10 items-center gap-2 rounded-full border border-slate-200 px-3 text-xs"><input type="checkbox" checked={isEnabled(flagKey, hostel.id)} disabled={toggle.isPending} onChange={event => toggle.mutate({ flagKey, hostelId: hostel.id, enabled: event.target.checked })}/>{label}</label>)}</div></div></section>)}</div>
        {!data.hostels.length && <p className="mt-4 text-sm text-slate-600">No active hostel records are available.</p>}{toggle.isError && <p role="alert" className="mt-3 text-sm text-rose-800">{toggle.error.message}</p>}
      </article>
    </section>
    <p className="text-xs leading-5 text-slate-500">Operational indicators are not institutional SLAs. {data.metrics.telemetrySource} {data.metrics.processMetricsSource} Client timing events are self-reported and must not be used as authoritative booking or gate records.</p>
  </main>
}
