import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useQuery } from '@tanstack/react-query'
import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Calendar, CalendarCheck, ChevronLeft, ChevronRight, IdCard, Printer, Search, ShieldCheck, Upload, Users, X } from 'lucide-react'
import { ErrorState } from '@/components/ui/surfaces'
import { CampusSyncMark } from '@/components/branding/CampusSyncLogo'
import { authorized, getData, useSession } from '@/services/api'

type DirectoryStudent = {
  id: string; registrationNo: string; accommodationCategory: string; verification: string; academicStatus: string; specializationCode: string | null
  semester: { name: string; ordinal: number } | null; batch: { name: string; programme: { name: string; code: string } }
  user: { name: string; email: string }; phases: number[]
}
type StudentOverview = {
  metrics: { total: number; phaseOne: number; phaseTwo: number; verified: number; men: number; women: number }
  distribution: Array<{ programme: string; code: string; total: number; phaseOne: number; phaseTwo: number; cohorts: Array<{ semester: number | null; specialization: string | null; total: number; phaseOne: number; phaseTwo: number }> }>
  students: DirectoryStudent[]; pagination: { page: number; limit: number; total: number; pages: number }
}

const number = new Intl.NumberFormat('en-IN')
const headingDetail = 'Academic directory, phase eligibility, and printable student IDs'
const categoryLabel = (value: string) => /WOMEN|GIRL/i.test(value) ? 'Women' : /MEN|BOY/i.test(value) ? 'Men' : 'Unspecified'
const phaseFor = (student: DirectoryStudent) => student.phases.includes(2) ? 2 : student.phases.includes(1) ? 1 : null
const phaseText = (phase: number | null) => phase === 1 ? 'Phase 1 · 10–19 Dec' : phase === 2 ? 'Phase 2 · 20–29 Dec' : 'No phase match'
const initials = (name: string) => name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()

function portrait(name: string) {
  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="hsl(${hue} 48% 90%)"/><path d="M15 96c3-22 15-33 33-33s30 11 33 33" fill="hsl(${hue} 38% 55%)"/><path d="M27 42c-1-20 8-30 22-30 15 0 23 11 21 31l-4 16H31z" fill="#334155"/><circle cx="48" cy="43" r="18" fill="#d9a887"/><path d="M29 38c2-18 10-26 21-26 14 0 21 10 21 27-7-2-13-8-17-14-7 9-15 13-25 13" fill="#263244"/><path d="M39 46h2m14 0h2" stroke="#334155" stroke-width="2" stroke-linecap="round"/><path d="M43 55c3 2 7 2 10 0" fill="none" stroke="#9a594c" stroke-width="2" stroke-linecap="round"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

function StudentPhoto({ student, size = 44 }: { student: DirectoryStudent; size?: number }) {
  const [failed, setFailed] = useState(false)
  return <span className="relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-indigo-50 text-xs font-semibold text-indigo-700" style={{ width: size, height: size }}>
    {failed ? initials(student.user.name) : <img src={portrait(student.user.name)} width={size} height={size} alt={`Synthetic portrait illustration for ${student.user.name}`} className="h-full w-full object-cover" onError={() => setFailed(true)} />}
  </span>
}

function DemoQr({ seed, compact = false }: { seed: string; compact?: boolean }) {
  const hash = [...seed].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7)
  return <div className={`grid shrink-0 grid-cols-7 gap-[1px] rounded bg-white p-1 ${compact ? 'size-12' : 'size-24'}`} role="img" aria-label="Decorative QR preview, not scannable">{Array.from({ length: 49 }, (_, index) => {
    const x = index % 7; const y = Math.floor(index / 7)
    const finder = (x < 3 && y < 3) || (x > 3 && y < 3) || (x < 3 && y > 3)
    const dark = finder ? x === 1 || x === 5 || y === 1 || y === 5 : ((hash >>> (index % 24)) + index * 13) % 3 !== 0
    return <i key={index} className={dark ? 'rounded-[1px] bg-slate-900' : 'bg-white'} />
  })}</div>
}

function IdCardFace({ student }: { student: DirectoryStudent }) {
  const studentPhase = phaseFor(student)
  return <div className="student-id-card-print mx-auto max-w-md overflow-hidden rounded-2xl border border-slate-300 bg-white text-slate-900">
    <div className="border-b-4 border-indigo-600 bg-slate-50 p-5"><div className="flex items-start justify-between gap-3"><div><p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-[.14em] text-indigo-700"><CampusSyncMark size={20} alt="" />CampusSync</p><h3 className="mt-1 text-sm font-semibold">IIT Patna · Hybrid Programmes</h3><p className="mt-1 text-xs text-slate-500">December 2026 Campus Immersion</p></div><span className="rounded-full bg-amber-100 px-2.5 py-1 text-[10px] font-semibold text-amber-900">DEMO ID</span></div></div>
    <div className="grid grid-cols-[1fr_auto] gap-4 p-5"><div><div className="flex items-center gap-3"><StudentPhoto student={student} size={76} /><div><h3 className="text-lg font-semibold">{student.user.name}</h3><p className="mt-1 text-sm text-slate-500">{student.registrationNo}</p><span className="mt-2 inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">{student.verification === 'VERIFIED' ? 'Academic profile verified' : student.verification}</span></div></div>
      <dl className="mt-5 grid grid-cols-2 gap-3 text-sm"><div><dt className="text-xs text-slate-500">Programme</dt><dd className="mt-1 font-medium">{student.batch.programme.code} · {student.specializationCode ?? '—'}</dd></div><div><dt className="text-xs text-slate-500">Semester</dt><dd className="mt-1 font-medium">{student.semester?.ordinal ?? '—'}</dd></div><div><dt className="text-xs text-slate-500">Hostel category</dt><dd className="mt-1 font-medium">{categoryLabel(student.accommodationCategory).toUpperCase()}</dd></div><div><dt className="text-xs text-slate-500">Assigned phase</dt><dd className="mt-1 font-medium">{phaseText(studentPhase)}</dd></div></dl></div>
      <div className="self-center"><DemoQr seed={student.id} /><p className="mt-1 max-w-24 text-center text-[9px] leading-3 text-slate-400">Decorative demo QR</p></div></div>
    <div className="border-t border-dashed border-slate-300 px-5 py-3 text-center text-[10px] font-medium text-slate-500">Synthetic preview · Not valid for access or verification</div>
  </div>
}

export function StudentDirectory() {
  const [search, setSearch] = useState('')
  const [phase, setPhase] = useState<'ALL' | 'PHASE_1' | 'PHASE_2'>('ALL')
  const [category, setCategory] = useState<'ALL' | 'MEN' | 'WOMEN'>('ALL')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState<DirectoryStudent | null>(null)
  const [idOpen, setIdOpen] = useState(false)
  const [printRows, setPrintRows] = useState<DirectoryStudent[] | null>(null)
  const [printing, setPrinting] = useState(false)
  const listRef = useRef<HTMLDivElement>(null)
  const reducedMotion = useReducedMotion()
  const userId = useSession(state => state.session?.user.id)
  const queryString = new URLSearchParams({ q: search, phase, category, page: String(page), limit: '25' }).toString()
  const query = useQuery({ queryKey: [userId, 'student-directory', queryString], queryFn: ({ signal }) => getData<StudentOverview>(`/admin/students/overview?${queryString}`, signal) })
  const data = query.data
  const studentVirtualizer = useVirtualizer({
    count: data?.students.length ?? 0,
    getScrollElement: () => listRef.current,
    estimateSize: () => 104,
    overscan: 8,
    getItemKey: index => data?.students[index]?.id ?? index,
  })
  const activeStudent = selected ?? data?.students[0] ?? null
  const enterMotion = reducedMotion ? {} : { initial: { opacity: 0, y: 10 }, animate: { opacity: 1, y: 0 }, transition: { duration: .28 } }
  const printMode = (mode: 'roster' | 'id') => {
    document.body.dataset.studentPrint = mode
    window.print()
    window.setTimeout(() => { delete document.body.dataset.studentPrint }, 1000)
  }
  const setSearchFilter = (value: string) => { setSearch(value); setPage(1) }
  const printRoster = async () => {
    if (!data) return
    setPrinting(true)
    try {
      const firstParams = new URLSearchParams({ q: search, phase, category, page: '1', limit: '50' })
      const first = await authorized<StudentOverview>(`/admin/students/overview?${firstParams}`)
      const rest = await Promise.all(Array.from({ length: Math.max(0, first.pagination.pages - 1) }, (_, index) => {
        const params = new URLSearchParams({ q: search, phase, category, page: String(index + 2), limit: '50' })
        return authorized<StudentOverview>(`/admin/students/overview?${params}`)
      }))
      setPrintRows([...first.students, ...rest.flatMap(item => item.students)])
      window.setTimeout(() => printMode('roster'), 120)
    } finally { setPrinting(false) }
  }
  if (query.isPending) return <div className="space-y-5"><header><h1 className="text-2xl font-semibold sm:text-3xl">Students</h1><p className="mt-2 text-sm text-slate-600">{headingDetail}</p></header><div className="grid gap-5 lg:grid-cols-12"><div className="h-48 animate-pulse rounded-3xl bg-white lg:col-span-8" /><div className="h-48 animate-pulse rounded-3xl bg-white lg:col-span-4" /></div></div>
  if (query.isError || !data) return <div className="space-y-5"><header><h1 className="text-2xl font-semibold sm:text-3xl">Students</h1><p className="mt-2 text-sm text-slate-600">{headingDetail}</p></header><ErrorState message={query.error?.message ?? 'Student directory unavailable.'} retry={() => void query.refetch()} /></div>

  const metrics = [
    { title: 'Total students', value: data.metrics.total, caption: 'Active hybrid records', icon: Users, tint: 'bg-indigo-50 text-indigo-700' },
    { title: 'Phase 1 eligible', value: data.metrics.phaseOne, caption: '10–19 Dec 2026', icon: Calendar, tint: 'bg-sky-50 text-sky-700' },
    { title: 'Phase 2 eligible', value: data.metrics.phaseTwo, caption: '20–29 Dec 2026', icon: CalendarCheck, tint: 'bg-blue-50 text-blue-700' },
    { title: 'Verified profiles', value: data.metrics.verified, caption: `${data.metrics.total ? Math.round(data.metrics.verified / data.metrics.total * 100) : 0}% academic verified`, icon: ShieldCheck, tint: 'bg-emerald-50 text-emerald-700' },
  ]
  const phaseTabs = [{ value: 'ALL', label: 'All phases' }, { value: 'PHASE_1', label: 'Phase 1' }, { value: 'PHASE_2', label: 'Phase 2' }] as const
  const categoryTabs = [{ value: 'ALL', label: 'All categories' }, { value: 'MEN', label: 'Men' }, { value: 'WOMEN', label: 'Women' }] as const

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">Students</h1><p className="mt-2 text-sm leading-6 text-slate-600">{headingDetail}</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={printing || !data.pagination.total} onClick={() => void printRoster()} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Printer size={16} />{printing ? 'Preparing list…' : 'Print list'}</button><Link to="/admin/students/import" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"><Upload size={16} />Import students</Link></div></header>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <section aria-label="Student metrics" className="grid grid-cols-2 gap-4 sm:grid-cols-4">{metrics.map(({ title, value, caption, icon: Icon, tint }, index) => <motion.article key={title} {...enterMotion} transition={reducedMotion ? undefined : { delay: index * .04, duration: .28 }} className="rounded-3xl border border-white bg-white/95 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{title}</p><span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tint}`}><Icon size={17} /></span></div><p className="mt-4 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{number.format(value)}</p><p className="mt-1 text-xs leading-5 text-slate-500">{caption}</p></motion.article>)}</section>
        <motion.section {...enterMotion} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div><h2 className="text-lg font-semibold">Cohort &amp; phase distribution</h2><p className="mt-1 text-sm text-slate-500">Verified student breakdown across programmes and December 2026 phases</p></div>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-5">{data.distribution.map(item => { const max = Math.max(1, ...data.distribution.flatMap(row => [row.phaseOne, row.phaseTwo])); return <div key={item.code} tabIndex={0} title={`${item.programme}: ${item.total} verified students; Phase 1 ${item.phaseOne}, Phase 2 ${item.phaseTwo}`} className="group relative rounded-2xl bg-slate-50/70 px-3 py-3 text-center"><div className="flex h-36 items-end justify-center gap-2"><div className="h-full w-6 overflow-hidden rounded-full bg-slate-200"><div className="mt-auto rounded-full bg-indigo-300" style={{ height: `${Math.max(4, item.phaseOne / max * 124)}px`, marginTop: `${144 - Math.max(4, item.phaseOne / max * 124)}px` }} /></div><div className="h-full w-6 overflow-hidden rounded-full bg-slate-200"><div className="mt-auto rounded-full bg-indigo-600" style={{ height: `${Math.max(4, item.phaseTwo / max * 124)}px`, marginTop: `${144 - Math.max(4, item.phaseTwo / max * 124)}px` }} /></div></div><div className="mt-2 flex justify-center gap-3 text-[10px] text-slate-500"><span>P1 {number.format(item.phaseOne)}</span><span className="text-indigo-700">P2 {number.format(item.phaseTwo)}</span></div><p className="mt-2 truncate text-sm font-semibold">{item.code || item.programme}</p><p className="mt-0.5 text-xs text-slate-500">{number.format(item.total)} verified</p><div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden max-h-64 w-64 -translate-x-1/2 overflow-y-auto rounded-xl bg-slate-900 p-3 text-left text-xs leading-5 text-white shadow-lg group-hover:block group-focus:block"><strong>{item.programme}</strong>{item.cohorts.map((cohort, index) => <span key={`${cohort.semester}-${cohort.specialization}-${index}`} className="mt-1 block">Sem {cohort.semester ?? '—'} · {cohort.specialization ?? 'No specialization'}: {number.format(cohort.total)} · P1 {number.format(cohort.phaseOne)} / P2 {number.format(cohort.phaseTwo)}</span>)}</div></div> })}{!data.distribution.length && <p className="col-span-full py-8 text-center text-sm text-slate-500">Programme distribution will appear when student records are added.</p>}</div>
          <div className="mt-3 flex gap-4 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-indigo-300" />Phase 1</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-indigo-600" />Phase 2</span></div>
        </motion.section>
        <section className="rounded-3xl border border-white/80 bg-white/75 p-4 backdrop-blur-md sm:p-5"><div className="flex flex-wrap items-center gap-2"><label className="relative min-w-52 flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label="Search by name or roll number" placeholder="Name or roll number" value={search} onChange={event => setSearchFilter(event.target.value)} className="min-h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-4 text-sm outline-none focus:border-blue-400" /></label>
          <div role="group" aria-label="Filter students by phase" className="flex gap-1 rounded-full border border-slate-200 bg-white p-1">{phaseTabs.map(tab => <button key={tab.value} type="button" aria-pressed={phase === tab.value} onClick={() => { setPhase(tab.value); setPage(1) }} className={`min-h-8 rounded-full px-3 text-xs font-medium ${phase === tab.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{tab.label}</button>)}</div>
          <div role="group" aria-label="Filter students by accommodation category" className="flex gap-1 rounded-full border border-slate-200 bg-white p-1">{categoryTabs.map(tab => <button key={tab.value} type="button" aria-pressed={category === tab.value} onClick={() => { setCategory(tab.value); setPage(1) }} className={`min-h-8 rounded-full px-3 text-xs font-medium ${category === tab.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{tab.label}</button>)}</div></div>
          <div ref={listRef} className="mt-4 max-h-[42rem] overflow-y-auto overscroll-contain"><div className="relative" style={{ height: studentVirtualizer.getTotalSize() }}>{studentVirtualizer.getVirtualItems().map(virtualRow => { const student = data.students[virtualRow.index]!; const studentPhase = phaseFor(student); const current = student.id === activeStudent?.id; return <article key={student.id} data-index={virtualRow.index} ref={studentVirtualizer.measureElement} className={`absolute left-0 top-0 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${current ? 'border-indigo-200 bg-white' : 'border-slate-100 bg-white/90 hover:bg-white'}`} style={{ transform: `translateY(${virtualRow.start}px)` }}>
            <div className="flex min-w-[220px] flex-1 items-center gap-3"><StudentPhoto student={student} /><div className="min-w-0"><Link to={`/admin/students/${student.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-700">{student.user.name}</Link><p className="mt-0.5 text-xs text-slate-500">{student.registrationNo}</p></div></div>
            <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600"><span className="font-medium text-slate-800">{student.batch.programme.code} · {student.specializationCode ?? '—'}</span><span>Semester {student.semester?.ordinal ?? '—'}</span><span className="rounded-full bg-slate-100 px-2 py-1 font-medium">{categoryLabel(student.accommodationCategory)}</span><span className={`rounded-full px-2 py-1 font-semibold ${studentPhase ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500'}`}>{phaseText(studentPhase)}</span><span className={`rounded-full px-2 py-1 font-medium ${student.verification === 'VERIFIED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{student.verification === 'VERIFIED' ? 'Verified' : student.verification}</span></div>
            <div className="ml-auto flex items-center gap-1.5"><button type="button" onClick={() => { setSelected(student); setIdOpen(true) }} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"><IdCard size={15} />Open ID</button><Link to={`/admin/students/${student.id}`} aria-label={`Open ${student.user.name}'s profile`} className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"><ArrowUpRight size={16} /></Link></div>
          </article> })}{!data.students.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-10 text-center text-sm text-slate-500">No students match these filters.</div>}</div></div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 text-sm text-slate-500"><span>{data.pagination.total ? `${number.format((page - 1) * data.pagination.limit + 1)}–${number.format(Math.min(page * data.pagination.limit, data.pagination.total))} of ${number.format(data.pagination.total)}` : '0 students'}</span><div className="flex items-center gap-2"><button type="button" aria-label="Previous page" disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} className="grid size-9 place-items-center rounded-full border border-slate-200 bg-white disabled:opacity-40"><ChevronLeft size={17} /></button><span className="min-w-16 text-center text-xs">Page {page} of {Math.max(data.pagination.pages, 1)}</span><button type="button" aria-label="Next page" disabled={page >= data.pagination.pages} onClick={() => setPage(value => value + 1)} className="grid size-9 place-items-center rounded-full border border-slate-200 bg-white disabled:opacity-40"><ChevronRight size={17} /></button></div></div>
        </section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <motion.section {...enterMotion} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">Student ID preview</h2><p className="mt-1 text-sm text-slate-500">Select any student to inspect or print</p></div><span className="grid size-9 place-items-center rounded-full bg-indigo-50 text-indigo-700"><IdCard size={17} /></span></div>
          {activeStudent ? <><div className="student-id-preview mt-5 rounded-2xl border border-slate-200 bg-white p-4"><div className="flex items-center justify-between border-b border-slate-100 pb-3"><div><p className="text-[10px] font-bold uppercase tracking-[.12em] text-indigo-700">CampusSync</p><p className="mt-0.5 text-[10px] text-slate-500">IIT Patna · Hybrid Programmes</p></div><span className="rounded-full bg-indigo-50 px-2 py-1 text-[9px] font-semibold text-indigo-700">DEC 2026</span></div><div className="mt-3 flex items-center gap-3"><StudentPhoto student={activeStudent} size={56} /><div className="min-w-0"><p className="truncate text-sm font-semibold">{activeStudent.user.name}</p><p className="mt-0.5 text-[11px] text-slate-500">{activeStudent.registrationNo}</p><p className="mt-1 text-[11px] font-medium text-slate-700">{activeStudent.batch.programme.code} · {activeStudent.specializationCode ?? '—'} · Sem {activeStudent.semester?.ordinal ?? '—'}</p></div></div><div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3"><span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">{phaseText(phaseFor(activeStudent))}</span><DemoQr seed={activeStudent.id} compact /></div><p className="mt-2 text-[9px] text-slate-400">Synthetic preview · not valid for access or verification</p></div>
            <div className="mt-4 grid grid-cols-2 gap-2"><button type="button" onClick={() => setIdOpen(true)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><IdCard size={15} />Open ID card</button><button type="button" onClick={() => { setIdOpen(true); window.setTimeout(() => printMode('id'), 120) }} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"><Printer size={15} />Print ID</button></div>
          </> : <p className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">Select a student from the directory to preview their ID.</p>}
        </motion.section>
        <motion.section {...enterMotion} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div><h2 className="text-lg font-semibold">Academic verification</h2><p className="mt-1 text-sm text-slate-500">Eligible records &amp; hostel category split</p></div><div className="relative mx-auto mt-5 h-36 w-64 max-w-full"><svg viewBox="0 0 240 145" className="h-full w-full" role="img" aria-label={`Academic verification ${data.metrics.total ? Math.round(data.metrics.verified / data.metrics.total * 100) : 0} percent`}>{Array.from({ length: 22 }, (_, index) => { const angle = Math.PI + Math.PI * index / 21; const cx = 120 + 88 * Math.cos(angle); const cy = 124 + 88 * Math.sin(angle); const rate = data.metrics.total ? data.metrics.verified / data.metrics.total : 0; const active = index < Math.round(rate * 22); return <line key={index} x1={cx - 5 * Math.sin(angle)} y1={cy + 5 * Math.cos(angle)} x2={cx + 5 * Math.sin(angle)} y2={cy - 5 * Math.cos(angle)} stroke={active ? '#6366F1' : '#E2E8F0'} strokeWidth="7" strokeLinecap="round" /> })}</svg><span className="absolute left-1/2 top-[39%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{data.metrics.total ? Math.round(data.metrics.verified / data.metrics.total * 100) : 0}%</span><div className="absolute inset-x-0 bottom-0 text-center"><p className="text-2xl font-semibold">{number.format(data.metrics.verified)} / {number.format(data.metrics.total)}</p><p className="mt-0.5 text-xs text-slate-500">verified academic profiles</p></div></div><div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">Men category</p><p className="mt-1 text-lg font-semibold">{number.format(data.metrics.men)}</p></div><div><p className="text-xs text-slate-500">Women category</p><p className="mt-1 text-lg font-semibold">{number.format(data.metrics.women)}</p></div></div></motion.section>
      </aside>
    </div>
    <section className="student-print-roster" aria-hidden="true">{printRows && <><h1>CampusSync · Student roster</h1><p>Filtered directory · Synthetic demonstration records · Printed {new Date().toLocaleDateString('en-IN')}</p><table><thead><tr><th>Photo</th><th>Roll number</th><th>Name</th><th>Programme</th><th>Semester</th><th>Category</th><th>Phase</th></tr></thead><tbody>{printRows.map(student => <tr key={student.id}><td><img src={portrait(student.user.name)} alt="" /></td><td>{student.registrationNo}</td><td>{student.user.name}</td><td>{student.batch.programme.code} · {student.specializationCode ?? '—'}</td><td>{student.semester?.ordinal ?? '—'}</td><td>{categoryLabel(student.accommodationCategory)}</td><td>{phaseText(phaseFor(student))}</td></tr>)}</tbody></table><p className="print-disclaimer">Unofficial synthetic demonstration records. Not an institutional roster.</p></>}</section>
    {activeStudent && <Dialog.Root open={idOpen} onOpenChange={setIdOpen}><Dialog.Portal><Dialog.Overlay className="fixed inset-0 z-40 bg-slate-950/50" /><Dialog.Content className="fixed left-1/2 top-1/2 z-50 max-h-[92vh] w-[min(94vw,36rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl bg-white p-5 shadow-2xl sm:p-6"><div className="flex items-start justify-between gap-4"><div><Dialog.Title className="text-lg font-semibold">Digital student ID</Dialog.Title><Dialog.Description className="mt-1 text-sm text-slate-500">Synthetic CampusSync preview, not an official institute credential.</Dialog.Description></div><Dialog.Close aria-label="Close ID card" className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50"><X size={17} /></Dialog.Close></div><div className="mt-5"><IdCardFace student={activeStudent} /></div><div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => printMode('id')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 px-4 text-sm font-medium hover:bg-slate-50"><Printer size={15} />Print ID card</button><button type="button" onClick={() => printMode('id')} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"><ArrowUpRight size={15} />Download / Save PDF</button></div></Dialog.Content></Dialog.Portal></Dialog.Root>}
  </div>
}
