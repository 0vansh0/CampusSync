import { useState } from 'react'

import { Button } from '@/components/ui/button'

import { ErrorState } from '@/components/ui/surfaces'
import { RequestError, useSession } from '@/services/api'
import { queueInterruptedOperation, updateGateOperation } from './gate-operations'

import { Data, Heading, time, useM3, useSave } from './common'



type CheckoutInfo = { booking: { id: string; status: string; startsAt: string; endsAt: string; phaseId: string | null; phase: { name: string; checkoutDeadline: string | null } | null; bed: { label: string; room: { number: string; floor: { label: string; hostel: { id: string; name: string } } } }; admission: { id: string; state: string; checkedInAt: string | null } | null; checkoutRequest: { status: string; plannedDeparture: string; slotId: string | null } | null; checkoutRecords: Array<{ departureAt: string; unresolvedKeys: boolean }>; lateDepartures: Array<{ id:string; status:string; requestedDeparture:string; reason:string; decisionReason:string|null }>; keyCustodies: Array<{ id: string; keyAsset: { code: string; label: string; shared: boolean } }> }; slots: Array<{ id: string; startsAt: string; endsAt: string; capacity: number; instructions: string }> }



export function StudentCheckout({ bookingId }: { bookingId: string }) {

  const data = useM3<CheckoutInfo>('/operations/student/bookings/' + bookingId + '/checkout')

  const [planned, setPlanned] = useState('')

  const [slotId, setSlotId] = useState('')
  const [editing, setEditing] = useState(false)
  const [lateDeparture, setLateDeparture] = useState('')
  const [lateReason, setLateReason] = useState('')

  const save = useSave()

  if (data.isLoading) return <p className="mt-3 text-sm text-slate-500">Loading departure details...</p>

  if (data.isError) return <ErrorState message={data.error.message} />

  const info = data.data

  if (!info) return null

  const { booking } = info

  return <section className="mt-4 border-t border-border pt-4" aria-label="Departure and checkout">

    <h3 className="font-semibold">Departure and checkout</h3>

    {booking.checkoutRecords.length ? <p className="mt-2 text-sm text-emerald-800">Checkout recorded for {time(booking.checkoutRecords[0]!.departureAt)}{booking.checkoutRecords[0]!.unresolvedKeys ? ' · key follow-up is in progress' : ''}.</p>

      : booking.admission?.state === 'CHECKED_IN' ? <>

        <p className="mt-1 text-sm text-slate-600">{booking.phase?.name ?? 'Current phase'} · departure deadline {time(booking.phase?.checkoutDeadline ?? booking.endsAt)}. Return keys to the hostel desk before departure.</p>

        {booking.keyCustodies.length > 0 && <p className="mt-2 text-sm text-amber-800">Keys still in your custody: {booking.keyCustodies.map(key => key.keyAsset.label).join(', ')}. Staff will reconcile them at checkout.</p>}
        {booking.lateDepartures.map(request=><p key={request.id} className="mt-2 rounded-md border border-border bg-slate-50 p-3 text-sm">Late departure request {request.status.toLowerCase()} · {time(request.requestedDeparture)}{request.decisionReason ? ' · '+request.decisionReason : ''}</p>)}
        <form className="mt-3 grid gap-2 rounded-md border border-border p-3 sm:grid-cols-[1fr_2fr_auto] sm:items-end" onSubmit={event=>{event.preventDefault();save.mutate({path:'/operations/student/bookings/'+bookingId+'/late-departure',method:'POST',data:{requestedDeparture:new Date(lateDeparture).toISOString(),reason:lateReason,idempotencyKey:crypto.randomUUID()}})}}><label className="space-y-1 text-sm">Request late departure<input required type="datetime-local" value={lateDeparture} onChange={event=>setLateDeparture(event.target.value)} className="block min-h-10 w-full rounded-md border border-slate-300 px-3"/></label><label className="space-y-1 text-sm">Reason<textarea required minLength={10} maxLength={1000} rows={2} value={lateReason} onChange={event=>setLateReason(event.target.value)} className="block w-full rounded-md border border-slate-300 p-2" placeholder="Tell the hostel office why you need more time."/></label><Button type="submit" variant="outline" disabled={!lateDeparture||lateReason.trim().length<10||save.isPending}>Send for approval</Button></form>

        {booking.checkoutRequest && <><p className="mt-2 rounded-md bg-blue-50 p-3 text-sm text-blue-900">Departure request {booking.checkoutRequest.status.toLowerCase().replaceAll('_',' ')} · {time(booking.checkoutRequest.plannedDeparture)}{info.slots.find(slot=>slot.id===booking.checkoutRequest?.slotId) ? ' · '+info.slots.find(slot=>slot.id===booking.checkoutRequest?.slotId)?.instructions : ''}</p><Button type="button" variant="outline" className="mt-2" onClick={()=>{setPlanned(new Date(booking.checkoutRequest!.plannedDeparture).toISOString().slice(0,16));setSlotId(booking.checkoutRequest!.slotId??'');setEditing(true)}}>Change departure time</Button></>}
        {(!booking.checkoutRequest || editing) && <form className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end" onSubmit={event => { event.preventDefault(); save.mutate({ path: '/operations/student/bookings/'+bookingId+'/checkout', method: 'POST', data: { plannedDeparture: new Date(planned).toISOString(), ...(slotId ? { slotId } : {}), acknowledged: true } }, {onSuccess:()=>setEditing(false)}) }}>

          <label className="space-y-1 text-sm">Planned departure<input required type="datetime-local" value={planned} onChange={event=>setPlanned(event.target.value)} className="block min-h-11 w-full rounded-md border border-slate-300 px-3" /></label>

          <label className="space-y-1 text-sm">Departure time<select value={slotId} onChange={event=>setSlotId(event.target.value)} className="block min-h-11 w-full rounded-md border border-slate-300 px-3"><option value="">No slot selected</option>{info.slots.map(slot=><option key={slot.id} value={slot.id}>{time(slot.startsAt)} - {time(slot.endsAt)}</option>)}</select></label>

          <Button type="submit" disabled={!planned||save.isPending}>Request checkout</Button>

        </form>}

        {save.error && <ErrorState message={save.error.message} />}{save.isSuccess && <p role="status" className="mt-2 text-sm text-emerald-800">Departure request saved. Hostel staff will confirm when you have physically left.</p>}

      </> : <p className="mt-2 text-sm text-slate-600">Checkout opens after staff records your physical admission. If you did not check in, contact the hostel office to close your reservation correctly.</p>}

  </section>

}



type DeskRow = { id: string; reference: string | null; endsAt: string; phase: { name: string; checkoutDeadline: string | null } | null; student: { registrationNo: string; user: { name: string } }; bed: { label: string; room: { number: string; floor: { label: string; hostel: { name: string } } } }; admission: { id: string; checkedInAt: string | null } | null; checkoutRequest: { status: string; plannedDeparture: string } | null; lateDepartures:Array<{requestedDeparture:string;decisionReason:string|null}>; keyCustodies: Array<{ id: string; keyAsset: { code: string; label: string } }> }

type CounterList = { items: Array<{ canIssueKeys: boolean; counter: { id: string; name: string; phase: { name: string } | null; hostel: { name: string; instituteId: string } | null } }> }

type Task = { id: string; status: string; dueAt: string | null; requiredChecklist: string[]; checklist: Array<{ label: string; done: boolean }>; bed: { label: string; room: { number: string } } | null; room: { number: string } | null; phase: { name: string } }



function TaskRow({ task, counterId }: { task: Task; counterId: string }) {

  const [checks,setChecks] = useState<Record<string,boolean>>(() => Object.fromEntries(task.requiredChecklist.map(label => [label, task.checklist.some(item => item.label === label && item.done)])))

  const save = useSave()

  return <li className="rounded-md border border-border bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><strong>{task.bed ? `Room ${task.bed.room.number} · Bed ${task.bed.label}` : `Room ${task.room?.number}`}</strong><span>{task.status.replaceAll('_',' ')}</span></div><p className="mt-1 text-sm text-slate-600">For {task.phase.name} · due {time(task.dueAt)}</p><ul className="mt-3 space-y-2">{task.requiredChecklist.map(label=><li key={label}><label className="flex min-h-10 items-center gap-2 text-sm"><input type="checkbox" checked={!!checks[label]} onChange={event=>setChecks(old=>({...old,[label]:event.target.checked}))}/>{label}</label></li>)}</ul><div className="mt-3 flex flex-wrap gap-2"><Button variant="outline" onClick={()=>save.mutate({path:'/operations/immersion/staff/housekeeping/tasks/'+task.id,method:'PATCH',data:{action:task.status==='PENDING'||task.status==='INSPECTION_FAILED'?'accept':'start'}})}>Accept / start</Button><Button disabled={task.status!=='IN_PROGRESS'||task.requiredChecklist.some(label=>!checks[label])} onClick={()=>save.mutate({path:'/operations/immersion/staff/housekeeping/tasks/'+task.id,method:'PATCH',data:{action:'submit',checklist:task.requiredChecklist.map(label=>({label,done:!!checks[label]}))}})}>Submit for inspection</Button>{task.status==='SUBMITTED'&&<Button variant="outline" disabled={!counterId} onClick={()=>save.mutate({path:'/operations/immersion/staff/housekeeping/tasks/'+task.id+'/inspect',method:'POST',data:{counterId,approved:true,reason:'Room preparation inspection passed.'}})}>Approve inspection</Button>}</div>{save.error&&<p role="alert" className="mt-2 text-sm text-red-700">{save.error.message}</p>}</li>

}

function TaskList({ counterId }: { counterId: string }) {

  return <Data<{items:Task[]}> path="/operations/staff/housekeeping/tasks" render={data=>data.items.length?<ul className="mt-4 space-y-3">{data.items.map(task=><TaskRow key={task.id} task={task} counterId={counterId}/>)}</ul>:<p className="mt-4 rounded-md border border-border bg-white p-5 text-sm text-slate-600">No turnover cleaning tasks are queued yet. A task is created after checkout when the bed has a confirmed next-phase reservation.</p>} />

}



export function CheckoutDesk() {

  const [counterId,setCounterId] = useState('')
  const [instituteId,setInstituteId] = useState('unassigned')

  const [tab,setTab] = useState<'departures'|'housekeeping'>('departures')

  const [selected,setSelected] = useState<Record<string,boolean>>({})

  const [dates,setDates] = useState<Record<string,string>>({})

  const save = useSave()
  const userId = useSession(state => state.session?.user.id ?? '')

  async function submitKeyReturn(custodyId: string) {
    const idempotencyKey = crypto.randomUUID()
    const operation = { idempotencyKey, userId, instituteId, counterId, resourceId: custodyId, type: 'KEY_RETURN' as const }
    try { await queueInterruptedOperation(operation) } catch { /* The online authoritative request may still proceed. */ }
    save.mutate({ path: '/operations/staff/key-returns', method: 'POST', data: { counterId, custodyId, condition: 'GOOD', returnedAt: new Date().toISOString(), idempotencyKey } }, {
      onSuccess: () => void updateGateOperation(idempotencyKey, userId, instituteId, 'RECONCILED', 'Key return confirmed by the server.'),
      onError: error => { if (!(error instanceof RequestError) || error.status !== 503) void updateGateOperation(idempotencyKey, userId, instituteId, 'REVIEW', error.message) },
    })
  }

  async function submitPhysicalCheckout(row: DeskRow) {
    const idempotencyKey = crypto.randomUUID()
    const operation = { idempotencyKey, userId, instituteId, counterId, resourceId: row.id, type: 'CHECK_OUT' as const }
    try { await queueInterruptedOperation(operation) } catch { /* The online authoritative request may still proceed. */ }
    save.mutate({ path: '/operations/staff/checkouts/confirm', method: 'POST', data: { counterId, bookingId: row.id, identityConfirmed: true, departureAt: new Date(dates[row.id]!).toISOString(), idempotencyKey } }, {
      onSuccess: () => void updateGateOperation(idempotencyKey, userId, instituteId, 'RECONCILED', 'Physical departure confirmed by the server.'),
      onError: error => { if (!(error instanceof RequestError) || error.status !== 503) void updateGateOperation(idempotencyKey, userId, instituteId, 'REVIEW', error.message) },
    })
  }

  return <>

    <Heading title="Checkout and turnover desk" detail="Confirm the student's physical departure, reconcile keys, then prepare only beds assigned to the next phase." />

    {save.error && <ErrorState message={save.error.message} />}

    <Data<CounterList> path="/staff/check-in/counters" render={data=><label className="mt-5 block max-w-lg space-y-1 text-sm font-medium">Assigned hostel desk<select className="block min-h-11 w-full rounded-md border border-slate-300 bg-white px-3" value={counterId} onChange={event=>{const item=data.items.find(candidate=>candidate.counter.id===event.target.value);setCounterId(event.target.value);setInstituteId(item?.counter.hostel?.instituteId??'unassigned')}}><option value="">Choose a counter</option>{data.items.map(item=><option key={item.counter.id} value={item.counter.id}>{item.counter.name} · {item.counter.hostel?.name ?? 'Assigned hostel'}{item.counter.phase ? ' · '+item.counter.phase.name : ''}</option>)}</select></label>} />

    <div className="mt-5 flex gap-2 border-b border-border pb-2"><Button variant={tab==='departures'?'default':'outline'} onClick={()=>setTab('departures')}>Departures</Button><Button variant={tab==='housekeeping'?'default':'outline'} onClick={()=>setTab('housekeeping')}>Housekeeping</Button></div>

    {tab==='departures' ? <Data<{items:DeskRow[];total:number}> path="/operations/staff/checkouts" render={data=>data.items.length?<div className="mt-4 space-y-3">{data.items.map(row=><article key={row.id} className="rounded-md border border-border bg-white p-4"><div className="flex flex-wrap justify-between gap-2"><div><h2 className="font-semibold">{row.student.user.name} · {row.student.registrationNo}</h2><p className="text-sm text-slate-600">{row.bed.room.floor.hostel.name} · {row.bed.room.floor.label} · Room {row.bed.room.number} · Bed {row.bed.label}</p><p className="text-sm text-slate-600">{row.phase?.name ?? 'Phase'} · deadline {time(row.phase?.checkoutDeadline ?? row.endsAt)} · {row.checkoutRequest ? 'request '+row.checkoutRequest.status.toLowerCase() : 'no scheduled request'}{row.lateDepartures[0] ? ' · extension approved until '+time(row.lateDepartures[0].requestedDeparture) : ''}</p></div><span className="text-sm text-amber-800">Physical departure needs confirmation</span></div>

      {row.keyCustodies.length>0&&<div className="mt-3 space-y-2 border-t border-border pt-3"><p className="text-sm font-medium">Keys in custody</p>{row.keyCustodies.map(key=><form key={key.id} className="flex flex-wrap items-end gap-2" onSubmit={event=>{event.preventDefault();void submitKeyReturn(key.id)}}><span className="mr-auto text-sm">{key.keyAsset.label} · {key.keyAsset.code}</span><Button type="submit" variant="outline" disabled={!counterId||save.isPending}>Record returned</Button></form>)}</div>}

      <form className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3" onSubmit={event=>{event.preventDefault();void submitPhysicalCheckout(row)}}><label className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" checked={!!selected[row.id]} onChange={event=>setSelected(old=>({...old,[row.id]:event.target.checked}))}/> I verified identity and the student has physically vacated the assigned bed.</label><label className="w-full space-y-1 text-xs sm:w-auto">Actual departure time<input required type="datetime-local" value={dates[row.id]??''} onChange={event=>setDates(old=>({...old,[row.id]:event.target.value}))} className="block min-h-11 rounded-md border border-slate-300 px-3 text-sm"/></label><Button type="submit" disabled={!counterId||!selected[row.id]||!dates[row.id]||save.isPending}>Confirm checkout</Button></form></article>)}</div>:<p className="mt-4 rounded-md border border-border bg-white p-5 text-sm text-slate-600">No students are currently recorded as physically checked in for this hostel.</p>} />

      : <TaskList counterId={counterId} />}

  </>

}
