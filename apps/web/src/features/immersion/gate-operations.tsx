import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, ArrowRight, ClipboardList, KeyRound, RefreshCw, ScanLine, ShieldCheck, Wifi, WifiOff } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, ErrorState, Loading } from '@/components/ui/surfaces'
import { getData, RequestError, useSession } from '@/services/api'
import { authorized } from '@/services/api'
import { Data, Heading, time, useM3 } from './common'
import { useRealtimeStatus } from '@/services/realtime'
import { RealtimeConnectionBadge } from '@/services/realtime'
import { filterOwnedGateOperations, isExpiredResolvedOperation, type GateOperation } from './gate-operation-storage'
export { filterOwnedGateOperations, isExpiredResolvedOperation } from './gate-operation-storage'

type Assignment = { canCheckIn: boolean; canCheckOut: boolean; canIssueKeys: boolean; counter: { id: string; name: string; phase: { name: string } | null; hostel: { name: string; instituteId: string } | null; location: string | null } }
type StaffHomeData = { staff: { title: string; department: { id: string; name: string } | null; counters: Array<{ id: string; name: string; hostelId: string | null; phase: { name: string } | null; canCheckIn: boolean; canIssueKeys: boolean }> } | null; hostel: { name: string } | null }
type StaffArrival = { id: string; reference: string | null; phase: { name: string; number: number } | null; startsAt: string; endsAt: string; student: { registrationNo: string; user: { name: string } }; hostel: { id: string; name: string }; bed: { label: string; room: { number: string; floor: { label: string } } }; admission: { state: string; checkedInAt: string | null } | null; arrivalSlots: Array<{ slot: { startsAt: string; endsAt: string } }> }
type QueueState = 'INTERRUPTED' | 'RECONCILED' | 'REVIEW'
export type { GateOperation } from './gate-operation-storage'

const DB_NAME = 'campussync-gate-operations-v1'
const STORE = 'operations'
const DB_VERSION = 2
const QUEUE_RETENTION_MS = 30 * 24 * 60 * 60 * 1000
function openQueue() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      const store = db.objectStoreNames.contains(STORE) ? request.transaction!.objectStore(STORE) : db.createObjectStore(STORE, { keyPath: 'id' })
      if (!store.indexNames.contains('byUserId')) store.createIndex('byUserId', 'userId', { unique: false })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Local operation storage is unavailable.'))
  })
}
async function queueWrite(operation: GateOperation) {
  if (!operation.userId || !operation.instituteId || !operation.id || !operation.idempotencyKey) throw new Error('Operation ownership information is required.')
  const db = await openQueue()
  try { await new Promise<void>((resolve, reject) => { const tx = db.transaction(STORE, 'readwrite'); tx.objectStore(STORE).put(operation); tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); tx.onabort = () => reject(tx.error) }) }
  finally { db.close() }
}

async function queueRead(userId: string, instituteIds: string | string[], counterIds: string[]) {
  const db = await openQueue()
  try {
    return await new Promise<GateOperation[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const request = store.index('byUserId').getAll(userId)
      let scoped: GateOperation[] = []
      request.onsuccess = () => {
        const records = request.result as GateOperation[]
        const cutoff = Date.now() - QUEUE_RETENTION_MS
        for (const item of records) if (isExpiredResolvedOperation(item, cutoff)) store.delete(item.id)
        scoped = filterOwnedGateOperations(records.filter(item => !isExpiredResolvedOperation(item, cutoff)), userId, instituteIds, counterIds)
      }
      request.onerror = () => reject(request.error)
      tx.oncomplete = () => resolve(scoped)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function queueInterruptedOperation(input: Omit<GateOperation, 'id' | 'status' | 'createdAt' | 'updatedAt'>) {
  const existing = (await queueRead(input.userId, input.instituteId, [input.counterId])).find(item => item.idempotencyKey === input.idempotencyKey)
  await queueWrite({ ...input, id: existing?.id ?? `${input.userId}:${input.instituteId}:${input.idempotencyKey}`, status: existing?.status ?? 'INTERRUPTED', createdAt: existing?.createdAt ?? new Date().toISOString(), updatedAt: new Date().toISOString() })
}

export async function updateGateOperation(id: string, userId: string, instituteId: string, status: QueueState, result?: string) {
  const db = await openQueue()
  let ownedOperation: GateOperation | undefined
  try { ownedOperation = await new Promise<GateOperation | undefined>((resolve, reject) => { const request = db.transaction(STORE).objectStore(STORE).index('byUserId').getAll(userId); request.onsuccess = () => resolve((request.result as GateOperation[]).find(item => (item.id === id || item.idempotencyKey === id) && item.instituteId === instituteId)); request.onerror = () => reject(request.error) }) }
  finally { db.close() }
  const operation = ownedOperation
  if (operation) await updateQueueOperation(operation, status, result)
}

async function updateQueueOperation(operation: GateOperation, status: QueueState, result?: string) {
  await queueWrite({ ...operation, status, result, updatedAt: new Date().toISOString() })
}

function ConnectionStatus() {
  const [state, setState] = useState<'checking' | 'online' | 'browser-offline' | 'backend-unavailable' | 'session-expired'>('checking')
  const check = useCallback(async () => {
    if (!navigator.onLine) { setState('browser-offline'); return }
    setState('checking')
    try { await authorized('/health', { method: 'GET' }); setState('online') }
    catch (error) { setState(error instanceof RequestError && error.status === 401 ? 'session-expired' : 'backend-unavailable') }
  }, [])
  useEffect(() => { void check(); const online = () => void check(); const offline = () => setState('browser-offline'); window.addEventListener('online', online); window.addEventListener('offline', offline); return () => { window.removeEventListener('online', online); window.removeEventListener('offline', offline) } }, [check])
  const isOnline = state === 'online'
  const message = state === 'checking' ? 'Checking service…' : state === 'online' ? 'Service connected' : state === 'browser-offline' ? 'Browser offline · live checks paused' : state === 'session-expired' ? 'Session expired · sign in again' : 'Backend unavailable or slow · live checks paused'
  return <div role="status" className={'inline-flex min-h-11 items-center gap-2 rounded-full px-4 text-sm font-semibold ' + (isOnline ? 'bg-emerald-50 text-emerald-800' : 'bg-amber-50 text-amber-900')}><span className={'size-2 rounded-full ' + (isOnline ? 'bg-emerald-600' : 'bg-amber-500')} />{isOnline ? <Wifi size={16} aria-hidden="true" /> : <WifiOff size={16} aria-hidden="true" />}{message}</div>
}

function StaffCommandHome({ assignments, home }: { assignments: Assignment[]; home: StaffHomeData }) {
  const user = useSession(state => state.session?.user)
  const [pendingOperations, setPendingOperations] = useState<GateOperation[]>([])
  const [queueError, setQueueError] = useState('')
  const instituteIds = [...new Set(assignments.map(item => item.counter.hostel?.instituteId ?? 'unassigned'))]
  const counterIds = assignments.map(item => item.counter.id)
  const refreshQueue = useCallback(() => {
    if (!user) return
    void queueRead(user.id, instituteIds, counterIds).then(items => {
      setPendingOperations(items.filter(item => item.status === 'INTERRUPTED' || item.status === 'REVIEW'))
      setQueueError('')
    }).catch(() => setQueueError('Pending device operations could not be checked. Open the synchronization queue to retry.'))
  }, [user?.id, instituteIds.join('|'), counterIds.join('|')])
  useEffect(() => {
    refreshQueue()
    window.addEventListener('focus', refreshQueue)
    return () => window.removeEventListener('focus', refreshQueue)
  }, [refreshQueue])
  const hasHostel = !!home.hostel
  const hasDepartment = !!home.staff?.department
  const hasGate = assignments.length > 0
  return <>
    <Heading title="Staff command home" detail="Your operational workspace is based on the assignments attached to your staff account. Each action is re-authorized by the service when used." />
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><div className="flex flex-wrap items-center gap-2"><ConnectionStatus /><RealtimeConnectionBadge /></div><Link to="/staff/gate/queue" className="inline-flex min-h-11 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50"><ClipboardList size={17} aria-hidden="true" /> Synchronization queue</Link></div>
    {queueError && <div role="alert" className="mt-4 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><p className="font-semibold">Pending operations status is unknown</p><p className="mt-1">{queueError}</p></div>}
    {!queueError && pendingOperations.length > 0 && <section role="alert" className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 p-4 text-amber-950"><div><p className="font-semibold">Unresolved device operations: {pendingOperations.length}</p><p className="mt-1 text-sm">{pendingOperations.filter(item => item.status === 'INTERRUPTED').length} interrupted · {pendingOperations.filter(item => item.status === 'REVIEW').length} require staff review. No physical action is assumed complete.</p></div><Link to="/staff/gate/queue" className="inline-flex min-h-11 items-center rounded-full bg-slate-900 px-4 text-sm font-semibold text-white">Review operations</Link></section>}
    <section aria-label="Your operational assignment" className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"><h2 className="font-semibold">Your assignment</h2><dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3"><div><dt className="text-xs text-slate-500">Role</dt><dd className="mt-1 font-medium">{home.staff?.title ?? 'Staff'}</dd></div><div><dt className="text-xs text-slate-500">Department</dt><dd className="mt-1 font-medium">{home.staff?.department?.name ?? 'No department assignment'}</dd></div><div><dt className="text-xs text-slate-500">Hostel</dt><dd className="mt-1 font-medium">{home.hostel?.name ?? 'No primary hostel assignment'}</dd></div></dl>
      <nav aria-label="Assigned staff operations" className="mt-4 flex flex-wrap gap-2">{hasGate && <><Link to="/staff/check-in" className="inline-flex min-h-12 items-center gap-2 rounded-xl bg-[#052C65] px-4 text-sm font-semibold text-white"><ScanLine size={18} aria-hidden="true" /> Scan or find student</Link><Link to="/staff/check-out" className="inline-flex min-h-12 items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800"><ArrowRight size={17} aria-hidden="true" /> Checkout and turnover</Link></>}{hasHostel && <Link to="/staff/hostel" className="inline-flex min-h-12 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800">Hostel operations</Link>}{hasDepartment && <Link to="/staff/hostel/maintenance" className="inline-flex min-h-12 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800">Maintenance workspace</Link>}</nav>
    </section>
    {hasGate ? <div className="mt-5 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{assignments.map(item => <Card key={item.counter.id} className="flex flex-col gap-3 p-5"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{item.counter.phase?.name ?? 'Assigned phase'}</p><h2 className="mt-1 text-lg font-semibold">{item.counter.name}</h2><p className="text-sm text-slate-600">{item.counter.hostel?.name ?? 'Institute counter'}{item.counter.location ? ` · ${item.counter.location}` : ''}</p></div><div className="flex flex-wrap gap-2">{item.canCheckIn && <Link className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-[#052C65] px-4 text-sm font-semibold text-white hover:bg-[#073982]" to="/staff/check-in"><ScanLine size={18} aria-hidden="true" /> Open counter</Link>}{item.canCheckOut && <Link className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50" to="/staff/check-out">Checkout</Link>}</div>{item.canIssueKeys && <p className="flex items-center gap-2 text-xs text-slate-500"><KeyRound size={14} aria-hidden="true" /> Key custody enabled for this counter</p>}</Card>)}</div> : !hasHostel && !hasDepartment && <Card className="mt-5 p-5"><p className="font-semibold">No active operational assignment</p><p className="mt-1 text-sm text-slate-600">Ask an administrator to attach your staff profile to a hostel, department, or counter.</p></Card>}
    {hasGate && <Data<{ items: StaffArrival[] }> path="/staff/arrival-queue" render={queue => <section aria-label="Expected arrivals" className="mt-5 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm"><div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-semibold">Expected arrivals</h2><p className="mt-1 text-sm text-slate-600">Confirmed reservations for your assigned hostel and phase. This list does not represent physical admission.</p></div><span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700">{queue.items.length} confirmed</span></div>{queue.items.length ? <ul className="mt-3 divide-y divide-slate-100">{queue.items.map(item => <li key={item.id} className="grid gap-1 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center"><div><p className="font-medium">{item.student.user.name} · {item.student.registrationNo}</p><p className="text-slate-600">{item.hostel.name} · {item.bed.room.floor.label} · Room {item.bed.room.number} · Bed {item.bed.label}</p><p className="text-xs text-slate-500">{item.phase?.name ?? 'Assigned phase'} · Booking {item.reference ?? 'Reference unavailable'}{item.arrivalSlots[0] ? ` · Arrival ${time(item.arrivalSlots[0].slot.startsAt)}–${time(item.arrivalSlots[0].slot.endsAt)}` : ' · No arrival slot recorded'}</p></div><span className={'w-fit rounded-full px-2.5 py-1 text-xs font-semibold ' + (item.admission?.checkedInAt ? 'bg-emerald-50 text-emerald-800' : 'bg-blue-50 text-blue-800')}>{item.admission?.checkedInAt ? 'Physically checked in' : 'Expected arrival'}</span></li>)}</ul> : <p className="mt-3 text-sm text-slate-600">No confirmed reservations are assigned to this counter scope.</p>}</section>} />}
    <Card className="mt-5 flex items-start gap-3 border-amber-200 bg-amber-50/70 p-4"><ShieldCheck className="mt-0.5 shrink-0 text-amber-800" size={18} aria-hidden="true" /><p className="text-sm leading-6 text-amber-950">QR decoding is not admission approval. Verify identity, confirm current room readiness, and wait for the server-confirmed result before admitting a student or handing over a key.</p></Card>
  </>
}

export function GateStaffHome() {
  return <>
    <Data<{ items: Assignment[] }> path="/staff/check-in/counters" render={data => <StaffDashboard assignments={data.items} />} />
  </>
}

function StaffDashboard({ assignments }: { assignments: Assignment[] }) {
  const userId = useSession(state => state.session?.user.id)
  const realtime = useRealtimeStatus()
  const query = useQuery({
    // Keep the canonical staff path in the shared realtime query-key space,
    // while requesting its actual /api/staff/dashboard endpoint.
    queryKey: ['immersion', userId, '/staff/dashboard'],
    enabled: !!userId,
    queryFn: ({ signal }) => getData<StaffHomeData>('/staff/dashboard', signal),
    staleTime: 8_000,
    refetchInterval: realtime.state !== 'live' ? 20_000 : false,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  })
  if (query.isLoading) return <Loading />
  if (query.isError) return <ErrorState message={query.error.message} retry={() => void query.refetch()} />
  return query.data ? <StaffCommandHome assignments={assignments} home={query.data} /> : null
}

export function GateSyncQueue() {
  const user = useSession(state => state.session?.user)
  const assignments = useM3<{ items: Assignment[] }>('/staff/check-in/counters')
  const [items, setItems] = useState<GateOperation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [syncing, setSyncing] = useState(false)
  const refresh = useCallback(async () => {
    if (!user) return
    setLoading(true)
    if (!assignments.data) { setLoading(false); return }
    const instituteIds = [...new Set(assignments.data.items.map(item => item.counter.hostel?.instituteId ?? 'unassigned'))]
    const counterIds = assignments.data.items.map(item => item.counter.id)
    try { setItems(await queueRead(user.id, instituteIds, counterIds)); setError('') } catch (cause) { setError(cause instanceof Error ? cause.message : 'Local queue is unavailable.') } finally { setLoading(false) }
  }, [user, assignments.data])
  useEffect(() => { void refresh() }, [refresh])
  const sync = async () => {
    if (!user) return
    setSyncing(true); setError('')
    try {
      const pending = items.filter(item => item.status === 'INTERRUPTED')
      for (const item of pending) {
        try {
          const result = await authorized<{ status: 'COMMITTED' | 'NOT_COMMITTED'; operation?: string; reference?: string }>(`/immersion/staff/gate/operations/${encodeURIComponent(item.idempotencyKey)}?counterId=${encodeURIComponent(item.counterId)}`)
          await updateQueueOperation(item, result.status === 'COMMITTED' ? 'RECONCILED' : 'REVIEW', result.status === 'COMMITTED' ? `${result.operation ?? 'Operation'} confirmed by server${result.reference ? ` · ${result.reference}` : ''}.` : 'No committed result was found. Re-scan or look up the current record and perform a fresh online verification; queued work is never replayed automatically.')
        } catch (cause) { setError(cause instanceof Error ? cause.message : 'Synchronization could not complete.'); break }
      }
      await refresh()
    } finally { setSyncing(false) }
  }
  if (loading || assignments.isLoading) return <Loading />
  if (assignments.isError) return <ErrorState message={assignments.error.message} retry={() => void assignments.refetch()} />
  return <>
    <Heading title="Synchronization queue" detail="Only operation references and idempotency identifiers are kept on this device. No raw QR credential, student name, roll number or session token is stored here." actions={<Link className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-slate-700 hover:bg-white" to="/staff/gate"><ArrowLeft size={16} aria-hidden="true" /> Gate operations</Link>} />
    {error && <div className="mt-4"><ErrorState message={error} retry={() => void refresh()} /></div>}
    <div className="mt-4 flex flex-wrap items-center justify-between gap-3"><p className="text-sm text-slate-600">{items.filter(item => item.status === 'INTERRUPTED').length} interrupted · {items.filter(item => item.status === 'REVIEW').length} need review · {items.filter(item => item.status === 'RECONCILED').length} reconciled</p><Button type="button" disabled={syncing || !items.some(item => item.status === 'INTERRUPTED')} onClick={() => void sync()}><RefreshCw size={16} aria-hidden="true" className={syncing ? 'animate-spin' : ''} /> {syncing ? 'Checking server…' : 'Sync now'}</Button></div>
    {items.length ? <ul className="mt-4 space-y-3">{items.map(item => <li key={item.id} className="rounded-2xl border border-slate-200 bg-white p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{item.type.replaceAll('_', ' ')}</strong><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">{item.status === 'RECONCILED' ? 'Server result found' : item.status === 'REVIEW' ? 'Review required' : 'Interrupted · not confirmed'}</span></div><p className="mt-1 break-all text-xs text-slate-500">Resource {item.resourceId} · {new Date(item.createdAt).toLocaleString()}</p>{item.result && <p className="mt-2 text-sm text-slate-700">{item.result}</p>}</li>)}</ul> : <Card className="mt-4 p-5 text-sm text-slate-600">No local operation records are waiting for reconciliation.</Card>}
    <p className="mt-4 text-xs leading-5 text-slate-500">Local queue data is device storage, scoped to this signed-in staff account and retained for up to 30 days. It does not authorize offline admission, departure or key changes.</p>
  </>
}
