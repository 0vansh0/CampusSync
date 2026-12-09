import { useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { CalendarDays, Check, Clock3, GraduationCap, Layers3, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ErrorState, Input, Table } from '@/components/ui/surfaces'
import { authorized } from '@/services/api'
import { Picker, type Resource, textareaClass } from '@/features/hostels/inventory'
import { AcademicSelect, adminRoot, apiRoot, CapacityTable, Data, endpoint, Field, fromLocal, Heading, human, LinkButton, localInput, pools, selectClass, time, useM3, useSave, type Capacity, type Event, type Named, type Page } from './common'

const sections = ['Basic information','Student eligibility','Schedule','Hostel allocation','Capacity and policies','Review','Publish']
const scheduleFields = [
  ['arrival','Campus arrival'], ['departure','Campus departure'], ['accommodationStart','Accommodation begins'], ['accommodationEnd','Accommodation ends'],
  ['registrationDeadline','Registration deadline'], ['bookingOpen','Booking opens'], ['bookingClose','Booking closes'], ['checkInOpen','Check-in opens'], ['checkInClose','Check-in closes'],
] as const

export interface Policy {
  mode: string; individual: boolean; groups: boolean; maxGroupSize: number; maxActive: number; roomCapacities: number[];
  hostelIds: string[]; holdMinutes: number; waitlist: boolean; waitlistOfferMinutes: number; swapInvitationMinutes: number; cancellation: string; roomChanges: string; priority: string; specialRules: string;
  roommateInvitationsEnabled: boolean; invitationExpirationMinutes: number; maxPendingInvitations: number; crossProgrammeRoommates: boolean; crossBatchRoommates: boolean; temporaryRoommatePriorityEnabled: boolean; priorityClaimMinutes: number;
}
const defaultPolicy: Policy = { mode: 'FIRST_COME', individual: true, groups: false, maxGroupSize: 6, maxActive: 1, roomCapacities: [], hostelIds: [],
  holdMinutes: 10, waitlist: false, waitlistOfferMinutes: 30, swapInvitationMinutes: 1440, cancellation: '', roomChanges: '', priority: '', specialRules: '', roommateInvitationsEnabled: true, invitationExpirationMinutes: 60, maxPendingInvitations: 5, crossProgrammeRoommates: false, crossBatchRoommates: true, temporaryRoommatePriorityEnabled: false, priorityClaimMinutes: 10 }
type Scope = { kind: string; id: string; category?: string; pool?: string; exclude?: boolean }
type Reserve = { pool: string; category: string; amount: { count?: number; percent?: number } }
export interface Draft {
  wizardStep?: number;
  name: string; programmeId: string; description: string; location: string; timezone: string; sessionId?: string; semesterId?: string;
  instructions: string; emergencyContact: string; batchIds: string[]; schedule: Record<string,string>; scopes: Scope[];
  reserves: Reserve[]; expectedAttendance: number; policy: Policy;
}
interface Candidate { id: string; hostel: string; room: string; label: string; category: string; pool: string; conflict: string | null }
interface Preview { token: string; counts: Capacity[]; beds: Candidate[]; bedCount: number; conflicts: Candidate[]; conflictCount: number; errors: string[]; warnings: string[]; pending: number }
const initial: Draft = { name: '', programmeId: '', description: '', location: '', timezone: 'Asia/Kolkata', instructions: '', emergencyContact: '',
  batchIds: [], schedule: {}, scopes: [], reserves: [], expectedAttendance: 0, policy: defaultPolicy }

export function PolicyFields({ value, onChange }: { value: Policy; onChange: (next: Policy) => void }) {
  const set = <K extends keyof Policy,>(key: K, next: Policy[K]) => onChange({ ...value, [key]: next })
  return <div className="grid gap-4 sm:grid-cols-2">
    <Field label="Allocation mode"><select className={selectClass} value={value.mode} onChange={event => set('mode', event.target.value)}>
      {['FIRST_COME','BATCH_PRIORITY','PREFERENCE'].map(mode => <option key={mode} value={mode}>{human(mode)}</option>)}
    </select></Field>
    <Field label="Booking hold minutes"><Input type="number" min={1} max={120} value={value.holdMinutes} onChange={event => set('holdMinutes', Number(event.target.value))} /></Field>
    <Field label="Waitlist offer validity (minutes)" hint="Demonstration default is 30 minutes. Configure the applicable institutional policy."><Input type="number" min={5} max={1440} value={value.waitlistOfferMinutes ?? 30} onChange={event => set('waitlistOfferMinutes', Number(event.target.value))} /></Field>
    <Field label="Room swap invitation expiry (minutes)"><Input type="number" min={5} max={10080} value={value.swapInvitationMinutes ?? 1440} onChange={event => set('swapInvitationMinutes', Number(event.target.value))} /></Field>
    <Field label="Maximum group size"><Input type="number" min={1} max={32} value={value.maxGroupSize} onChange={event => set('maxGroupSize', Number(event.target.value))} /></Field>
    <Field label="Maximum active allocations per student"><Input type="number" min={1} max={5} value={value.maxActive} onChange={event => set('maxActive', Number(event.target.value))} /></Field>
    <Field label="Allowed room capacities" hint="Comma-separated. Leave blank for any capacity."><Input defaultValue={value.roomCapacities.join(',')} onBlur={event => set('roomCapacities', event.target.value.split(',').map(item => item.trim()).filter(Boolean).map(Number))} /></Field>
    <Field label="Allowed hostels" hint="Optional. Add individual hostels to restrict this policy.">
      <span className="sr-only">{value.hostelIds.length} selected</span>
    </Field>
    <div className="sm:col-span-2"><Picker resource="hostels" label="Add allowed hostel" value="" onChange={id => { if (id && !value.hostelIds.includes(id)) set('hostelIds', [...value.hostelIds,id]) }} />
      {!!value.hostelIds.length && <Button type="button" variant="ghost" onClick={() => set('hostelIds', [])}>Clear {value.hostelIds.length} allowed hostels</Button>}
    </div>
    {([['individual','Allow individual booking'],['roommateInvitationsEnabled','Allow roommate invitations'],['crossProgrammeRoommates','Allow cross-programme roommates'],['crossBatchRoommates','Allow cross-batch roommates'],['waitlist','Enable individual waitlist']] as const).map(([key,label]) =>
      <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value[key]} onChange={event => set(key,event.target.checked)} /> {label}</label>)}
    <Field label="Invitation expiry (minutes)"><Input type="number" min={5} max={10080} value={value.invitationExpirationMinutes} onChange={event => set('invitationExpirationMinutes',Number(event.target.value))}/></Field>
    <Field label="Maximum pending invitations"><Input type="number" min={1} max={20} value={value.maxPendingInvitations} onChange={event => set('maxPendingInvitations',Number(event.target.value))}/></Field>
    <p className="text-xs text-slate-500 sm:col-span-2">Temporary roommate priority is disabled. Room invitations do not hold or guarantee beds.</p>
    {([['cancellation','Cancellation policy'],['roomChanges','Room change rules'],['priority','Booking priorities'],['specialRules','Special accommodation rules']] as const).map(([key,label]) =>
      <Field key={key} label={label}><textarea className={textareaClass} value={value[key]} onChange={event => set(key,event.target.value)} /></Field>)}
  </div>
}

export function Wizard({ eventId }: { eventId?: string }) {
  return eventId ? <Data<Event & { draft?: Draft }> path={'/admin/events/' + eventId}
    render={event => <WizardForm key={event.id} event={event} />} /> : <WizardForm />
}

function WizardForm({ event }: { event?: Event & { draft?: Draft } }) {
  const navigate = useNavigate()
  const reduceMotion = useReducedMotion()
  const [draft, setDraft] = useState<Draft>({ ...initial, ...event?.draft })
  const [id, setId] = useState(event?.id)
  const [step, setStep] = useState(event?.draft?.wizardStep ?? 0)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState(false)
  const [reason, setReason] = useState('')
  const key = useRef('')
  const edit = useSave<Event>()
  const review = useMutation({ mutationFn: (eventId: string) => endpoint<Preview>('/admin/events/' + eventId + '/release/preview','POST') })
  const release = useSave<{ id: string }>(result => { void navigate(adminRoot + '/' + result.id) })
  const upload = useMutation({
    mutationFn: (file: File) => authorized<{ scopes: Scope[] }>(apiRoot + '/admin/events/' + id + '/release/file',
      { method: 'POST', headers: { 'Content-Type': 'text/csv' }, body: file }),
    onSuccess: data => setDraft(current => ({ ...current, scopes: [...current.scopes, ...data.scopes] })),
  })
  const programmes = useM3<Page<Named>>('/admin/academic/programmes?limit=100')
  const programme = programmes.data?.items.find(item => item.id === draft.programmeId)
  const sessions = useM3<Page<Named>>('/admin/academic/sessions?limit=100')
  const semesters = useM3<Page<Named>>(draft.programmeId ? '/admin/academic/semesters?limit=100' : undefined)
  const sessionName = sessions.data?.items.find(item => item.id === draft.sessionId)?.name
  const semesterName = semesters.data?.items.find(item => item.id === draft.semesterId)?.name
  const batchData = useM3<Page<Named>>(draft.programmeId ? '/admin/academic/batches?limit=100' : undefined)
  const yearData = useM3<Page<Named>>('/admin/academic/years?limit=100')
  const years = new Set(yearData.data?.items.filter(year => year.instituteId === programme?.instituteId).map(year => year.id))
  const [resource, chooseResource] = useState<Resource>('hostels')
  const [hostel, chooseHostel] = useState('')
  const [target, chooseTarget] = useState('')
  const [targetName, setTargetName] = useState('')
  const [targetCategory, setCategory] = useState('')
  const [targetPool, setPool] = useState('GENERAL')
  const [exclude, setExclude] = useState(false)
  const [scopeLabels, setScopeLabels] = useState<Record<string,string>>({})
  const set = <K extends keyof Draft,>(field: K, value: Draft[K]) => { setDraft(current => ({ ...current, [field]: value })); setMessage('Unsaved changes') }
  const busy = edit.isPending || review.isPending || release.isPending
  const checklist = [
    !!draft.name.trim() && !!draft.programmeId,
    !!draft.sessionId && !!draft.semesterId,
    !!draft.schedule.accommodationStart && !!draft.schedule.accommodationEnd,
    draft.scopes.length > 0,
    draft.expectedAttendance >= 0 && !!draft.policy.mode,
  ]
  const completion = Math.min(100, Math.round((Math.max(1, step + (step === 6 ? 1 : 0)) / sections.length) * 100))
  const percent = step === 6 ? 100 : Math.max(14, Math.round((checklist.filter(Boolean).length / checklist.length) * 100))

  async function save(advance = false) {
    setError('')
    setMessage('')
    try {
      const data = { ...draft, wizardStep: Math.min(4, step + Number(advance)), ...(draft.location ? {} : { location: undefined }) }
      const saved = await edit.mutateAsync({ path: '/admin/events' + (id ? '/' + id : ''), method: id ? 'PATCH' : 'POST', data })
      if (!id) {
        setId(saved.id)
        const destination = adminRoot + '/' + saved.id + '/edit'
        window.history.replaceState(null, '', destination)
      }
      setMessage('Draft saved')
      if (advance && step === 4) {
        await review.mutateAsync(saved.id)
        key.current = crypto.randomUUID()
        setConfirmation(false)
      }
      if (advance) setStep(value => value + 1)
    } catch (error) { setError(error instanceof Error ? error.message : 'Could not save the immersion.') }
  }

  function addScope() {
    const selected = resource === 'hostels' ? hostel : target
    if (!selected) { setError('Select an inventory record.'); return }
    const kind = { hostels: 'HOSTEL', blocks: 'BLOCK', floors: 'FLOOR', rooms: 'ROOM', beds: 'BED' }[resource]
    set('scopes', [...draft.scopes, { kind, id: selected, category: targetCategory.trim() || undefined, pool: targetPool, exclude }])
    setScopeLabels(current => ({ ...current, [selected]: targetName || selected }))
    setError('')
  }

  function field(label: string, key: 'name'|'timezone'|'location'|'emergencyContact') {
    return <Field label={label}><Input value={draft[key]} onChange={event => set(key,event.target.value)} /></Field>
  }
  function area(label: string, key: 'description'|'instructions') {
    return <Field label={label}><textarea className={textareaClass} value={draft[key]} onChange={event => set(key,event.target.value)} /></Field>
  }

  return <div className="space-y-5">
    <Heading title={event?.releasedAt ? 'Revise immersion release' : 'Immersion creation wizard'} detail="Save your work as a draft and review the exact inventory before publishing." back={adminRoot}
      actions={<button type="button" onClick={() => void save()} disabled={busy || !draft.programmeId || !draft.name.trim()} className="rounded-full border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Save draft</button>} />
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {[
        { label: 'Programme', value: programme?.code ?? programme?.name ?? 'Not selected', detail: `${programmes.data?.items.length ?? 6} hybrid options`, Icon: GraduationCap },
        { label: 'Session & semester', value: sessionName && semesterName ? `${sessionName} · ${semesterName}` : 'Pending', detail: 'Cohort target', Icon: Layers3 },
        { label: 'Schedule mode', value: programme?.code === 'DEMO-MULTI' ? 'Multi-phase' : 'Single-window', detail: 'Configured in Step 3', Icon: CalendarDays },
        { label: 'Timezone', value: draft.timezone || 'Asia/Kolkata', detail: 'IST · UTC+05:30', Icon: Clock3 },
      ].map(({ label, value, detail, Icon }, index) => <motion.section key={label} initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.3, delay: reduceMotion ? 0 : index * 0.05 }} className="rounded-3xl border border-white bg-white/95 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5">
        <Icon size={17} className="mb-3 text-indigo-500" aria-hidden="true"/><p className="text-xs font-medium text-slate-500">{label}</p><p className="mt-1 truncate text-sm font-semibold text-slate-900" title={value}>{value}</p><p className="mt-1 text-xs text-slate-500">{detail}</p>
      </motion.section>)}
    </div>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
    <div className="flex flex-col gap-5 lg:col-span-8">
    <section className="space-y-5 rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6 [&_input:not([type=checkbox]):not([type=file])]:rounded-xl [&_input:not([type=checkbox]):not([type=file])]:border-slate-200 [&_input:not([type=checkbox]):not([type=file])]:bg-slate-50/60 [&_input:not([type=checkbox]):not([type=file]):focus]:bg-white [&_select]:rounded-xl [&_select]:border-slate-200 [&_select]:bg-slate-50/60 [&_textarea]:rounded-xl [&_textarea]:border-slate-200 [&_textarea]:bg-slate-50/60">
      <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="text-lg font-semibold">{sections[step]}</h2><p className="mt-1 text-sm text-slate-500">Configure the immersion step by step. Your draft is saved to the server.</p></div><span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">Step {step + 1} of 7</span></div>
      <ol aria-label="Wizard steps" className="flex flex-wrap items-center gap-1.5 rounded-2xl border border-slate-100 bg-slate-50/80 p-2">{sections.map((name,index) =>
        <li key={name} aria-current={step === index ? 'step' : undefined} className={'inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium ' + (step === index ? 'bg-slate-900 text-white' : index < step ? 'bg-emerald-50 text-emerald-700' : 'text-slate-500')}>{index < step && <Check size={13}/>}<span>{index + 1}. {name}</span></li>)}</ol>
      {step === 0 && <div className="grid gap-4 sm:grid-cols-2">
        {field('Immersion title','name')}{field('Campus location','location')}
        <AcademicSelect resource="programmes" label="Academic programme" value={draft.programmeId} onChange={programmeId => setDraft(current => ({ ...current, programmeId, sessionId: undefined, semesterId: undefined, batchIds: [] }))} />
        <AcademicSelect resource="sessions" label="Academic session" value={draft.sessionId ?? ''} filter={item => years.has(item.yearId ?? '')} onChange={value => set('sessionId', value || undefined)} />
        <AcademicSelect resource="semesters" label="Semester" value={draft.semesterId ?? ''} filter={item => item.programmeId === draft.programmeId} onChange={value => set('semesterId', value || undefined)} />
        {field('Operational timezone','timezone')}{area('Description','description')}{field('Emergency contact','emergencyContact')}{area('Administrative instructions','instructions')}
      </div>}
      {step === 1 && <>
        <p className="text-sm text-slate-600">Leave batches unselected to include verified students from the selected programme and semester.</p>
        <fieldset className="grid gap-3 sm:grid-cols-2"><legend className="mb-3 font-semibold">Eligible batches</legend>
          {(batchData.data?.items ?? []).filter(batch => batch.programmeId === draft.programmeId).map(batch =>
            <label className="flex items-center gap-2 text-sm" key={batch.id}><input type="checkbox" checked={draft.batchIds.includes(batch.id)} onChange={event => set('batchIds', event.target.checked ? [...draft.batchIds,batch.id] : draft.batchIds.filter(key => key !== batch.id))} /> {batch.name}</label>)}
        </fieldset>
        <div className="flex flex-wrap gap-2"><LinkButton to="/admin/students/import">Import students</LinkButton>{id && <LinkButton to={adminRoot + '/' + id + '/eligibility'}>Review exceptions</LinkButton>}</div>
        {id && <Data<{ categories: Array<{ category: string; eligible: number; pending: number }> }> path={'/admin/events/' + id + '/eligibility-preview'} render={data =>
          <Table columns={['Category','Eligible','Verification pending']}>{data.categories.map(row => <tr key={row.category}><td>{row.category}</td><td>{row.eligible}</td><td>{row.pending}</td></tr>)}</Table>} />}
      </>}
      {step === 2 && <>
        <p className="text-sm text-slate-600">Enter times in {draft.timezone}.</p>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{scheduleFields.map(([key,label]) =>
          <Field key={key} label={label}><Input type="datetime-local" defaultValue={localInput(draft.schedule[key], draft.timezone)}
            onBlur={event => {
              try {
                const instant = fromLocal(event.target.value,draft.timezone)
                const next = { ...draft.schedule }
                if (instant) next[key] = instant
                else delete next[key]
                set('schedule',next); setError('')
              } catch (error) { setError((error as Error).message) }
            }} /></Field>)}</div>
      </>}
      {step === 3 && <>
        <div className="grid gap-4 sm:grid-cols-2">
          <Picker resource="hostels" label="Hostel" filters={{ instituteId: programme?.instituteId }} value={hostel} onChange={(value,item) => { chooseHostel(value); chooseTarget(''); setTargetName(item?.name ?? '') }} />
          <Field label="Selection level"><select className={selectClass} value={resource} onChange={event => { chooseResource(event.target.value as Resource); chooseTarget('') }}>
            {['hostels','blocks','floors','rooms','beds'].map(level => <option key={level} value={level}>{human(level)}</option>)}</select></Field>
          {resource !== 'hostels' && <Picker resource={resource} label="Inventory record" filters={{ hostelId: hostel }} value={target} disabled={!hostel} onChange={(value,item) => { chooseTarget(value); setTargetName(item?.name ?? item?.label ?? item?.number ?? '') }} />}
          <Field label="Release category" hint="Leave blank to use the hostel category."><Input value={targetCategory} onChange={event => setCategory(event.target.value)} /></Field>
          <Field label="Inventory pool"><select className={selectClass} value={targetPool} onChange={event => setPool(event.target.value)}>{pools.map(pool => <option key={pool} value={pool}>{human(pool)}</option>)}</select></Field>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={exclude} onChange={event => setExclude(event.target.checked)} /> Exclude this scope from a broader selection</label>
        </div>
        <Button type="button" variant="outline" onClick={addScope}><Plus /> Add selection</Button>
        <Field label="CSV bed selection" hint="Use a bed_id column and optional category or pool columns."><Input type="file" accept=".csv" disabled={!id || upload.isPending} onChange={event => { const file = event.target.files?.[0]; if (file) upload.mutate(file) }} /></Field>
        {upload.error && <ErrorState message={upload.error.message} />}
        <ul className="divide-y divide-border">{draft.scopes.map((scope,index) => <li key={index} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
          <span className="break-all">{scope.exclude ? 'Exclude' : human(scope.kind)} · {scopeLabels[scope.id] ?? scope.id} · {scope.category ?? 'Hostel category'} · {human(scope.pool ?? 'GENERAL')}</span>
          <Button type="button" variant="ghost" aria-label={'Remove selection ' + (index + 1)} onClick={() => set('scopes',draft.scopes.filter((_,i) => i !== index))}><Trash2 /></Button>
        </li>)}</ul>
      </>}
      {step === 4 && <>
        <Field label="Expected attendance" hint="Planning figure. Confirmed attendance is tracked separately."><Input type="number" min={0} value={draft.expectedAttendance} onChange={event => set('expectedAttendance',Number(event.target.value))} /></Field>
        {draft.reserves.map((rule,index) => <div key={index} className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-4">
          <Field label="Reserve category"><Input value={rule.category} onChange={event => set('reserves',draft.reserves.map((item,i) => i === index ? { ...item, category: event.target.value } : item))} /></Field>
          <Field label="Reserve pool"><select className={selectClass} value={rule.pool} onChange={event => set('reserves',draft.reserves.map((item,i) => i === index ? { ...item, pool: event.target.value } : item))}>{pools.slice(1).map(pool => <option key={pool} value={pool}>{human(pool)}</option>)}</select></Field>
          <Field label="Reserve amount"><Input type="number" min={0} value={rule.amount.count ?? rule.amount.percent ?? 0} onChange={event => set('reserves',draft.reserves.map((item,i) => i === index ? { ...item, amount: rule.amount.percent === undefined ? { count: Number(event.target.value) } : { percent: Number(event.target.value) } } : item))} /></Field>
          <Field label="Reserve unit"><select className={selectClass} value={rule.amount.percent === undefined ? 'count' : 'percent'} onChange={event => set('reserves',draft.reserves.map((item,i) => i === index ? { ...item, amount: event.target.value === 'count' ? { count: 0 } : { percent: 0 } } : item))}><option value="count">Beds</option><option value="percent">Percent</option></select></Field>
          <Button type="button" variant="ghost" onClick={() => set('reserves',draft.reserves.filter((_,i) => i !== index))}>Remove rule</Button>
        </div>)}
        <Button type="button" variant="outline" onClick={() => set('reserves',[...draft.reserves,{ pool: 'EMERGENCY_RESERVE', category: '', amount: { count: 1 } }])}><Plus /> Add reserve rule</Button>
        <h3 className="font-semibold">Future booking policies</h3>
        <PolicyFields value={draft.policy} onChange={value => set('policy',value)} />
      </>}
      {step === 5 && review.data && <>
        <p className="text-sm font-medium">{draft.name} · {time(draft.schedule.arrival,draft.timezone)} to {time(draft.schedule.departure,draft.timezone)} · {review.data.bedCount} selected beds</p>
        {!!review.data.errors.length && <ErrorState message={review.data.errors.join(' ')} />}
        {review.data.warnings.map(warning => <p key={warning} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{warning}</p>)}
        <CapacityTable rows={review.data.counts} />
        {!!review.data.conflicts.length && <Table columns={['Hostel','Room','Bed','Conflict','Action']}>{review.data.conflicts.map(bed =>
          <tr key={bed.id}><td>{bed.hostel}</td><td>{bed.room}</td><td>{bed.label}</td><td>{bed.conflict}</td><td><Button type="button" variant="outline"
            onClick={() => { set('scopes',[...draft.scopes,{ kind: 'BED', id: bed.id, exclude: true }]); setStep(3) }}>Exclude bed</Button></td></tr>)}</Table>}
        {!review.data.conflictCount && !!review.data.beds.length && <details><summary className="cursor-pointer text-sm font-semibold">Review selected beds</summary><Table columns={['Hostel','Room','Bed','Category','Pool']}>{review.data.beds.map(bed => <tr key={bed.id}><td>{bed.hostel}</td><td>{bed.room}</td><td>{bed.label}</td><td>{bed.category}</td><td>{human(bed.pool)}</td></tr>)}</Table></details>}
      </>}
      {step === 6 && <>
        <p className="text-sm text-slate-700">{review.data?.bedCount} beds will be released for {draft.name}. Eligible students will receive an in-app notification.</p>
        {event?.releasedAt && <Field label="Reason for changing a published release"><Input value={reason} onChange={event => setReason(event.target.value)} /></Field>}
        <label className="flex gap-2 text-sm"><input type="checkbox" checked={confirmation} onChange={event => setConfirmation(event.target.checked)} />
          I verified regular occupancy with the campus team and approve the listed dates, eligibility rules and exact beds.</label>
      </>}
      {(error || release.error) && <ErrorState message={error || release.error?.message || 'The operation failed.'} />}
      <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
        {step > 0 && <button type="button" className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50" disabled={busy} onClick={() => setStep(value => value - 1)}>← Back</button>}
        {step < 5 && <button type="button" className="rounded-full border border-slate-200 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50" disabled={busy || !draft.programmeId || !draft.name.trim()} onClick={() => void save()}>Save draft</button>}
        {step < 5 && <button type="button" className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50" disabled={busy || !draft.programmeId || !draft.name.trim()} onClick={() => void save(true)}>{busy ? 'Saving…' : step === 4 ? 'Validate and review →' : 'Continue →'}</button>}
        {step === 5 && <button type="button" className="rounded-full bg-slate-900 px-6 py-2.5 text-sm font-medium text-white disabled:opacity-50" disabled={!review.data || !!review.data.errors.length} onClick={() => setStep(6)}>Continue to confirmation →</button>}
        {step === 6 && <Button type="button" disabled={!confirmation || release.isPending || (!!event?.releasedAt && !reason.trim())} onClick={() => release.mutate({
          path: '/admin/events/' + id + '/release/confirm', method: 'POST', data: { token: review.data?.token, key: key.current, confirm: true, reason: reason.trim() || undefined },
        })}>{release.isPending ? 'Revalidating and publishing…' : event?.releasedAt ? 'Confirm release changes' : 'Publish immersion'}</Button>}
        <span role="status" className="text-sm text-slate-600">{message}</span>
      </div>
    </section>
    <section className="rounded-3xl border border-white/80 bg-white/75 p-5 backdrop-blur-md">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-white/90 p-4"><div><p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Live immersion preview</p><p className="mt-1 font-semibold">{draft.name.trim() || 'Untitled immersion draft'}</p><p className="mt-1 text-sm text-slate-600">{draft.location.trim() || 'IIT Patna'}{programme ? ` · ${programme.name}` : ''}{semesterName ? ` · ${semesterName}` : ''}</p></div><div className="flex items-center gap-2"><span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">Draft</span><span className="text-xs text-slate-500">{draft.emergencyContact ? 'Emergency contact added' : 'Emergency contact pending'}</span></div></div>
    </section>
    </div>
    <aside className="flex flex-col gap-5 lg:col-span-4">
      <motion.section initial={reduceMotion ? false : { opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0 : 0.35 }} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="font-semibold">Creation progress</h2><p className="mt-1 text-sm text-slate-500">Complete all 7 steps before publishing</p><div className="mt-5 h-7 overflow-hidden rounded-xl bg-slate-100"><div className="h-full rounded-xl bg-indigo-600 transition-[width] duration-300" style={{width: `${completion}%`, backgroundImage: 'repeating-linear-gradient(135deg,rgba(255,255,255,.18) 0 6px,transparent 6px 12px)'}} /></div><p className="mt-2 text-xs font-medium text-slate-600">Step {step+1} of 7 · {completion}%</p><ul className="mt-5 space-y-3">{['Basic information','Student eligibility','Schedule & phases','Hostel allocation','Capacity & policies'].map((item,index)=><li key={item} className="flex items-center gap-2 text-sm text-slate-700"><span className={'grid size-5 place-items-center rounded-full '+(checklist[index]?'bg-emerald-100 text-emerald-700':'bg-slate-100 text-slate-400')}>{checklist[index]?<Check size={12}/>:<span className="size-1.5 rounded-full bg-current"/>}</span>{item}</li>)}</ul><button type="button" onClick={()=>void save()} disabled={busy || !draft.programmeId || !draft.name.trim()} className="mt-5 w-full rounded-full border border-slate-200 bg-white py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">Save draft now</button></motion.section>
      <section className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><h2 className="font-semibold">Publish readiness</h2><p className="mt-1 text-sm text-slate-500">Required fields & inventory verification</p><div className="mx-auto mt-4 flex max-w-xs flex-col items-center"><svg viewBox="0 0 220 130" className="w-full" role="img" aria-label={`${percent}% wizard readiness`}>
        {Array.from({length:22},(_,index)=>{const angle=Math.PI-(index/21)*Math.PI; const x1=110+78*Math.cos(angle); const y1=108-78*Math.sin(angle); const x2=110+65*Math.cos(angle); const y2=108-65*Math.sin(angle); return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} stroke={index<Math.round(percent/100*22)?'#6366F1':'#E2E8F0'} strokeWidth="7" strokeLinecap="round"/>})}
        <text x="110" y="100" textAnchor="middle" className="fill-slate-900" fontSize="28" fontWeight="700">{percent}%</text><text x="110" y="120" textAnchor="middle" className="fill-slate-500" fontSize="11">{checklist.filter(Boolean).length} of 5 setup checks</text></svg></div><div className="mt-3 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs"><div><p className="text-slate-500">Draft state</p><p className="mt-1 font-semibold">{message === 'Draft saved' ? 'Saved' : 'Unsaved'}</p></div><div><p className="text-slate-500">Publish guard</p><p className="mt-1 font-semibold">Active</p></div></div></section>
    </aside>
    </div>
  </div>
}
