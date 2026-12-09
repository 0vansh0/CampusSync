import { useRef, useState, type FormEvent } from 'react'
import { useMutation } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Building2, CalendarRange, GraduationCap, Layers, Search } from 'lucide-react'
import { Link, Route, Routes, useParams } from 'react-router-dom'
import { Button } from '@/components/ui/button'
import { Card, ErrorState, Input, Modal, Table } from '@/components/ui/surfaces'
import { authorized } from '@/services/api'
import { AcademicSelect, apiRoot, Data, endpoint, Field, Heading, human, Nothing, PageTable, params, selectClass, time, useM3, useSave, type Named, type Page, type Student } from './common'
import { StudentDirectory } from './student-directory'

const resources = ['institutes','programmes','years','sessions','cohorts','batches','semesters'] as const
type Resource = typeof resources[number]
const labels: Record<Resource,string> = { institutes: 'Institute', programmes: 'Programme', years: 'Academic year', sessions: 'Academic session', cohorts: 'Admission cohort', batches: 'Batch', semesters: 'Semester' }
const verification = ['PENDING','VERIFIED','REJECTED']
const academicStates = ['ACTIVE','INACTIVE','GRADUATED','WITHDRAWN']

export function Academic() {
  const [resource,setResource] = useState<Resource>('institutes')
  const [page,setPage] = useState(1)
  const [search,setSearch] = useState('')
  const [archived,setArchived] = useState(false)
  const [edit,setEdit] = useState<Named | null>()
  const reduceMotion = useReducedMotion()
  const institutes = useM3<Page<Named>>('/admin/academic/institutes?limit=100')
  const programmes = useM3<Page<Named>>('/admin/academic/programmes?limit=100')
  const years = useM3<Page<Named>>('/admin/academic/years?limit=100')
  const sessions = useM3<Page<Named>>('/admin/academic/sessions?limit=100')
  const cohorts = useM3<Page<Named>>('/admin/academic/cohorts?limit=100')
  const batches = useM3<Page<Named>>('/admin/academic/batches?limit=100')
  const semesters = useM3<Page<Named>>('/admin/academic/semesters?limit=100')
  const hierarchy = [institutes, programmes, years, sessions, cohorts, batches, semesters]
  const configuredTiers = hierarchy.filter(query => (query.data?.items.length ?? 0) > 0).length
  const readyPercent = Math.round(configuredTiers / resources.length * 100)
  const instituteName = institutes.data?.items[0]?.name ?? 'Unavailable'
  const timezone = institutes.data?.items[0]?.timezone ?? 'Unavailable'
  const entrance = (delay: number) => ({ initial: reduceMotion ? false : { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: reduceMotion ? 0 : 0.28, delay: reduceMotion ? 0 : delay } })
  const save = useSave(() => setEdit(undefined))
  return <>
    <Heading title="Academic setup" detail="Configure institutes, programmes, academic calendars and student progression." actions={<Link to="/admin/immersions" className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-slate-200/80 bg-white px-4 py-2 text-xs font-semibold text-slate-800 shadow-xs hover:bg-slate-50"><span>Immersions</span><ArrowUpRight size={14} /></Link>} />
    <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <motion.div {...entrance(0)} className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <AcademicStat title="Institutes" value={recordCount(institutes.data)} subtitle={timezone === 'Unavailable' ? 'Timezone unavailable' : timezone} Icon={Building2} />
          <AcademicStat title="Programmes" value={recordCount(programmes.data)} subtitle="BS-MS, BSc & BBA" Icon={GraduationCap} />
          <AcademicStat title="Sessions" value={recordCount(sessions.data)} subtitle="Active academic sessions" Icon={CalendarRange} />
          <AcademicStat title="Semesters" value={recordCount(semesters.data)} subtitle="Cohort progression" Icon={Layers} />
        </motion.div>
        <motion.section {...entrance(.06)} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6">
          <nav aria-label="Academic resources" className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-slate-100/80 p-1.5">
            {resources.map(item => <button key={item} type="button" aria-pressed={item === resource} onClick={() => { setResource(item); setPage(1); setEdit(undefined) }} className={'min-h-10 rounded-full px-4 py-2 text-xs transition-colors ' + (item === resource ? 'bg-slate-900 font-semibold text-white shadow-xs' : 'font-medium text-slate-600 hover:bg-white/70 hover:text-slate-900')}>{labels[item]}</button>)}
          </nav>
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-3">
              <label className="relative w-full sm:w-64"><span className="sr-only">Find a record</span><Search aria-hidden="true" className="absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-400" /><Input value={search} placeholder="Find a record..." onChange={event => { setSearch(event.target.value); setPage(1) }} className="min-h-10 rounded-full border-slate-200/80 bg-slate-50/70 pl-9 pr-4 py-2 text-xs focus:border-slate-900 focus:bg-white" /></label>
              <label className={'inline-flex min-h-10 cursor-pointer items-center gap-2 rounded-full border px-3.5 py-2 text-xs font-medium transition-colors ' + (archived ? 'border-slate-900 bg-slate-900/5 text-slate-900' : 'border-slate-200/80 bg-white text-slate-600 hover:bg-slate-50')}><input type="checkbox" checked={archived} onChange={event => { setArchived(event.target.checked); setPage(1) }} className="accent-slate-900" />Include archived records</label>
            </div>
            <Button type="button" onClick={() => setEdit(null)} className="rounded-full bg-slate-900 px-5 py-2.5 text-xs font-semibold text-white hover:bg-slate-800">+ Create {labels[resource].toLowerCase()}</Button>
          </div>
          {edit !== undefined && <AcademicForm key={resource + (edit?.id ?? 'new')} resource={resource} record={edit} onSaved={() => setEdit(undefined)} />}
          {save.error && <div className="mt-4"><ErrorState message={save.error.message} /></div>}
          <Data<Page<Named>> path={'/admin/academic/' + resource + params({ page, q: search, archived: archived ? 'true' : undefined })} render={data => <>
            {data.items.length ? <div className="mt-5"><Table columns={['Name','Details','Status','Actions']}>{data.items.map(item => <tr key={item.id} className="transition-colors hover:bg-slate-50/60">
              <td className="text-sm font-semibold text-slate-900">{item.name}</td><td className="text-sm text-slate-600">{[item.code,item.timezone,item.admissionYear,item.ordinal,item.startsAt ? time(item.startsAt) + ' – ' + time(item.endsAt) : null].filter(Boolean).join(' · ') || '—'}</td>
              <td><span className={'inline-flex rounded-full px-3 py-1 text-xs font-semibold ' + (item.archivedAt ? 'bg-slate-100 text-slate-600' : 'bg-emerald-50 text-emerald-700')}>{item.archivedAt ? 'Archived' : 'Active'}</span></td><td><div className="flex flex-wrap gap-1.5">
                <Button type="button" variant="outline" className="min-h-8 rounded-full px-3.5 py-1.5 text-xs" onClick={() => setEdit(item)}>Edit</Button>
                {!item.archivedAt && <Modal title={'Archive ' + item.name + '?'} description="Existing references and student history are retained." trigger={<Button type="button" variant="outline" className="min-h-8 rounded-full px-3.5 py-1.5 text-xs font-medium text-slate-600 hover:border-rose-200 hover:bg-rose-50/50 hover:text-rose-600">Archive</Button>}>
                  {save.error && <ErrorState message={save.error.message} />}<Button type="button" disabled={save.isPending} onClick={() => save.mutate({ path: '/admin/academic/' + resource + '/' + item.id, method: 'DELETE' })} className="rounded-full bg-slate-900 text-white">Confirm archive</Button>
                </Modal>}
              </div></td></tr>)}</Table></div> : <div className="mt-5"><Nothing text="No academic records match this view." /></div>}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4 text-sm">
              <span className="text-xs text-slate-500">{data.hasNext ? `Showing ${(page - 1) * data.limit + 1}–${page * data.limit}, more available` : `Showing ${data.items.length ? (page - 1) * data.limit + 1 : 0}–${(page - 1) * data.limit + data.items.length} of ${(page - 1) * data.limit + data.items.length} ${archived ? 'records' : 'active records'}`}</span>
              <div className="flex items-center gap-2"><Button type="button" variant="outline" className="min-h-9 rounded-full px-4 py-1.5 text-xs" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</Button><span className="rounded-full border border-slate-200 bg-white px-4 py-1.5 text-xs font-semibold text-slate-700">Page {page}</span><Button type="button" variant="outline" className="min-h-9 rounded-full px-4 py-1.5 text-xs" disabled={!data.hasNext} onClick={() => setPage(page + 1)}>Next</Button></div>
            </div>
          </>} />
        </motion.section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <motion.section {...entrance(.12)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <h2 className="font-semibold text-slate-900">Progression hierarchy</h2><p className="mt-1 text-sm text-slate-500">7-tier academic data chain</p>
          <div className="mt-4 h-6 overflow-hidden rounded-xl bg-slate-100"><div className="h-full rounded-xl bg-[repeating-linear-gradient(135deg,#6366F1_0px,#6366F1_8px,#818CF8_8px,#818CF8_16px)] transition-[width] duration-300" style={{ width: ((resources.indexOf(resource) + 1) / resources.length * 100) + '%' }} /></div>
          <p className="mt-2 text-right text-xs font-semibold text-indigo-700">{resources.indexOf(resource) + 1}/7 · {labels[resource]}</p>
          <ol className="mt-4 space-y-1">{resources.map((item,index) => <li key={item}><button type="button" onClick={() => { setResource(item); setPage(1); setEdit(undefined) }} className={'flex min-h-10 w-full items-center gap-3 rounded-xl px-3 text-left text-sm transition-colors ' + (item === resource ? 'bg-indigo-50 text-indigo-800' : 'text-slate-600 hover:bg-slate-50')}><span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-white text-xs font-semibold text-slate-500">{index + 1}</span><span className="flex-1">{labels[item]}</span><span className="text-xs tabular-nums text-slate-400">{recordCount(hierarchy[index].data) ?? '—'}</span></button></li>)}</ol>
        </motion.section>
        <motion.section {...entrance(.18)} className="rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)]">
          <div className="flex items-start justify-between gap-3"><div><h2 className="font-semibold text-slate-900">Catalog readiness</h2><p className="mt-1 text-sm text-slate-500">Active structure & immersion sync</p></div><Link aria-label="Open immersions" to="/admin/immersions" className="grid h-9 w-9 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-slate-600 hover:bg-slate-50"><ArrowUpRight size={16} /></Link></div>
          <AcademicGauge percent={readyPercent} reduceMotion={!!reduceMotion} />
          <p className="text-center text-xs font-medium text-slate-600">{configuredTiers}/7 academic tiers have active records</p>
          <div className="mt-5 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Timezone</p><p className="mt-1 break-words text-sm font-semibold">{timezone}</p></div><div><p className="text-xs text-slate-500">Scope</p><p className="mt-1 break-words text-sm font-semibold">{instituteName}</p></div></div>
        </motion.section>
      </aside>
    </div>
  </>
}

function recordCount(data: Page<Named> | undefined): number | string | undefined {
  if (!data) return undefined
  return data.hasNext ? '100+' : data.items.length
}

function AcademicStat({ title, value, subtitle, Icon }: { title: string; value?: number | string; subtitle: string; Icon: typeof Building2 }) {
  return <section className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)]"><span className="grid h-9 w-9 place-items-center rounded-full bg-indigo-50 text-indigo-600"><Icon size={18} aria-hidden="true" /></span><p className="mt-4 text-xs font-medium text-slate-500">{title}</p><p className="mt-1 text-2xl font-semibold tracking-tight text-slate-900">{value ?? '—'}</p><p className="mt-1 text-xs leading-4 text-slate-500">{subtitle}</p></section>
}

function AcademicGauge({ percent, reduceMotion }: { percent: number; reduceMotion: boolean }) {
  const activeAngle = Math.PI * (1 - percent / 100)
  const activeX = (110 + Math.cos(activeAngle) * 90) / 220 * 100
  const activeY = (91 - Math.sin(activeAngle) * 90) / 112 * 100
  const pillLeft = Math.max(12, Math.min(88, activeX))
  const pillTop = Math.max(2, Math.min(70, activeY - 13))
  const ticks = Array.from({ length: 22 }, (_, index) => {
    const angle = Math.PI - (Math.PI * index / 21)
    const x1 = 110 + Math.cos(angle) * 77
    const y1 = 91 - Math.sin(angle) * 77
    const x2 = 110 + Math.cos(angle) * 90
    const y2 = 91 - Math.sin(angle) * 90
    const filled = index < Math.round(percent / 100 * 22)
    return <line key={index} x1={x1} y1={y1} x2={x2} y2={y2} stroke={filled ? '#6366F1' : '#E2E8F0'} strokeWidth="6" strokeLinecap="round" />
  })
  return <div className="relative mx-auto mt-4 w-full max-w-[260px]" role="img" aria-label={`${percent}% of academic tiers have active records`}>
    <svg viewBox="0 0 220 112" className="w-full overflow-visible">{ticks}</svg>
    <span className={'absolute rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700 ' + (!reduceMotion ? 'transition-all duration-300' : '')} style={{ left: `${pillLeft}%`, top: `${pillTop}%`, transform: 'translate(-50%, -50%)' }}>{percent}%</span>
    <p className="-mt-1 text-center text-3xl font-semibold tracking-tight text-slate-900">{percent}%</p>
  </div>
}

function AcademicForm({ resource, record, onSaved }: { resource: Resource; record: Named | null; onSaved: () => void }) {
  const [parent,setParent] = useState(record?.instituteId ?? record?.programmeId ?? record?.yearId ?? '')
  const [cohort,setCohort] = useState(record?.cohortId ?? '')
  const save = useSave(onSaved)
  const parentResource = ['programmes','years','cohorts'].includes(resource) ? 'institutes' : ['batches','semesters'].includes(resource) ? 'programmes' : resource === 'sessions' ? 'years' : null
  const input = (label: string,name: string, defaultValue: string | number = '', type = 'text') =>
    <Field label={label}><Input required name={name} type={type} defaultValue={defaultValue} className="rounded-2xl bg-slate-50/70 px-4 focus:bg-white focus:border-slate-900" /></Field>
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fields = new FormData(event.currentTarget)
    const val = (name: string) => String(fields.get(name) ?? '').trim()
    const data: Record<string,unknown> = { name: val('name') }
    if (resource === 'institutes') data.timezone = val('timezone')
    if (['institutes','programmes'].includes(resource)) data.code = val('code')
    if (resource === 'years' || resource === 'sessions') {
      data.startsAt = val('startsAt') + 'T00:00:00Z'
      data.endsAt = val('endsAt') + 'T23:59:59Z'
    }
    if (resource === 'cohorts') data.admissionYear = Number(val('admissionYear'))
    if (resource === 'semesters') data.ordinal = Number(val('ordinal'))
    if (resource === 'batches') data.cohortId = cohort || null
    if (!record && parentResource) data[parentResource === 'institutes' ? 'instituteId' : parentResource === 'programmes' ? 'programmeId' : 'yearId'] = parent
    save.mutate({ path: '/admin/academic/' + resource + (record ? '/' + record.id : ''), method: record ? 'PATCH' : 'POST', data })
  }
  return <form className="mt-5 space-y-4 rounded-3xl border border-slate-100 bg-white p-5" onSubmit={submit}>
    <h2 className="font-semibold text-slate-900">{record ? 'Edit ' : 'Create '}{labels[resource].toLowerCase()}</h2>
    <div className="grid gap-3 sm:grid-cols-2">
      {input('Name','name',record?.name)}
      {!!parentResource && !record && <AcademicSelect resource={parentResource} label={parentResource === 'years' ? 'Academic year' : parentResource === 'institutes' ? 'Institute' : 'Programme'} value={parent} onChange={setParent} />}
      {['institutes','programmes'].includes(resource) && input('Code','code',record?.code)}
      {resource === 'institutes' && input('Timezone','timezone',record?.timezone ?? 'Asia/Kolkata')}
      {resource === 'cohorts' && input('Admission year','admissionYear',record?.admissionYear ?? new Date().getFullYear(),'number')}
      {resource === 'semesters' && input('Semester order','ordinal',record?.ordinal ?? 1,'number')}
      {resource === 'batches' && <AcademicSelect resource="cohorts" label="Admission cohort" optional="No cohort" value={cohort} onChange={setCohort} />}
      {(resource === 'years' || resource === 'sessions') && <>{input('First day (UTC)','startsAt',record?.startsAt?.slice(0,10),'date')}{input('Last day (UTC)','endsAt',record?.endsAt?.slice(0,10),'date')}</>}
    </div>
    <div className="flex flex-wrap gap-2"><Button type="submit" disabled={save.isPending || (!record && !!parentResource && !parent)} className="rounded-full bg-slate-900 px-5 text-white hover:bg-slate-800">Save academic record</Button>
    <Button type="button" variant="outline" className="rounded-full" onClick={onSaved}>Cancel</Button></div>{save.error && <ErrorState message={save.error.message} />}
  </form>
}

export function StudentRoutes() {
  return <Routes><Route index element={<StudentIndex />} /><Route path="import" element={<StudentImporter />} />
    <Route path=":id" element={<StudentDetail />} /></Routes>
}
function StudentIndex() {
  return <StudentDirectory />
}
function StudentDetail() {
  const { id } = useParams()
  return <Data<Student> path={'/admin/students/' + id} render={record => <StudentForm key={record.id} record={record} />} />
}
function StudentForm({ record }: { record: Student }) {
  const [batch,setBatch] = useState(record.batchId)
  const [programme,setProgramme] = useState(record.batch.programme?.id)
  const [semester,setSemester] = useState(record.semesterId ?? '')
  const [category,setCategory] = useState(['MEN','WOMEN'].includes(record.accommodationCategory.toUpperCase()) ? record.accommodationCategory.toUpperCase() : '')
  const [verified,setVerified] = useState(record.verification)
  const [status,setStatus] = useState(record.academicStatus)
  const save = useSave()
  return <>
    <Heading title={record.user.name} detail={record.registrationNo + ' · ' + record.user.email} back="/admin/students" />
    <Card className="space-y-4 p-5"><div className="grid gap-3 sm:grid-cols-2">
      <AcademicSelect resource="batches" label="Batch" value={batch} onChange={(value,item) => { setBatch(value); setProgramme(item?.programmeId); setSemester('') }} />
      <AcademicSelect resource="semesters" label="Semester" value={semester} onChange={setSemester} filter={item => item.programmeId === programme} optional="No current semester" />
      <Field label="Accommodation category (restricted correction)"><select className={selectClass} value={category} onChange={event => setCategory(event.target.value)}><option value="">Unverified / missing</option><option value="MEN">Men’s accommodation</option><option value="WOMEN">Women’s accommodation</option></select><span className="text-xs text-slate-500">Correct only from authorized enrollment evidence. Changes are audited and blocked while a hold, reservation or physical stay is active.</span></Field>
      <Field label="Verification"><select className={selectClass} value={verified} onChange={event => setVerified(event.target.value)}>{verification.map(value => <option key={value} value={value}>{human(value)}</option>)}</select></Field>
      <Field label="Academic status"><select className={selectClass} value={status} onChange={event => setStatus(event.target.value)}>{academicStates.map(value => <option key={value} value={value}>{human(value)}</option>)}</select></Field>
    </div><Button type="button" disabled={!batch || !category.trim() || save.isPending} onClick={() => save.mutate({ path: '/admin/students/' + record.id, method: 'PATCH',
      data: { batchId: batch, semesterId: semester || null, accommodationCategory: category, verification: verified, academicStatus: status } })}>Save profile</Button>
      {save.error && <ErrorState message={save.error.message} />}{save.isSuccess && <p role="status" className="text-sm text-emerald-800">Profile saved.</p>}</Card>
    <h2 className="font-semibold">Academic history</h2>
    <PageTable<{ id: string; startedAt: string; endedAt?: string; programme: Named; batch: Named; semester?: Named }> path={'/admin/students/' + record.id + '/history'}
      keyFor={item => item.id} columns={['Programme','Batch','Semester','From','Until']} cells={item => [item.programme.name,item.batch.name,item.semester?.name ?? '—',time(item.startedAt),item.endedAt ? time(item.endedAt) : 'Current']} empty="There are no recorded academic changes." />
  </>
}

const columns = [['roll_number','roll'],['full_name','name'],['email','email'],['programme_code','programme'],['specialization_code','specializationCode'],['batch_name','batch'],['semester','semester'],
  ['accommodation_category','accommodationCategory'],['verification','verification'],['academic_status','academicStatus']] as const
type FileData = { headers: string[]; rows: Array<{ line: number; values: string[] }> }
type Report = { summary: { created: number; updated: number }; token: string; issues: Array<{ line: number; message: string }>;
  rows: Array<{ line: number; roll: string; name: string; email: string; batch: string; action: string }> }

function StudentImporter() {
  const [institute,setInstitute] = useState('')
  const [mode,setMode] = useState('CREATE')
  const [mapping,setMapping] = useState<Record<string,string>>({})
  const [confirm,setConfirm] = useState(false)
  const [error,setError] = useState('')
  const key = useRef('')
  const preview = useMutation({ mutationFn: (data: unknown) => endpoint<Report>('/admin/student-imports/preview','POST',data), onSuccess: () => { key.current = crypto.randomUUID() } })
  const save = useSave()
  const change = () => { preview.reset(); save.reset(); setConfirm(false); setError('') }
  const upload = useMutation({
    mutationFn: (file: File) => {
      const body = new FormData()
      body.append('file', file, file.name)
      return authorized<FileData>(apiRoot + '/admin/student-imports/file', { method: 'POST', body })
    },
    onSuccess: result => setMapping(Object.fromEntries(columns.map(([field]) => {
      const index = result.headers.findIndex(header => header.toLowerCase() === field)
      return [field,index < 0 ? '' : String(index)]
    }))),
  })
  async function download(path: string, name: string, body?: unknown) {
    try {
      const blob = await authorized<Blob>(apiRoot + '/admin/student-imports/' + path, body ? { method: 'POST', body: JSON.stringify(body) } : {}, true)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url; link.download = name; link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (error) { setError((error as Error).message) }
  }
  const input = { instituteId: institute, mode, rows: upload.data?.rows.map(({ line,values }) => ({ line,
    ...Object.fromEntries(columns.map(([field,key]) => {
      const index = mapping[field]
      const value = index === undefined || index === '' ? '' : values[Number(index)] ?? ''
      return [key, ['verification','academicStatus','specializationCode'].includes(key) ? value.trim().toUpperCase() : value]
    })),
  })) }
  const validMapping = columns.every(([field,key]) => key === 'specializationCode' || !!mapping[field]) && new Set(Object.values(mapping).filter(value => value !== '')).size === Object.values(mapping).filter(value => value !== '').length
  const busy = upload.isPending || preview.isPending || save.isPending
  return <>
    <Heading title="Import students" detail="Use synthetic records and accounts. Review all proposed additions or updates before confirming." back="/admin/students" />
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" type="button" onClick={() => void download('template/csv','campussync-students.csv')}>CSV template</Button>
      <Button variant="outline" type="button" onClick={() => void download('template/xlsx','campussync-students.xlsx')}>Excel template</Button>
    </div>
    <p className="text-xs text-slate-600">Template columns: roll_number, full_name, email, programme_code, specialization_code, batch_name, semester, accommodation_category, verification, academic_status. Specialization is required when a published immersion rule selects specializations. Verification: PENDING, VERIFIED, REJECTED. Academic status: ACTIVE, INACTIVE, GRADUATED, WITHDRAWN.</p>
    <Card className="space-y-4 p-5">
      <div className="grid gap-3 sm:grid-cols-2"><AcademicSelect resource="institutes" label="Demo institute" value={institute} filter={item => !!item.isDemo} onChange={value => { change(); setInstitute(value) }} />
        <Field label="Import mode"><select className={selectClass} value={mode} onChange={event => { change(); setMode(event.target.value) }}><option value="CREATE">Create records</option><option value="UPDATE">Create or explicitly update matching students</option></select></Field>
        <Field label="Student file" hint="One CSV or XLSX sheet. Up to 500 rows and 1 MiB."><Input type="file" accept=".csv,.xlsx" disabled={busy} onChange={event => {
          change(); upload.reset(); const file = event.target.files?.[0]; if (file) upload.mutate(file)
        }} /></Field>
      </div>
      {upload.data && <>
        <h2 className="font-semibold">Map student columns</h2>
        {!validMapping && <p role="status" className="text-sm text-amber-800">Map each required field to a different file column. Specialization is optional.</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">{columns.map(([field]) => <Field key={field} label={human(field)}>
          <select className={selectClass} value={mapping[field] ?? ''} onChange={event => { change(); setMapping({ ...mapping,[field]: event.target.value }) }}>
            <option value="">Unmapped</option>{upload.data?.headers.map((header,index) => <option key={index} value={index}>{header || 'Unnamed'} · {index + 1}</option>)}</select></Field>)}</div>
        <Button type="button" disabled={!institute || !validMapping || busy} onClick={() => { change(); preview.mutate(input) }}>Validate and preview</Button>
      </>}
    </Card>
    {preview.data && <Card className="space-y-3 p-4">
      <h2 className="font-semibold">Import preview · {preview.data.summary.created} new · {preview.data.summary.updated} updates</h2>
      {!!preview.data.issues.length && <><ErrorState message={preview.data.issues.length + ' validation issue(s) must be resolved before committing.'} />
        <ul className="max-h-48 space-y-1 overflow-auto text-sm">{preview.data.issues.map((item,index) => <li key={index}>Row {item.line} · {item.message}</li>)}</ul>
        <Button type="button" variant="outline" onClick={() => void download('errors','campussync-student-errors.csv',preview.data?.issues)}>Download error report</Button></>}
      {!!preview.data.rows.length && <Table columns={['Roll','Name','Batch','Action']}>{preview.data.rows.map(row => <tr key={row.line}><td>{row.roll}</td><td>{row.name}</td><td>{row.batch}</td><td>{human(row.action)}</td></tr>)}</Table>}
      {!preview.data.issues.length && <>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirm} onChange={event => setConfirm(event.target.checked)} /> Apply the listed additions and updates to synthetic profiles</label>
        <Button type="button" disabled={!confirm || busy || save.isSuccess} onClick={() => save.mutate({ path: '/admin/student-imports/confirm', method: 'POST', data: { input, token: preview.data?.token, key: key.current, confirm: true } })}>Confirm student import</Button>
      </>}
    </Card>}
    {(error || upload.error || preview.error || save.error) && <ErrorState message={error || upload.error?.message || preview.error?.message || save.error?.message || 'Import failed.'} />}
    {save.isSuccess && <p role="status" className="text-sm text-emerald-800">Student import committed.</p>}
    <h2 className="font-semibold">Student import history</h2>
    <PageTable<{ id: string; createdAt: string; actor: { name: string }; summary: Report['summary'] }> path="/admin/student-imports/history" keyFor={row => row.id}
      columns={['Committed','Administrator','Created','Updated']} cells={row => [time(row.createdAt),row.actor.name,row.summary.created,row.summary.updated]} empty="No student imports have been committed." />
  </>
}
