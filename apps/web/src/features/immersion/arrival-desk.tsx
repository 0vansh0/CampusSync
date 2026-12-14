import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, ErrorState } from '@/components/ui/surfaces'
import { authorized, RequestError, useSession } from '@/services/api'
import { queueInterruptedOperation, updateGateOperation } from './gate-operations'
import { Data, Heading, Phase, time, useSave } from './common'

type Counter = { id: string; canIssueKeys: boolean; counter: { id: string; name: string; code: string; location: string | null; hostel: { name: string; instituteId: string } | null; phase: { name: string } | null } }
type Reservation = { id: string; reference: string | null; phase: string | null; phaseId: string; bedId: string; accommodationStartsAt: string; accommodationEndsAt: string;
  student: { name: string; rollNumber: string; programme: string; semester: string | null }; hostel: string; block: string | null; floor: string; room: string; bed: string }
type Admission = { id: string; state: string; checkedInAt: string }
type KeyChoice = { id: string; code: string; label: string; shared: boolean; status: string; custody: Array<{ id: string; bookingId: string; admissionId: string }> }

function KeyIssue({ counterId, bookingId, admissionId, instituteId }: { counterId: string; bookingId: string; admissionId: string; instituteId: string }) {
  const [keyId,setKeyId] = useState('')
  const userId = useSession(state => state.session?.user.id ?? '')
  const save = useSave()
  return <div className="space-y-2 border-t border-border pt-3"><h3 className="font-medium">Room key</h3><Data<{ items: KeyChoice[] }> path={`/immersion/staff/keys?counterId=${encodeURIComponent(counterId)}&bookingId=${encodeURIComponent(bookingId)}`} render={data => {
    const available = data.items.filter(item => !item.custody.length || (item.shared && item.custody.some(custody => custody.bookingId === bookingId && custody.admissionId === admissionId)))
    return available.length ? <div className="flex flex-wrap items-end gap-2"><label className="min-w-52 flex-1 space-y-1 text-sm">Available key<select className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3" value={keyId} onChange={event => setKeyId(event.target.value)}><option value="">Select a key</option>{available.map(item => <option key={item.id} value={item.id}>{item.label} · {item.code}{item.shared ? ' · shared' : ''}</option>)}</select></label><Button type="button" disabled={!keyId || save.isPending} onClick={async () => { const idempotencyKey = crypto.randomUUID(); const record = { idempotencyKey, userId, instituteId, counterId, resourceId: bookingId, type: 'KEY_ISSUE' as const }; try { await queueInterruptedOperation(record) } catch { /* Online operation may proceed; local reconciliation will be unavailable on this device. */ } save.mutate({ path: '/staff/keys/issue', method: 'POST', data: { counterId, bookingId, admissionId, keyAssetId: keyId, acknowledged: true, idempotencyKey } }, { onSuccess: () => void updateGateOperation(idempotencyKey, userId, instituteId, 'RECONCILED', 'Key handover confirmed by the server.'), onError: error => { if (!(error instanceof RequestError) || error.status !== 503) void updateGateOperation(idempotencyKey, userId, instituteId, 'REVIEW', error.message) } }) }}>Issue key</Button>{save.isSuccess && <p role="status" className="w-full text-sm text-emerald-800">Key custody recorded.</p>}</div> : <p className="text-sm text-slate-600">No available keys are registered for this room.</p>
  }} />{save.error && <ErrorState message={save.error.message} />}</div>
}

export default function ArrivalDesk() {
  const [counterId,setCounterId] = useState('')
  const [instituteId,setInstituteId] = useState('unassigned')
  const [canIssueKeys,setCanIssueKeys] = useState(false)
  const [raw,setRaw] = useState('')
  const [token,setToken] = useState('')
  const [verification,setVerification] = useState<'QR'|'MANUAL'>('MANUAL')
  const [reservation,setReservation] = useState<Reservation | null>(null)
  const [identity,setIdentity] = useState(false)
  const [admission,setAdmission] = useState<Admission | null>(null)
  const [scanner,setScanner] = useState(false)
  const [cameraError,setCameraError] = useState('')
  const [readiness,setReadiness] = useState<'READY'|'NOT_READY'|'BLOCKED'>('READY')
  const [reason,setReason] = useState('Room checked and ready for arrival.')
  const userId = useSession(state => state.session?.user.id ?? '')
  const save = useSave<{ valid?: boolean; reservation?: Reservation; state?: string; checkedInAt?: string; id?: string }>(data => {
    if (data?.valid && data.reservation) { setReservation(data.reservation); setAdmission(null); setIdentity(false) }
    else if (data?.state === 'CHECKED_IN' && data.id && data.checkedInAt) setAdmission({ id: data.id, state: data.state, checkedInAt: data.checkedInAt })
  })
  useEffect(() => {
    if (!scanner || !counterId) return
    let active = true
    let reader: import('html5-qrcode').Html5Qrcode | undefined
    void import('html5-qrcode').then(({ Html5Qrcode }) => {
      if (!active) return
      reader = new Html5Qrcode('campussync-arrival-qr')
      return reader.start({ facingMode: 'environment' }, { fps: 8, qrbox: { width: 220, height: 220 } }, value => {
        if (!active) return
        try { const data = JSON.parse(value) as { v?: number; t?: string }; if (data.v === 1 && data.t) { setToken(data.t); setVerification('QR'); setRaw(value); setScanner(false) } }
        catch { setCameraError('This QR code is not a CampusSync allotment pass.') }
      }, () => undefined)
    }).catch(() => setCameraError('Camera access is unavailable. Enter the booking reference to continue.'))
    return () => { active = false; if (reader) { void reader.stop().catch(() => undefined); reader.clear() } }
  }, [scanner,counterId])

  const lookup = async () => {
    try {
      if (verification === 'QR' && token) {
        const result = await authorized<{ valid: boolean; reservation: Reservation }>('/immersion/staff/passes/verify', { method: 'POST', body: JSON.stringify({ counterId, token }) })
        setReservation(result.reservation); setAdmission(null); setIdentity(false)
      } else {
        const query = new URLSearchParams({ counterId, value: raw.trim() })
        const result = await authorized<Reservation>('/immersion/staff/lookup?' + query)
        setReservation(result); setVerification('MANUAL'); setToken(''); setAdmission(null); setIdentity(false)
      }
    } catch (error) { setReservation(null); setToken(''); setLookupError(error instanceof Error ? error.message : 'Could not verify this reservation.') }
  }
  const [lookupError,setLookupError] = useState('')

  return <>
    <Heading title="Hostel arrival desk" detail="Verify a current allotment pass or look up a confirmed reservation. Check identity and room readiness before admitting a student." />
    <Data<{ items: Counter[] }> path="/staff/check-in/counters" render={data => <>
      {!data.items.length ? <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">No active check-in counter is assigned to your staff profile. Ask an administrator to assign a counter.</p> : <>
        <label className="block max-w-xl space-y-1 text-sm font-medium">Assigned check-in counter<select className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3" value={counterId} onChange={event => { const item = data.items.find(x => x.counter.id === event.target.value); setCounterId(event.target.value); setInstituteId(item?.counter.hostel?.instituteId ?? 'unassigned'); setCanIssueKeys(item?.canIssueKeys ?? false); setReservation(null); setAdmission(null); setToken(''); setRaw('') }}><option value="">Choose a counter</option>{data.items.map(item => <option key={item.counter.id} value={item.counter.id}>{item.counter.name} · {item.counter.hostel?.name ?? 'Central'}{item.counter.location ? ' · '+item.counter.location : ''}</option>)}</select></label>
        {!!counterId && <div className="grid gap-4 xl:grid-cols-2">
          <Card className="space-y-4 p-5"><h2 className="font-semibold">Find a reservation</h2>
            <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" onClick={() => { setScanner(value => !value); setCameraError('') }}>{scanner ? 'Stop camera' : 'Scan pass QR'}</Button><span className="self-center text-xs text-slate-600">Camera access is optional; manual lookup is available.</span></div>
            {scanner && <div id="campussync-arrival-qr" className="max-w-sm overflow-hidden rounded-lg" aria-label="QR scanner" />}{cameraError && <p role="alert" className="text-sm text-amber-800">{cameraError}</p>}
            <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); setVerification('MANUAL'); setToken(''); void lookup() }}><label className="min-w-56 flex-1 space-y-1 text-sm font-medium">Exact booking reference or roll number<input className="block min-h-11 w-full rounded-md border border-slate-300 px-3 font-normal" value={raw} onChange={event => setRaw(event.target.value)} required /></label><Button type="submit" disabled={!raw.trim() || save.isPending}>Look up</Button></form>
            {token && <div className="flex gap-2"><span className="self-center text-sm">QR scanned. Verify it with the server before proceeding.</span><Button type="button" onClick={() => void lookup()} disabled={save.isPending}>Verify pass</Button></div>}
            {lookupError && <ErrorState message={lookupError} />}{save.error && <ErrorState message={save.error.message} />}
          </Card>
          <Card className="space-y-4 p-5"><h2 className="font-semibold">Student and reservation</h2>{reservation ? <>
            <div className="flex items-start justify-between gap-2"><div><p className="text-lg font-semibold">{reservation.student.name}</p><p className="text-sm text-slate-600">{reservation.student.rollNumber} · {reservation.student.programme}{reservation.student.semester ? ' · '+reservation.student.semester : ''}</p></div><Phase value={reservation.phase ?? 'CONFIRMED'} /></div>
            <dl className="grid grid-cols-2 gap-3 border-y border-border py-3 text-sm"><div><dt className="text-xs text-slate-500">Hostel</dt><dd>{reservation.hostel}</dd></div><div><dt className="text-xs text-slate-500">Room and bed</dt><dd>{reservation.room} · {reservation.bed}</dd></div><div><dt className="text-xs text-slate-500">Floor / block</dt><dd>{reservation.floor}{reservation.block ? ' · '+reservation.block : ''}</dd></div><div><dt className="text-xs text-slate-500">Accommodation</dt><dd>{time(reservation.accommodationStartsAt)} – {time(reservation.accommodationEndsAt)}</dd></div></dl>
            {!admission ? <>
              <label className="flex items-start gap-2 text-sm"><input className="mt-1" type="checkbox" checked={identity} onChange={event => setIdentity(event.target.checked)} />I checked the student’s institute identity against the displayed name and roll number.</label>
              <Button type="button" disabled={!identity || save.isPending} onClick={async () => { const idempotencyKey = crypto.randomUUID(); const record = { idempotencyKey, userId, instituteId, counterId, resourceId: reservation.id, type: 'CHECK_IN' as const }; try { await queueInterruptedOperation(record) } catch { setLookupError('This device could not save a recovery reference. The server will still verify the online request.') } save.mutate({ path: '/staff/check-in', method: 'POST', data: { counterId, ...(verification === 'QR' ? { token } : { bookingReference: reservation.reference ?? undefined }), identityConfirmed: true, verificationMethod: verification, idempotencyKey } }, { onSuccess: () => void updateGateOperation(idempotencyKey, userId, instituteId, 'RECONCILED', 'Physical admission confirmed by the server.'), onError: error => { if (!(error instanceof RequestError) || error.status !== 503) void updateGateOperation(idempotencyKey, userId, instituteId, 'REVIEW', error.message) } }) }}>Complete check-in</Button>
              <div className="space-y-2 border-t border-border pt-3"><p className="text-sm font-medium">Record assigned room readiness</p><div className="flex flex-wrap gap-2"><select aria-label="Room readiness status" className="min-h-10 rounded-md border border-slate-300 bg-white px-3" value={readiness} onChange={event => setReadiness(event.target.value as typeof readiness)}><option value="READY">Ready</option><option value="NOT_READY">Not ready</option><option value="BLOCKED">Blocked</option></select><input aria-label="Readiness note" className="min-h-10 min-w-40 flex-1 rounded-md border border-slate-300 px-3 text-sm" value={reason} onChange={event => setReason(event.target.value)} /><Button type="button" variant="outline" disabled={save.isPending || reason.trim().length < 3} onClick={() => save.mutate({ path: '/staff/readiness', method: 'POST', data: { counterId, phaseId: reservation.phaseId, bedId: reservation.bedId, status: readiness, reason } })}>Save readiness</Button></div><p className="text-xs text-slate-500">Readiness checks can be submitted before check-in; the server still blocks admission when the room is not ready.</p></div>
            </> : <><p role="status" className="rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900">Check-in recorded at {time(admission.checkedInAt)}. Admission reference: {admission.id}</p>{canIssueKeys && <KeyIssue counterId={counterId} bookingId={reservation.id} admissionId={admission.id} instituteId={instituteId} />}<Button type="button" variant="outline" onClick={() => { setReservation(null); setAdmission(null); setRaw(''); setToken(''); setIdentity(false); setLookupError('') }}>Process next student</Button></>}
          </> : <p className="text-sm text-slate-600">Scan a pass or look up a reservation to see the assigned student and bed.</p>}</Card>
        </div>}
      </>}
    </>} />
  </>
}
