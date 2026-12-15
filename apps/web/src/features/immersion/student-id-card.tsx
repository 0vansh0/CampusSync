import { useReducedMotion } from 'framer-motion'
import { useState, type PointerEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { CampusSyncMark } from '@/components/branding/CampusSyncLogo'

export type DirectoryStudent = {
  id: string; registrationNo: string; accommodationCategory: string; verification: string; academicStatus: string; specializationCode: string | null
  semester: { name: string; ordinal: number } | null; batch: { name: string; programme: { name: string; code: string } }
  user: { name: string; email: string }; phases: number[]
}

export const categoryLabel = (value: string) => /WOMEN|GIRL/i.test(value) ? 'Women' : /MEN|BOY/i.test(value) ? 'Men' : 'Unspecified'
export const phaseFor = (student: DirectoryStudent) => student.phases.includes(2) ? 2 : student.phases.includes(1) ? 1 : null
export const phaseText = (phase: number | null) => phase === 1 ? 'Phase 1 · 10–19 Dec' : phase === 2 ? 'Phase 2 · 20–29 Dec' : 'No phase match'
const initials = (name: string) => name.split(/\s+/).map(part => part[0]).join('').slice(0, 2).toUpperCase()

export function portrait(name: string) {
  const hue = [...name].reduce((sum, char) => sum + char.charCodeAt(0), 0) % 360
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96"><rect width="96" height="96" fill="hsl(${hue} 48% 90%)"/><path d="M15 96c3-22 15-33 33-33s30 11 33 33" fill="hsl(${hue} 38% 55%)"/><path d="M27 42c-1-20 8-30 22-30 15 0 23 11 21 31l-4 16H31z" fill="#334155"/><circle cx="48" cy="43" r="18" fill="#d9a887"/><path d="M29 38c2-18 10-26 21-26 14 0 21 10 21 27-7-2-13-8-17-14-7 9-15 13-25 13" fill="#263244"/><path d="M39 46h2m14 0h2" stroke="#334155" stroke-width="2" stroke-linecap="round"/><path d="M43 55c3 2 7 2 10 0" fill="none" stroke="#9a594c" stroke-width="2" stroke-linecap="round"/></svg>`
  return `data:image/svg+xml,${encodeURIComponent(svg)}`
}

export function StudentPhoto({ student, size = 44 }: { student: DirectoryStudent; size?: number }) {
  const [failed, setFailed] = useState(false)
  return <span className="relative grid shrink-0 place-items-center overflow-hidden rounded-full border border-slate-200 bg-indigo-50 text-xs font-semibold text-indigo-700" style={{ width: size, height: size }}>
    {failed ? initials(student.user.name) : <img src={portrait(student.user.name)} width={size} height={size} alt={`Synthetic portrait illustration for ${student.user.name}`} className="h-full w-full object-cover" onError={() => setFailed(true)} />}
  </span>
}

function DecorativeQr({ seed }: { seed: string }) {
  const size = 25
  const hash = [...seed].reduce((value, char) => (value * 31 + char.charCodeAt(0)) >>> 0, 7)
  const cells: Array<{ x: number; y: number }> = []
  const finder = (x: number, y: number) => {
    for (const [left, top] of [[0, 0], [size - 7, 0], [0, size - 7]]) {
      const dx = x - left; const dy = y - top
      if (dx >= 0 && dx < 7 && dy >= 0 && dy < 7) return dx === 0 || dx === 6 || dy === 0 || dy === 6 || (dx >= 2 && dx <= 4 && dy >= 2 && dy <= 4)
    }
    return null
  }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const pattern = finder(x, y)
    const mixed = Math.imul(hash ^ (x * 0x45d9f3b) ^ (y * 0x119de1f3), 0x27d4eb2d) >>> 0
    if (pattern ?? ((mixed >>> ((x + y) % 24)) & 1) === 1) cells.push({ x: x + 2, y: y + 2 })
  }
  return <svg className="student-id-qr block size-full" viewBox="0 0 29 29" role="img" aria-label="Decorative demo QR; not valid for access or verification" shapeRendering="crispEdges">
    <rect width="29" height="29" fill="#fff" />
    {cells.map(cell => <rect key={`${cell.x}-${cell.y}`} x={cell.x} y={cell.y} width="1" height="1" fill="#1a1f36" />)}
  </svg>
}

function IdCardFace({ student }: { student: DirectoryStudent }) {
  const { t } = useTranslation()
  const selectedPhase = phaseFor(student)
  const firstDay = selectedPhase === 2 ? 20 : 10
  const lastDay = selectedPhase === 2 ? 29 : 19
  const dateParts = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date())
  const dateValue = Object.fromEntries(dateParts.map(part => [part.type, part.value]))
  const kolkataYear = Number(dateValue.year)
  const kolkataMonth = Number(dateValue.month)
  const kolkataDay = Number(dateValue.day)
  const today = selectedPhase && kolkataYear === 2026 && kolkataMonth === 12 && kolkataDay >= firstDay && kolkataDay <= lastDay ? kolkataDay : null
  const rollDigits = student.registrationNo.match(/(\d+)\s*$/)?.[1]?.slice(-4).padStart(4, '0') ?? '0000'
  const days = Array.from({ length: 10 }, (_, index) => firstDay + index)
  const verified = student.verification === 'VERIFIED'
  return <article className="student-id-card-print student-id-face relative mx-auto w-full max-w-[350px] overflow-hidden rounded-[26px] bg-white text-[#1a1f36] shadow-[0_24px_48px_-20px_rgba(40,25,140,0.42)] ring-1 ring-indigo-700/10" aria-label={`Synthetic digital student ID for ${student.user.name}`}>
    <header className="relative overflow-hidden bg-[#5b3df5] px-5 pb-12 pt-8 text-white sm:px-[22px]">
      <span aria-hidden="true" className="absolute left-1/2 top-3 h-[11px] w-[62px] -translate-x-1/2 rounded-full bg-[#eceafb] shadow-inner" />
      <div className="relative z-[1] flex items-center justify-between gap-2.5">
        <span className="flex items-center gap-2 font-extrabold tracking-tight"><CampusSyncMark size={24} alt="" />CampusSync</span>
        <span className="rotate-[5deg] whitespace-nowrap rounded-md border-2 border-dashed border-[#9a5f0a] bg-[#fdf0cf] px-2 py-1 text-xs font-bold text-[#9a5f0a]">{t('studentIdCard.demoId')}</span>
      </div>
      <p className="relative z-[1] mt-3 text-sm font-medium text-white/95">{t('studentIdCard.instituteLine')}</p>
      <span aria-hidden="true" className="pointer-events-none absolute -bottom-6 -right-1 font-extrabold text-[92px] leading-none tracking-[-0.06em] text-white/[0.12]">{rollDigits}</span>
    </header>

    <div className="relative z-[1] -mt-9 flex items-start gap-3.5 px-5 sm:px-[22px]">
      <StudentPhoto student={student} size={84} />
      <div className="min-w-0 pt-2.5">
        <h3 className="truncate text-xl font-extrabold leading-tight tracking-tight">{student.user.name}</h3>
        <p className="mt-1 truncate text-sm tracking-[0.04em] text-slate-500">{student.registrationNo}</p>
      </div>
    </div>

    <div className="px-5 pt-3 sm:px-[22px]">
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${verified ? 'bg-[#e0f4e7] text-[#1d7a3b]' : 'bg-amber-50 text-amber-800'}`}>
        <span aria-hidden="true" className={`size-2 rounded-full ${verified ? 'bg-[#1d7a3b]' : 'bg-amber-600'}`} />
        {verified ? t('studentIdCard.verified') : t('studentIdCard.verificationState', { state: t(`studentIdCard.verification.${student.verification}`, { defaultValue: t('studentIdCard.verification.unknown') }) })}
      </span>
    </div>

    <div className="flex items-start justify-between gap-3.5 px-5 pt-4 sm:px-[22px]">
      <dl className="grid min-w-0 gap-2.5">
        <div><dt className="text-xs text-slate-500">{t('studentIdCard.programme')}</dt><dd className="mt-0.5 break-words text-sm font-semibold">{student.batch.programme.code} · {student.specializationCode ?? '—'}</dd></div>
        <div><dt className="text-xs text-slate-500">{t('studentIdCard.semester')}</dt><dd className="mt-0.5 text-sm font-semibold">{student.semester?.ordinal ?? '—'}</dd></div>
        <div><dt className="text-xs text-slate-500">{t('studentIdCard.hostelCategory')}</dt><dd className="mt-0.5 text-sm font-semibold">{t(`studentIdCard.category.${/WOMEN|GIRL/i.test(student.accommodationCategory) ? 'women' : /MEN|BOY/i.test(student.accommodationCategory) ? 'men' : 'unspecified'}`)}</dd></div>
        <div><dt className="text-xs text-slate-500">{t('studentIdCard.assignedPhase')}</dt><dd className="mt-0.5 text-sm font-semibold">{selectedPhase ? t('studentIdCard.phase', { number: selectedPhase }) : t('studentIdCard.notAssigned')}</dd></div>
      </dl>
      <div className="w-[112px] shrink-0 rounded-2xl border-2 border-[#5b3df5] bg-[#efeafe] p-2">
        <DecorativeQr seed={student.id} />
        <p className="mt-1.5 text-center text-xs leading-tight text-slate-600">{t('studentIdCard.qrCaption')}</p>
      </div>
    </div>

    <section className="px-5 pb-5 pt-4 sm:px-[22px]" aria-label={t('studentIdCard.immersionDays')}>
      <p className="mb-2 flex items-center justify-between gap-2 text-xs text-slate-500"><span>{t('studentIdCard.immersionTitle')}</span><strong className="whitespace-nowrap text-slate-800">{selectedPhase ? t('studentIdCard.dateRange', { first: firstDay, last: lastDay }) : t('studentIdCard.noPhase')}</strong></p>
      <div className="grid grid-cols-10 gap-[3px] pt-1" aria-label={selectedPhase ? `Phase ${selectedPhase}: ${firstDay} to ${lastDay} December` : 'No assigned phase dates'}>
        {days.map(day => {
          const on = day === today
          const past = today !== null && day < today
          return <span key={day} className={`grid h-[30px] place-items-center rounded-[5px] text-xs font-semibold transition-transform ${on ? '-translate-y-1 bg-[#5b3df5] text-white shadow-md' : past ? 'bg-[#d6cdfb] text-[#3d26c4]' : 'bg-[#efeafe] text-[#3d26c4]'}`}>{day}</span>
        })}
      </div>
    </section>

    <footer className="student-id-tear relative border-t-2 border-dashed border-[#cfd3e8] px-4 py-3 text-center text-xs font-medium text-slate-500">{t('studentIdCard.disclaimer')}</footer>
  </article>
}

export function LanyardStudentId({ student }: { student: DirectoryStudent }) {
  const reducedMotion = useReducedMotion()
  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (reducedMotion) return
    const card = event.currentTarget.querySelector<HTMLElement>('.student-id-tilt')
    if (!card) return
    const rect = card.getBoundingClientRect()
    const x = Math.max(-0.6, Math.min(0.6, (event.clientX - rect.left) / rect.width - 0.5))
    const y = Math.max(-0.6, Math.min(0.6, (event.clientY - rect.top) / rect.height - 0.5))
    card.style.transform = `rotateY(${x * 12}deg) rotateX(${-y * 7}deg)`
  }
  const resetTilt = (event: PointerEvent<HTMLDivElement>) => {
    const card = event.currentTarget.querySelector<HTMLElement>('.student-id-tilt')
    if (card) card.style.transform = ''
  }
  return <div className="student-id-lanyard mx-auto flex w-full flex-col items-center" onPointerMove={handlePointerMove} onPointerLeave={resetTilt}>
    <div aria-hidden="true" className="h-[90px] w-[38px] rounded-b-[4px] bg-[repeating-linear-gradient(180deg,#5b3df5_0_14px,#3d26c4_14px_16px)]" />
    <div aria-hidden="true" className="relative z-[2] -mt-1 h-[34px] w-[30px] rounded-t-md rounded-b-[14px] bg-[linear-gradient(135deg,#e9e7f6,#a9a6c9)] shadow-[0_3px_6px_rgba(20,18,43,0.35)] after:absolute after:-bottom-2.5 after:left-1/2 after:h-4 after:w-1.5 after:-translate-x-1/2 after:rounded-sm after:bg-[#8c88b3]" />
    <div className="student-id-stage -mt-1 flex w-full justify-center px-2" style={{ perspective: '1200px' }}>
      <div className="student-id-tilt w-full max-w-[350px]" style={{ transformOrigin: '50% 0', transition: reducedMotion ? 'none' : 'transform 250ms ease-out' }}>
        <IdCardFace student={student} />
      </div>
    </div>
  </div>
}

export function StudentIdPrintTarget({ student }: { student: DirectoryStudent }) {
  return <div className="student-id-print-target hidden" aria-hidden="true"><IdCardFace student={student} /></div>
}
