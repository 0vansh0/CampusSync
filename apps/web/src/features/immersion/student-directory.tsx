import { useRef, useState } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import { useVirtualizer } from '@tanstack/react-virtual'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { motion, useReducedMotion } from 'framer-motion'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Calendar, CalendarCheck, ChevronLeft, ChevronRight, IdCard, Printer, Search, ShieldCheck, Upload, Users, X } from 'lucide-react'
import { ErrorState } from '@/components/ui/surfaces'
import { authorized, getData, useSession } from '@/services/api'
import { categoryLabel, LanyardStudentId, phaseFor, phaseText, portrait, StudentIdPrintTarget, StudentPhoto, type DirectoryStudent } from './student-id-card'

type StudentOverview = {
  metrics: { total: number; phaseOne: number; phaseTwo: number; verified: number; men: number; women: number }
  distribution: Array<{ programme: string; code: string; total: number; phaseOne: number; phaseTwo: number; cohorts: Array<{ semester: number | null; specialization: string | null; total: number; phaseOne: number; phaseTwo: number }> }>
  students: DirectoryStudent[]; pagination: { page: number; limit: number; total: number; pages: number }
}

const number = new Intl.NumberFormat('en-IN')

export function StudentDirectory() {
  const { t } = useTranslation()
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
    const clear = () => {
      window.clearTimeout(fallback)
      window.removeEventListener('afterprint', clear)
      if (document.body.dataset.studentPrint === mode) delete document.body.dataset.studentPrint
    }
    const fallback = window.setTimeout(clear, 60_000)
    window.addEventListener('afterprint', clear, { once: true })
    window.requestAnimationFrame(() => window.print())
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
  if (query.isPending) return <div className="space-y-5"><header><h1 className="text-2xl font-semibold sm:text-3xl">{t('studentDirectory.title')}</h1><p className="mt-2 text-sm text-slate-600">{t('studentDirectory.detail')}</p></header><div className="grid gap-5 lg:grid-cols-12"><div className="h-48 animate-pulse rounded-3xl bg-white lg:col-span-8" /><div className="h-48 animate-pulse rounded-3xl bg-white lg:col-span-4" /></div></div>
  if (query.isError || !data) return <div className="space-y-5"><header><h1 className="text-2xl font-semibold sm:text-3xl">{t('studentDirectory.title')}</h1><p className="mt-2 text-sm text-slate-600">{t('studentDirectory.detail')}</p></header><ErrorState message={query.error?.message ?? t('studentDirectory.unavailable')} retry={() => void query.refetch()} /></div>

  const metrics = [
    { title: t('studentDirectory.total'), value: data.metrics.total, caption: t('studentDirectory.activeHybrid'), icon: Users, tint: 'bg-indigo-50 text-indigo-700' },
    { title: t('studentDirectory.phaseOne'), value: data.metrics.phaseOne, caption: t('studentDirectory.phaseOneDates'), icon: Calendar, tint: 'bg-sky-50 text-sky-700' },
    { title: t('studentDirectory.phaseTwo'), value: data.metrics.phaseTwo, caption: t('studentDirectory.phaseTwoDates'), icon: CalendarCheck, tint: 'bg-blue-50 text-blue-700' },
    { title: t('studentDirectory.verifiedProfiles'), value: data.metrics.verified, caption: `${data.metrics.total ? Math.round(data.metrics.verified / data.metrics.total * 100) : 0}% ${t('studentDirectory.academicVerified')}`, icon: ShieldCheck, tint: 'bg-emerald-50 text-emerald-700' },
  ]
  const phaseTabs = [{ value: 'ALL', label: t('studentDirectory.allPhases') }, { value: 'PHASE_1', label: t('studentDirectory.phaseOne') }, { value: 'PHASE_2', label: t('studentDirectory.phaseTwo') }] as const
  const categoryTabs = [{ value: 'ALL', label: t('studentDirectory.allCategories') }, { value: 'MEN', label: t('studentDirectory.men') }, { value: 'WOMEN', label: t('studentDirectory.women') }] as const

  return <div className="space-y-5">
    <header className="flex flex-wrap items-end justify-between gap-4"><div><h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t('studentDirectory.title')}</h1><p className="mt-2 text-sm leading-6 text-slate-600">{t('studentDirectory.detail')}</p></div><div className="flex flex-wrap gap-2"><button type="button" disabled={printing || !data.pagination.total} onClick={() => void printRoster()} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"><Printer size={16} />{printing ? t('studentDirectory.preparingList') : t('studentDirectory.printList')}</button><Link to="/admin/students/import" className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"><Upload size={16} />{t('studentDirectory.import')}</Link></div></header>
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
      <div className="flex flex-col gap-5 lg:col-span-8">
        <section aria-label={t('studentDirectory.metricGroup')} className="grid grid-cols-2 gap-4 sm:grid-cols-4">{metrics.map(({ title, value, caption, icon: Icon, tint }, index) => <motion.article key={title} {...enterMotion} transition={reducedMotion ? undefined : { delay: index * .04, duration: .28 }} className="rounded-3xl border border-white bg-white/95 p-4 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-5"><div className="flex items-start justify-between gap-2"><p className="text-xs font-medium text-slate-500 sm:text-sm">{title}</p><span className={`grid size-9 shrink-0 place-items-center rounded-xl ${tint}`}><Icon size={17} /></span></div><p className="mt-4 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{number.format(value)}</p><p className="mt-1 text-xs leading-5 text-slate-500">{caption}</p></motion.article>)}</section>
        <motion.section {...enterMotion} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div><h2 className="text-lg font-semibold">{t('studentDirectory.distributionTitle')}</h2><p className="mt-1 text-sm text-slate-500">{t('studentDirectory.distributionDescription')}</p></div>
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-5">{data.distribution.map(item => { const max = Math.max(1, ...data.distribution.flatMap(row => [row.phaseOne, row.phaseTwo])); return <div key={item.code} tabIndex={0} title={t('studentDirectory.distributionTooltip',{programme:item.programme,total:item.total,phaseOne:item.phaseOne,phaseTwo:item.phaseTwo})} className="group relative rounded-2xl bg-slate-50/70 px-3 py-3 text-center"><div className="flex h-36 items-end justify-center gap-2"><div className="h-full w-6 overflow-hidden rounded-full bg-slate-200"><div className="mt-auto rounded-full bg-indigo-300" style={{ height: `${Math.max(4, item.phaseOne / max * 124)}px`, marginTop: `${144 - Math.max(4, item.phaseOne / max * 124)}px` }} /></div><div className="h-full w-6 overflow-hidden rounded-full bg-slate-200"><div className="mt-auto rounded-full bg-indigo-600" style={{ height: `${Math.max(4, item.phaseTwo / max * 124)}px`, marginTop: `${144 - Math.max(4, item.phaseTwo / max * 124)}px` }} /></div></div><div className="mt-2 flex justify-center gap-3 text-[10px] text-slate-500"><span>{t('studentDirectory.phaseOneShort')} {number.format(item.phaseOne)}</span><span className="text-indigo-700">{t('studentDirectory.phaseTwoShort')} {number.format(item.phaseTwo)}</span></div><p className="mt-2 truncate text-sm font-semibold">{item.code || item.programme}</p><p className="mt-0.5 text-xs text-slate-500">{t('studentDirectory.verifiedCount',{count:number.format(item.total)})}</p><div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden max-h-64 w-64 -translate-x-1/2 overflow-y-auto rounded-xl bg-slate-900 p-3 text-left text-xs leading-5 text-white shadow-lg group-hover:block group-focus:block"><strong>{item.programme}</strong>{item.cohorts.map((cohort, index) => <span key={`${cohort.semester}-${cohort.specialization}-${index}`} className="mt-1 block">{t('studentDirectory.semesterOrdinal',{number:cohort.semester ?? '—'})} · {cohort.specialization ?? t('studentDirectory.noSpecialization')}: {number.format(cohort.total)} · {t('studentDirectory.phaseOneShort')} {number.format(cohort.phaseOne)} / {t('studentDirectory.phaseTwoShort')} {number.format(cohort.phaseTwo)}</span>)}</div></div> })}{!data.distribution.length && <p className="col-span-full py-8 text-center text-sm text-slate-500">{t('studentDirectory.noDistribution')}</p>}</div>
          <div className="mt-3 flex gap-4 text-xs text-slate-500"><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-indigo-300" />{t('studentDirectory.phaseOne')}</span><span className="inline-flex items-center gap-1.5"><i className="size-2.5 rounded-full bg-indigo-600" />{t('studentDirectory.phaseTwo')}</span></div>
        </motion.section>
        <section className="rounded-3xl border border-white/80 bg-white/75 p-4 backdrop-blur-md sm:p-5"><div className="flex flex-wrap items-center gap-2"><label className="relative min-w-52 flex-1"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input aria-label={t('studentDirectory.searchByNameRoll')} placeholder={t('studentDirectory.nameOrRollPlaceholder')} value={search} onChange={event => setSearchFilter(event.target.value)} className="min-h-10 w-full rounded-full border border-slate-200 bg-white pl-9 pr-4 text-sm outline-none focus:border-blue-400" /></label>
          <div role="group" aria-label={t('studentDirectory.filterPhase')} className="flex gap-1 rounded-full border border-slate-200 bg-white p-1">{phaseTabs.map(tab => <button key={tab.value} type="button" aria-pressed={phase === tab.value} onClick={() => { setPhase(tab.value); setPage(1) }} className={`min-h-8 rounded-full px-3 text-xs font-medium ${phase === tab.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{tab.label}</button>)}</div>
          <div role="group" aria-label={t('studentDirectory.filterCategory')} className="flex gap-1 rounded-full border border-slate-200 bg-white p-1">{categoryTabs.map(tab => <button key={tab.value} type="button" aria-pressed={category === tab.value} onClick={() => { setCategory(tab.value); setPage(1) }} className={`min-h-8 rounded-full px-3 text-xs font-medium ${category === tab.value ? 'bg-slate-900 text-white' : 'text-slate-600 hover:bg-slate-50'}`}>{tab.label}</button>)}</div></div>
          <div ref={listRef} className="mt-4 max-h-[42rem] overflow-y-auto overscroll-contain"><div className="relative" style={{ height: studentVirtualizer.getTotalSize() }}>{studentVirtualizer.getVirtualItems().map(virtualRow => { const student = data.students[virtualRow.index]!; const studentPhase = phaseFor(student); const current = student.id === activeStudent?.id; return <article key={student.id} data-index={virtualRow.index} ref={studentVirtualizer.measureElement} className={`absolute left-0 top-0 flex w-full flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 transition-colors ${current ? 'border-indigo-200 bg-white' : 'border-slate-100 bg-white/90 hover:bg-white'}`} style={{ transform: `translateY(${virtualRow.start}px)` }}>
            <div className="flex min-w-[220px] flex-1 items-center gap-3"><StudentPhoto student={student} /><div className="min-w-0"><Link to={`/admin/students/${student.id}`} className="block truncate text-sm font-semibold text-slate-900 hover:text-blue-700">{student.user.name}</Link><p className="mt-0.5 text-xs text-slate-500">{student.registrationNo}</p></div></div>
            <div className="flex min-w-[200px] flex-1 flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-slate-600"><span className="font-medium text-slate-800">{student.batch.programme.code} · {student.specializationCode ?? '—'}</span><span>{t('studentDirectory.semesterOrdinal',{number:student.semester?.ordinal ?? '—'})}</span><span className="rounded-full bg-slate-100 px-2 py-1 font-medium">{t(student.accommodationCategory==='WOMEN'?'studentDirectory.women':'studentDirectory.men')}</span><span className={`rounded-full px-2 py-1 font-semibold ${studentPhase ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-500'}`}>{studentPhase ? `${t('studentDirectory.phaseCount',{phase:studentPhase})} · ${t(studentPhase===1?'studentDirectory.phaseOneDates':'studentDirectory.phaseTwoDates')}` : t('studentDirectory.notAssigned')}</span><span className={`rounded-full px-2 py-1 font-medium ${student.verification === 'VERIFIED' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-800'}`}>{student.verification === 'VERIFIED' ? t('studentDirectory.verifiedStatus') : student.verification}</span></div>
            <div className="ml-auto flex items-center gap-1.5"><button type="button" onClick={() => { setSelected(student); setIdOpen(true) }} className="inline-flex min-h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:text-blue-700"><IdCard size={15} />{t('studentDirectory.openIdAction')}</button><Link to={`/admin/students/${student.id}`} aria-label={t('studentDirectory.openStudentProfile',{name:student.user.name})} className="grid size-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 hover:text-slate-900"><ArrowUpRight size={16} /></Link></div>
          </article> })}{!data.students.length && <div className="rounded-2xl border border-dashed border-slate-300 bg-white/70 px-4 py-10 text-center text-sm text-slate-500">{t('studentDirectory.emptyFilters')}</div>}</div></div>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-4 text-sm text-slate-500"><span>{data.pagination.total ? t('studentDirectory.rangeOf',{range:`${number.format((page - 1) * data.pagination.limit + 1)}–${number.format(Math.min(page * data.pagination.limit, data.pagination.total))}`,total:number.format(data.pagination.total)}) : t('studentDirectory.zeroStudents')}</span><div className="flex items-center gap-2"><button type="button" aria-label={t('studentDirectory.previousPage')} disabled={page <= 1} onClick={() => setPage(value => Math.max(1, value - 1))} className="grid size-9 place-items-center rounded-full border border-slate-200 bg-white disabled:opacity-40"><ChevronLeft size={17} /></button><span className="min-w-16 text-center text-xs">{t('studentDirectory.pageOf',{page,pages:Math.max(data.pagination.pages,1)})}</span><button type="button" aria-label={t('studentDirectory.nextPage')} disabled={page >= data.pagination.pages} onClick={() => setPage(value => value + 1)} className="grid size-9 place-items-center rounded-full border border-slate-200 bg-white disabled:opacity-40"><ChevronRight size={17} /></button></div></div>
        </section>
      </div>
      <aside className="flex flex-col gap-5 lg:col-span-4">
        <motion.section {...enterMotion} className="student-id-dashboard-panel rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div className="flex items-start justify-between gap-2"><div><h2 className="text-lg font-semibold">{t('studentDirectory.idPreview')}</h2><p className="mt-1 text-sm text-slate-500">{t('studentDirectory.idPreviewDetail')}</p></div><span className="grid size-9 place-items-center rounded-full bg-indigo-50 text-indigo-700"><IdCard size={17} /></span></div>
          {activeStudent ? <><div className="student-id-preview mt-5"><LanyardStudentId student={activeStudent} /></div>
            <div className="mt-4 grid grid-cols-2 gap-2 print:hidden"><button type="button" onClick={() => setIdOpen(true)} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 hover:bg-slate-50"><IdCard size={15} />{t('studentDirectory.openIdCard')}</button><button type="button" onClick={() => printMode('id')} className="inline-flex min-h-10 items-center justify-center gap-2 rounded-full bg-slate-900 px-3 text-xs font-semibold text-white hover:bg-slate-800"><Printer size={15} />{t('studentDirectory.printId')}</button></div>
          </> : <p className="mt-5 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">{t('studentDirectory.selectStudent')}</p>}
        </motion.section>
        <motion.section {...enterMotion} className="rounded-3xl border border-white bg-white/95 p-5 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-6"><div><h2 className="text-lg font-semibold">{t('studentDirectory.academicVerificationTitle')}</h2><p className="mt-1 text-sm text-slate-500">{t('studentDirectory.eligibleHostelSplit')}</p></div><div className="relative mx-auto mt-5 h-36 w-64 max-w-full"><svg viewBox="0 0 240 145" className="h-full w-full" role="img" aria-label={`Academic verification ${data.metrics.total ? Math.round(data.metrics.verified / data.metrics.total * 100) : 0} percent`}>{Array.from({ length: 22 }, (_, index) => { const angle = Math.PI + Math.PI * index / 21; const cx = 120 + 88 * Math.cos(angle); const cy = 124 + 88 * Math.sin(angle); const rate = data.metrics.total ? data.metrics.verified / data.metrics.total : 0; const active = index < Math.round(rate * 22); return <line key={index} x1={cx - 5 * Math.sin(angle)} y1={cy + 5 * Math.cos(angle)} x2={cx + 5 * Math.sin(angle)} y2={cy - 5 * Math.cos(angle)} stroke={active ? '#6366F1' : '#E2E8F0'} strokeWidth="7" strokeLinecap="round" /> })}</svg><span className="absolute left-1/2 top-[39%] -translate-x-1/2 rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">{data.metrics.total ? Math.round(data.metrics.verified / data.metrics.total * 100) : 0}%</span><div className="absolute inset-x-0 bottom-0 text-center"><p className="text-2xl font-semibold">{number.format(data.metrics.verified)} / {number.format(data.metrics.total)}</p><p className="mt-0.5 text-xs text-slate-500">{t('studentDirectory.verifiedAcademicProfiles')}</p></div></div><div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4"><div><p className="text-xs text-slate-500">{t('studentDirectory.menCategoryLabel')}</p><p className="mt-1 text-lg font-semibold">{number.format(data.metrics.men)}</p></div><div><p className="text-xs text-slate-500">{t('studentDirectory.womenCategoryLabel')}</p><p className="mt-1 text-lg font-semibold">{number.format(data.metrics.women)}</p></div></div></motion.section>
      </aside>
    </div>
    <section className="student-print-roster" aria-hidden="true">{printRows && <><h1>{t('studentDirectory.rosterTitle')}</h1><p>{t('studentDirectory.rosterPrintMeta',{date:new Date().toLocaleDateString()})}</p><table><thead><tr><th>{t('studentDirectory.rosterPhoto')}</th><th>{t('studentDirectory.rosterRoll')}</th><th>{t('studentDirectory.rosterName')}</th><th>{t('studentDirectory.rosterProgramme')}</th><th>{t('studentDirectory.rosterSemester')}</th><th>{t('studentDirectory.rosterCategory')}</th><th>{t('studentDirectory.rosterPhase')}</th></tr></thead><tbody>{printRows.map(student => <tr key={student.id}><td><img src={portrait(student.user.name)} alt="" /></td><td>{student.registrationNo}</td><td>{student.user.name}</td><td>{student.batch.programme.code} · {student.specializationCode ?? '—'}</td><td>{student.semester?.ordinal ?? '—'}</td><td>{categoryLabel(student.accommodationCategory)}</td><td>{phaseText(phaseFor(student))}</td></tr>)}</tbody></table><p className="print-disclaimer">{t('studentDirectory.rosterDisclaimerText')}</p></>}</section>
    {activeStudent && <>
      <StudentIdPrintTarget student={activeStudent} />
      <Dialog.Root open={idOpen} onOpenChange={setIdOpen}><Dialog.Portal><Dialog.Overlay className="student-id-modal-backdrop fixed inset-0 z-40 bg-slate-950/50 backdrop-blur-sm print:hidden" /><Dialog.Content className="student-id-modal fixed left-1/2 top-1/2 z-50 max-h-[94vh] w-[min(94vw,38rem)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-3xl border border-white/70 bg-white/95 p-5 shadow-2xl backdrop-blur-xl sm:p-6 print:hidden"><div className="flex items-start justify-between gap-4"><div><Dialog.Title className="text-lg font-semibold">{t('studentDirectory.idTitle')}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-slate-500">{t('studentDirectory.idDescription')}</Dialog.Description></div><Dialog.Close aria-label={t('studentDirectory.closeId')} className="grid size-9 shrink-0 place-items-center rounded-full border border-slate-200 text-slate-500 hover:bg-slate-50"><X size={17} /></Dialog.Close></div><div className="mt-4"><LanyardStudentId student={activeStudent} /></div><div className="mt-4 flex flex-wrap justify-end gap-2"><button type="button" onClick={() => printMode('id')} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-200 px-4 text-sm font-medium hover:bg-slate-50"><Printer size={15} />{t('studentDirectory.printIdCard')}</button><button type="button" onClick={() => printMode('id')} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-slate-900 px-4 text-sm font-medium text-white hover:bg-slate-800"><Printer size={15} />{t('studentDirectory.printSavePdf')}</button></div></Dialog.Content></Dialog.Portal></Dialog.Root>
    </>}
  </div>
}
