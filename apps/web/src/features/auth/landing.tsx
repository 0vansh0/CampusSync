import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { ArrowUpRight, Check, CheckCircle2, Copy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { TopMenuHeader } from '@/components/navigation/TopMenuHeader'
import { CampusSyncBrand } from '@/components/branding/CampusSyncLogo'

type PublicRule = { programmeCode: string; specializationMode: 'UNRESTRICTED'|'ANY'|'SELECTED'; specializationCodes: string[]; semesterOrdinals: number[] }
type PublicPhase = { id: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; checkInOpen: string|null; checkoutDeadline: string|null; turnoverBufferMinutes: number; rules: PublicRule[] }
type PublicEvent = { id: string; name: string; description: string|null; location: string|null; status: string; timezone: string; startsAt: string; endsAt: string; phases: PublicPhase[] }
type PublicSchedule = { items: PublicEvent[] }
const partsInZone = (value: string, timeZone: string, withTime = true) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone, day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
}).formatToParts(new Date(value)).map(part => [part.type, part.value]))
const dateInZone = (value: string, zone: string) => { const p = partsInZone(value, zone, false); return `${p.day} ${p.month} ${p.year}` }
const dateTimeInZone = (value: string, zone: string) => { const p = partsInZone(value, zone); return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod?.toUpperCase() ?? ''} ${zone === 'Asia/Kolkata' ? 'IST' : zone}`.replace(/\s+/g, ' ').trim() }
const localCalendarStamp = (value: string, zone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value)).map(part => [part.type, part.value]))
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`
}
function matchPhase(phases: PublicPhase[], programme: string, specialization: string, semester: string) {
  if (!programme || !semester) return null
  return phases.find(phase => !['DRAFT', 'CANCELLED', 'ARCHIVED'].includes(phase.status) && phase.rules.some(rule =>
    rule.programmeCode === programme && rule.semesterOrdinals.includes(Number(semester))
    && (rule.specializationMode === 'UNRESTRICTED' || (rule.specializationMode === 'ANY' && !!specialization)
      || (rule.specializationMode === 'SELECTED' && !!specialization && rule.specializationCodes.includes(specialization))))) ?? null
}
function ruleSummary(rule: PublicRule) {
  const specialization = rule.specializationMode === 'SELECTED' ? rule.specializationCodes.join(' / ') : rule.specializationMode === 'ANY' ? 'Any specialization' : ''
  return [rule.programmeCode, specialization, `Sem ${rule.semesterOrdinals.join(', ')}`].filter(Boolean).join(' · ')
}

export function Landing() {
  const motionRoot = useRef<HTMLElement>(null)
  const shouldReduceMotion = useReducedMotion()
  const [activeSlide, setActiveSlide] = useState(0)
  const [spaceIndex, setSpaceIndex] = useState(0)
  const [reuseStep, setReuseStep] = useState(0)
  const [programme, setProgramme] = useState('BS-MS')
  const [semester, setSemester] = useState('3')
  const [specialization, setSpecialization] = useState('AICS')
  const [checkFriend, setCheckFriend] = useState(false)
  const [friendProgramme, setFriendProgramme] = useState('')
  const [friendSemester, setFriendSemester] = useState('')
  const [friendSpecialization, setFriendSpecialization] = useState('')
  const [transitMode, setTransitMode] = useState<'train' | 'flight'>('train')
  const [addressCopied, setAddressCopied] = useState(false)
  const [addressCopyFailed, setAddressCopyFailed] = useState(false)
  const [openFaq, setOpenFaq] = useState<string | null>(null)
  const scheduleQuery = useQuery<PublicSchedule>({ queryKey: ['public-schedule'], queryFn: async ({ signal }) => {
    const response = await fetch('/api/public/schedule', { signal, credentials: 'same-origin' })
    if (!response.ok) throw new Error('The published schedule is temporarily unavailable.')
    return response.json() as Promise<PublicSchedule>
  }, staleTime: 60_000 })
  const [travelChecklist, setTravelChecklist] = useState<boolean[]>(() => {
    if (typeof window === 'undefined') return [false, false, false, false]
    try {
      const saved: unknown = JSON.parse(window.localStorage.getItem('campussync_travel_checklist_v1') ?? 'null')
      if (Array.isArray(saved) && saved.length === 4) return saved.map(value => value === true)
    } catch { /* Ignore unavailable or malformed local storage. */ }
    return [false, false, false, false]
  })
  const scheduleEvents = scheduleQuery.data?.items ?? []
  const now = Date.now()
  const event = scheduleEvents.find(item => item.phases.some(phase => new Date(phase.accommodationEnd).getTime() > now)) ?? scheduleEvents[0]
  const phases = event?.phases ?? []
  const programmeOptions = [...new Set(phases.flatMap(phase => phase.rules.map(rule => rule.programmeCode)))].sort()
  const specializationOptions = [...new Set(phases.flatMap(phase => phase.rules.flatMap(rule => rule.specializationMode === 'SELECTED' ? rule.specializationCodes : [])))].sort()
  const semesterOptions = [...new Set(phases.flatMap(phase => phase.rules.flatMap(rule => rule.semesterOrdinals)))].sort((a,b) => a-b)
  const hasSpecialization = programme !== '' && phases.some(item => item.rules.some(rule => rule.programmeCode === programme && rule.specializationMode !== 'UNRESTRICTED'))
  const phase = matchPhase(phases, programme, specialization, semester)
  const hasSelection = programme !== '' && semester !== '' && (!hasSpecialization || specialization !== '')
  const assignment = phase ? { phase: phase.number, arrival: dateTimeInZone(phase.checkInOpen ?? phase.accommodationStart, event?.timezone ?? 'Asia/Kolkata'), departure: dateTimeInZone(phase.accommodationEnd, event?.timezone ?? 'Asia/Kolkata'), record: phase } : null
  const friendHasSpecialization = friendProgramme !== '' && phases.some(item => item.rules.some(rule => rule.programmeCode === friendProgramme && rule.specializationMode !== 'UNRESTRICTED'))
  const friendHasSelection = friendProgramme !== '' && friendSemester !== '' && (!friendHasSpecialization || friendSpecialization !== '')
  const friendPhase = matchPhase(phases, friendProgramme, friendSpecialization, friendSemester)
  const phaseOne = phases.find(item => item.number === 1 && item.status !== 'CANCELLED')
  const phaseTwo = phases.find(item => item.number === 2 && item.status !== 'CANCELLED')
  const activePhases = phases.filter(item => !['DRAFT', 'CANCELLED', 'ARCHIVED'].includes(item.status))
  const phaseDates = (item: PublicPhase) => `${dateInZone(item.accommodationStart, event?.timezone ?? 'Asia/Kolkata')} – ${dateInZone(item.accommodationEnd, event?.timezone ?? 'Asia/Kolkata')}`
  const phaseDateTimes = (item: PublicPhase) => `${dateTimeInZone(item.checkInOpen ?? item.accommodationStart, event?.timezone ?? 'Asia/Kolkata')} – ${dateTimeInZone(item.accommodationEnd, event?.timezone ?? 'Asia/Kolkata')}`
  const turnoverMinutes = phaseOne && phaseTwo ? Math.max(0, Math.round((new Date(phaseTwo.accommodationStart).getTime() - new Date(phaseOne.accommodationEnd).getTime()) / 60_000)) : 0
  const turnoverStart = phaseOne?.accommodationEnd
  const turnoverEnd = phaseTwo?.accommodationStart
  const reuseTabs = [
    { label: phaseOne?.name ?? 'Phase 1', date: phaseOne ? phaseDates(phaseOne) : 'Not published' },
    { label: 'Turnover', date: turnoverMinutes ? `${Math.floor(turnoverMinutes / 60)} hrs` : 'Not configured' },
    { label: phaseTwo?.name ?? 'Phase 2', date: phaseTwo ? phaseDates(phaseTwo) : 'Not published' },
  ]
  const travelItems = [
    ['Carry your college ID and admission letter', 'Keep any other ID requested in your official immersion instructions.'],
    ['Bring a bed roll and pillow', 'The institute hostel page says students should bring these.'],
    ['Confirm your arrival time and gate', 'Use the reporting point and time in your immersion instructions.'],
    ['Save your booking confirmation', 'Keep the hostel, room and stay dates handy when you arrive.'],
  ]
  const checkedTravelItems = travelChecklist.filter(Boolean).length
  async function copyCampusAddress() {
    try {
      await navigator.clipboard.writeText('Indian Institute of Technology Patna, Bihta, Patna, Bihar 801106')
      setAddressCopied(true)
      setAddressCopyFailed(false)
      window.setTimeout(() => setAddressCopied(false), 1800)
    } catch {
      setAddressCopied(false)
      setAddressCopyFailed(true)
    }
  }
  const startsIn = assignment ? Math.max(0, Math.ceil((new Date(assignment.record.accommodationStart).getTime() - now) / 86_400_000)) : 0
  const calendarStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const startDate = assignment ? localCalendarStamp(assignment.record.accommodationStart, event?.timezone ?? 'Asia/Kolkata') : ''
  const endDate = assignment ? localCalendarStamp(assignment.record.accommodationEnd, event?.timezone ?? 'Asia/Kolkata') : ''
  const calendarEvent = assignment && event ? `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//CampusSync//Immersion Schedule//EN\r\nBEGIN:VEVENT\r\nUID:campussync-${assignment.record.id}@campussync.example\r\nDTSTAMP:${calendarStamp}\r\nDTSTART;TZID=${event.timezone}:${startDate}\r\nDTEND;TZID=${event.timezone}:${endDate}\r\nSUMMARY:${event.name} — ${assignment.record.name}\r\nDESCRIPTION:CampusSync demonstration schedule. Confirm dates with your programme office.\r\nEND:VEVENT\r\nEND:VCALENDAR` : ''
  const calendarFile = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendarEvent)
  const googleCalendar = assignment && event ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${event.name} — ${assignment.record.name}`)}&dates=${startDate}%2F${endDate}&ctz=${encodeURIComponent(event.timezone)}&details=${encodeURIComponent('CampusSync demonstration schedule. Confirm dates with your programme office.')}` : '#schedule'
  const slides = [
    { src: '/images/landing/hostel-mess.webp', width: 1400, height: 1051, alt: 'Campus courtyard building reflected in water' },
    { src: '/images/landing/campus-sunset.webp', width: 1280, height: 960, alt: 'Bihta campus buildings at sunset' },
    { src: '/images/landing/hostel-exterior.webp', width: 1201, height: 1600, alt: 'Hostel exterior on the IIT Patna campus' },
  ]
  const galleryItems = [
    { label: 'Hostel exterior', src: '/images/landing/hostel-card.webp', alt: 'Hostel exterior on the IIT Patna campus', tags: ['Hostel exterior', 'Campus buildings'] },
    { label: 'Gym', src: '/images/landing/gym.webp', alt: 'Indoor fitness equipment', tags: ['Indoor fitness equipment', 'Student recreation'] },
    { label: 'Hostel mess', src: '/images/landing/mess.webp', alt: 'Hostel mess building on the IIT Patna campus', tags: ['Hostel mess', 'Campus dining building'] },
  ]
  const entranceVariants = {
    hidden: shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 },
    visible: { opacity: 1, y: 0, transition: shouldReduceMotion ? { duration: 0 } : { duration: 0.4, ease: [0.22, 1, 0.36, 1] as const } },
  }
  useEffect(() => {
    slides.slice(1).forEach(slide => {
      const image = new Image()
      image.src = slide.src
    })
    if (shouldReduceMotion) return
    let timer = 0
    const start = () => { if (!document.hidden && !timer) timer = window.setInterval(() => setActiveSlide(index => (index + 1) % slides.length), 6000) }
    const stop = () => { window.clearInterval(timer); timer = 0 }
    const onVisibility = () => document.hidden ? stop() : start()
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [shouldReduceMotion, slides.length])
  useEffect(() => {
    try { window.localStorage.setItem('campussync_travel_checklist_v1', JSON.stringify(travelChecklist)) } catch { /* Checklist remains usable when storage is unavailable. */ }
  }, [travelChecklist])
  useEffect(() => {
    const root = motionRoot.current
    if (!root) return
    const elements = root.querySelectorAll<HTMLElement>('[data-reveal]')
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      elements.forEach(element => element.classList.add('is-visible'))
      return
    }
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' })
    elements.forEach(element => observer.observe(element))
    return () => observer.disconnect()
  }, [])
  return <div className="landing-canvas min-h-screen bg-[#F7F8FC]">
    <TopMenuHeader portal="public" />
    <main ref={motionRoot} className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
      <section id="top" aria-label="Campus immersion overview" className="relative left-1/2 right-1/2 flex min-h-[100svh] w-screen -translate-x-1/2 flex-col justify-between overflow-hidden bg-[#F7F8FC] scroll-mt-28" style={{ clipPath: 'url(#heroBottomCurve)' }}>
        <svg aria-hidden="true" className="pointer-events-none absolute size-0" focusable="false"><defs><clipPath id="heroBottomCurve" clipPathUnits="objectBoundingBox"><path d="M 0,0 L 1,0 L 1,0.92 Q 0.5,1.02 0,0.94 Z" /></clipPath></defs></svg>
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden">
          <AnimatePresence initial={false} mode="wait">{slides.map(({src,width,height,alt},index)=>activeSlide===index&&<motion.img key={src} src={src} alt={alt} width={width} height={height} fetchPriority={index===0?'high':'auto'} loading="eager" initial={{opacity:shouldReduceMotion?1:0,scale:shouldReduceMotion?1:1.06}} animate={{opacity:1,scale:1}} exit={{opacity:shouldReduceMotion?1:0}} transition={{opacity:{duration:shouldReduceMotion?0:1.1},scale:{duration:shouldReduceMotion?0:6,ease:'easeOut'}}} className="absolute inset-0 size-full object-cover"/>)}</AnimatePresence>
          <div className="absolute inset-0 bg-slate-950/45 md:bg-gradient-to-r md:from-slate-950/65 md:via-slate-950/25 md:to-transparent"/>
        </div>
        <div className="relative z-10 mx-auto my-auto flex min-h-[100svh] w-full max-w-6xl items-center px-4 pb-28 pt-24 sm:px-6 sm:pt-28">
            <motion.div className="max-w-xl text-white drop-shadow-sm" variants={{ visible: { transition: { staggerChildren: shouldReduceMotion ? 0 : 0.1 } } }} initial="hidden" animate="visible">
              <motion.h1 variants={entranceVariants} className="max-w-xl text-4xl font-bold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-[56px]">December campus immersion hostel allotment</motion.h1>
              <motion.p variants={entranceVariants} className="mt-4 max-w-md text-base text-white/85 sm:text-lg">IIT Patna hybrid programmes · 10–29 Dec 2026</motion.p>
              <motion.div variants={entranceVariants} className="mt-7"><Button asChild className="inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-slate-950 shadow-lg transition-all hover:bg-slate-100"><Link to="/login">Student sign in <span aria-hidden="true">→</span></Link></Button></motion.div>
            </motion.div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 mx-auto flex max-w-6xl items-center justify-center px-4 sm:px-6">
          <a href="#schedule" onClick={event=>{event.preventDefault();document.getElementById('schedule')?.scrollIntoView({behavior:shouldReduceMotion?'auto':'smooth',block:'start'})}} className="pointer-events-auto inline-flex items-center rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">Scroll to schedule ↓</a>
          <div role="group" aria-label="Choose campus photo" className="pointer-events-auto absolute right-4 flex items-center gap-1.5 rounded-full bg-slate-950/20 px-2.5 py-2 backdrop-blur-md sm:right-6">{slides.map((slide,index)=><button key={slide.src} type="button" onClick={()=>setActiveSlide(index)} aria-label={`Show photo ${index+1}: ${slide.alt}`} aria-pressed={activeSlide===index} className="grid size-6 shrink-0 place-items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"><span aria-hidden="true" className={'size-2.5 rounded-full transition-all '+(activeSlide===index?'bg-white':'bg-white/45 hover:bg-white/75')} /></button>)}</div>
        </div>
      </section>
      <section id="timeline" aria-labelledby="timeline-title" className="scroll-mt-28 py-10 sm:py-14">
        <span id="schedule" className="block h-0 scroll-mt-28" aria-hidden="true" />
              <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
          <div><h2 id="timeline-title" className="text-2xl font-semibold tracking-tight">{event?.name ?? 'Published immersion schedule'}</h2><p className="mt-1 text-sm text-slate-600">Check your cohort and compare the published accommodation windows.</p></div>
          <a href="#help" className="inline-flex items-center gap-1 rounded-full border border-slate-200/80 bg-white px-4 py-2 text-sm font-medium text-slate-700">Schedule help <ArrowUpRight size={15}/></a>
        </div>
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <div data-reveal className="scroll-reveal flex flex-col justify-between rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-8">
            <div>
              <h3 className="text-xl font-semibold">Which phase are you in?</h3>
              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                <label htmlFor="phase-programme" className="block text-sm font-medium">Programme<select id="phase-programme" value={programme} onChange={event => { setProgramme(event.target.value); setSpecialization('') }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><option value="">Select programme</option>{programmeOptions.map(item=><option key={item}>{item}</option>)}</select></label>
                <label htmlFor="phase-specialization" className="block text-sm font-medium">Specialization<select id="phase-specialization" value={hasSpecialization ? specialization : 'NA'} disabled={!hasSpecialization || scheduleQuery.isPending} onChange={event => setSpecialization(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm disabled:text-slate-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><option value="">Select specialization</option><option value="NA">Not applicable</option>{specializationOptions.map(item=><option key={item}>{item}</option>)}</select></label>
                <label htmlFor="phase-semester" className="block text-sm font-medium">Semester<select id="phase-semester" value={semester} onChange={event => setSemester(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"><option value="">Select semester</option>{semesterOptions.map(item=><option key={item}>{item}</option>)}</select></label>
              </div>
              <div aria-live="polite" className="mt-4 border-t border-slate-100 pt-4">
                {!hasSelection ? <p className="text-sm text-slate-600">{scheduleQuery.isPending ? 'Loading the published schedule…' : scheduleQuery.isError ? 'The published schedule is temporarily unavailable. Try again later.' : !event ? 'No published immersion schedule is available.' : 'Select your programme and semester to see your dates.'}</p> : assignment && event?.status !== 'CANCELLED' ? <><p className="text-base font-medium leading-6">You’re in {assignment.record.name} · Arrive {assignment.arrival} · Leave {assignment.departure}.</p><p className="mt-1 text-sm text-slate-600">{now < new Date(assignment.record.accommodationStart).getTime() ? `Starts in ${startsIn} days` : now < new Date(assignment.record.accommodationEnd).getTime() ? 'This phase is in progress.' : 'This phase has ended.'}</p><div className="mt-3 flex flex-wrap gap-2"><a className="inline-flex min-h-9 items-center rounded-full bg-slate-900 px-3.5 text-xs font-medium text-white" href={googleCalendar} target="_blank" rel="noreferrer">Add to Google Calendar</a><a className="inline-flex min-h-9 items-center rounded-full border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700" href={calendarFile} download={`campussync-phase-${assignment.record.number}.ics`}>Download .ics</a></div></> : <p className="text-sm text-slate-600">{event?.status === 'CANCELLED' ? 'This immersion has been cancelled. Contact support for current guidance.' : 'No published phase rule matches this academic cohort.'}</p>}
              </div>
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs leading-5 text-slate-500">Dates wrong or missing? <a href="#help" className="font-medium text-slate-900 underline underline-offset-4">Contact the hostel office.</a></p>
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={checkFriend} onChange={event => setCheckFriend(event.target.checked)} className="size-4 accent-indigo-600" />Check a friend’s cohort</label>
              </div>
              {checkFriend && <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                <label className="text-sm">Friend’s programme<select value={friendProgramme} onChange={event => { setFriendProgramme(event.target.value); setFriendSpecialization('') }} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3"><option value="">Select programme</option>{programmeOptions.map(item=><option key={item}>{item}</option>)}</select></label>
                {friendHasSpecialization && <label className="text-sm">Specialization<select value={friendSpecialization} onChange={event => setFriendSpecialization(event.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3"><option value="">Select specialization</option>{specializationOptions.map(item=><option key={item}>{item}</option>)}</select></label>}
                <label className="text-sm">Semester<select value={friendSemester} onChange={event => setFriendSemester(event.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3"><option value="">Select semester</option>{semesterOptions.map(item=><option key={item}>{item}</option>)}</select></label>
                <p aria-live="polite" className="text-sm sm:col-span-3">{!friendHasSelection ? 'Choose your friend’s programme and semester to compare phases.' : !assignment || !friendPhase ? 'A phase is not listed for one of these cohorts.' : assignment.record.id === friendPhase.id ? `Compatible: you are both in ${friendPhase.name} (${phaseDates(friendPhase)}).` : `Incompatible: your friend is in ${friendPhase.name} (${phaseDates(friendPhase)}).`}</p>
              </div>}
            </div>
            <div className="mt-6 border-t border-slate-100 pt-5">
              <h4 className="mb-3 text-sm font-semibold">Phase eligibility by cohort</h4>
              <div className="grid gap-4 sm:grid-cols-2">{activePhases.map(item=><article key={item.id} className={`border-l-2 pl-3 ${assignment?.record.id===item.id?'border-indigo-500':'border-slate-200'}`}><div className="flex items-center justify-between gap-2"><h5 className="font-semibold">{item.name}</h5><span className="text-xs text-slate-500">{phaseDates(item)}</span></div><div className="mt-2 space-y-1 text-sm leading-6 text-slate-600">{item.rules.map((rule,index)=><p key={`${rule.programmeCode}-${index}`}>{ruleSummary(rule)}</p>)}</div></article>)}{!scheduleQuery.isPending&&!activePhases.length&&<p className="text-sm text-slate-500">No active phase windows are published.</p>}</div>
            </div>
          </div>
          <aside className="flex flex-col justify-between rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-4">
            <div className="flex items-start justify-between gap-3"><div><h3 className="text-xl font-semibold">Phase windows</h3><p className="mt-1 text-sm text-slate-600">Arrival and departure at a glance</p></div><span className="grid size-9 place-items-center rounded-full bg-slate-50 text-slate-700"><ArrowUpRight size={17}/></span></div>
            <div className="my-6 space-y-5">{activePhases.map(item=><div key={item.id} className="border-b border-slate-100 pb-4"><div className="flex items-center justify-between gap-2"><h4 className="font-semibold">{item.name}</h4><span className="text-xs text-slate-500">{phaseDates(item)}</span></div><p className="mt-2 text-sm text-slate-600">{phaseDateTimes(item)}</p></div>)}{turnoverStart&&turnoverEnd&&<div><div className="flex items-center justify-between gap-2"><h4 className="font-semibold">Turnover</h4><span className="text-xs text-slate-500">{Math.floor(turnoverMinutes/60)} hours</span></div><p className="mt-1 text-xs text-slate-600">{dateTimeInZone(turnoverStart,event?.timezone??'Asia/Kolkata')} – {dateTimeInZone(turnoverEnd,event?.timezone??'Asia/Kolkata')}</p><div className="mt-3 h-3 overflow-hidden rounded-full bg-amber-100"><div className="h-full w-full rounded-full bg-[repeating-linear-gradient(135deg,#f59e0b_0px,#f59e0b_7px,#fbbf24_7px,#fbbf24_14px)]"/></div><p className="mt-3 text-sm leading-6 text-slate-600">Follow the published instructions for room vacating and check-in during turnover.</p></div>}{scheduleQuery.isError&&<p className="text-sm text-slate-600">Published phase windows could not be loaded.</p>}{!scheduleQuery.isPending&&!event&&<p className="text-sm text-slate-600">No published phase windows are currently available.</p>}</div>
          </aside>
        </div>
      </section>

      <section id="hostels" aria-labelledby="stay-title" className="scroll-mt-24 py-10 sm:py-14" data-reveal>
        <div>
          <h2 id="stay-title" className="text-3xl font-bold tracking-tight text-[#052C65] sm:text-4xl">Where you’ll stay</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-slate-600 sm:text-base">Real photos of the hostels, and how the two phase windows share one bed. Confirm current facilities with Hostel Affairs before travel.</p>
        </div>
        <div id="space-gallery-panel" role="tabpanel" aria-labelledby={'space-tab-'+spaceIndex} className="relative mt-6 h-[320px] w-full overflow-hidden rounded-3xl bg-slate-200 shadow-sm sm:h-[400px]">
          <AnimatePresence mode="wait" initial={false}>
            {galleryItems.map((item,index)=>spaceIndex===index&&<motion.img key={item.src} src={item.src} alt={item.alt} width={index===2?800:index===1?600:601} height={index===2?601:800} loading="lazy" className="absolute inset-0 size-full object-cover" initial={{opacity:shouldReduceMotion?1:0,scale:shouldReduceMotion?1:1.03}} animate={{opacity:1,scale:1}} exit={{opacity:shouldReduceMotion?1:0}} transition={{duration:shouldReduceMotion?0:0.45,ease:[0.22,1,0.36,1]}}/>)}</AnimatePresence>
          <span className="absolute right-5 top-5 z-10 rounded-full bg-white/95 px-4 py-1.5 text-xs font-semibold text-slate-800 shadow-xs backdrop-blur-md">IIT Patna · Bihta campus</span>
          <div role="tablist" aria-label="Hostel photo gallery" className="absolute bottom-5 left-5 z-10 flex flex-wrap items-center gap-2">
            {galleryItems.map((item,index)=><button key={item.label} id={'space-tab-'+index} type="button" role="tab" aria-selected={spaceIndex===index} aria-controls="space-gallery-panel" onClick={()=>setSpaceIndex(index)} className={'rounded-full px-5 py-2.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white sm:text-sm '+(spaceIndex===index?'bg-white text-slate-900 shadow-md':'bg-[#0A316B]/90 text-white backdrop-blur-sm hover:bg-[#0A316B]')}>{item.label}</button>)}
          </div>
        </div>
        <div className="mt-5 grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <article className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div><h3 className="text-lg font-bold text-[#052C65] sm:text-xl">One bed across both phases</h3><p className="mt-1 text-xs text-slate-500 sm:text-sm">Sample room · Sample Hostel · Block A · Room 205 · Bed B</p></div>
                <span className="rounded-full bg-indigo-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-600">Sample stay window</span>
              </div>
              <div role="tablist" aria-label="Bed reuse timeline" className="mt-6 flex items-stretch gap-2">
                {reuseTabs.map(({label},index)=>{
                  const selected = reuseStep===index
                  const segmentClass = index===1
                    ? selected?'bg-slate-300 text-slate-900':'bg-slate-200/80 text-slate-600 hover:bg-slate-200'
                    : selected?'bg-[#052C65] text-white':'bg-[#0D5BD7] text-white hover:bg-[#0A4BB5]'
                  return <button key={label} type="button" role="tab" aria-selected={selected} onClick={()=>setReuseStep(index)} className={`min-h-[52px] cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 ${index===1?'w-20 shrink-0 rounded-xl px-2 text-center text-xs font-semibold':'flex-1 rounded-xl px-4 text-sm font-bold'} ${segmentClass}`}>{index===1&&turnoverMinutes?`${Math.floor(turnoverMinutes/60)} hrs`:label}</button>
                })}
              </div>
              <div className="mt-2.5 flex items-center gap-2 text-xs font-medium text-slate-600">
                <span className="flex-1 text-center">{phaseOne?`${dateInZone(phaseOne.accommodationStart,event?.timezone??'Asia/Kolkata')} – ${dateInZone(phaseOne.accommodationEnd,event?.timezone??'Asia/Kolkata')}`:'Dates unavailable'}</span>
                <span className="w-20 shrink-0 text-center">Turnover</span>
                <span className="flex-1 text-center">{phaseTwo?`${dateInZone(phaseTwo.accommodationStart,event?.timezone??'Asia/Kolkata')} – ${dateInZone(phaseTwo.accommodationEnd,event?.timezone??'Asia/Kolkata')}`:'Dates unavailable'}</span>
              </div>
              {!scheduleQuery.isPending&&!event&&<p className="mt-3 text-sm text-slate-500">Published phase reuse details are unavailable.</p>}
            </div>
          </article>
          <article className="flex flex-col justify-between rounded-3xl bg-white p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-5">
            <div>
              <dl className="space-y-2.5">
                <div className="flex items-center justify-between gap-4"><dt className="text-sm text-slate-500">{reuseStep===1?'Vacate':reuseStep===2?'Check-in':'Check-in'}</dt><dd className="text-right text-sm font-bold text-slate-900">{reuseStep===1&&phaseOne?dateTimeInZone(phaseOne.accommodationEnd,event?.timezone??'Asia/Kolkata'):reuseStep===2&&phaseTwo?dateTimeInZone(phaseTwo.checkInOpen??phaseTwo.accommodationStart,event?.timezone??'Asia/Kolkata'):phaseOne?dateTimeInZone(phaseOne.checkInOpen??phaseOne.accommodationStart,event?.timezone??'Asia/Kolkata'):'Unavailable'}</dd></div>
                <div className="flex items-center justify-between gap-4"><dt className="text-sm text-slate-500">{reuseStep===1?'Ready for turnover':reuseStep===2?'Checkout':'Checkout'}</dt><dd className="text-right text-sm font-bold text-slate-900">{reuseStep===1&&phaseTwo?dateTimeInZone(phaseTwo.checkInOpen??phaseTwo.accommodationStart,event?.timezone??'Asia/Kolkata'):reuseStep===2&&phaseTwo?dateTimeInZone(phaseTwo.accommodationEnd,event?.timezone??'Asia/Kolkata'):phaseOne?dateTimeInZone(phaseOne.accommodationEnd,event?.timezone??'Asia/Kolkata'):'Unavailable'}</dd></div>
              </dl>
              <p className="mt-4 text-xs leading-relaxed text-slate-500 sm:text-[13px]">Future-phase reservations stay valid while Phase 1 is active. Check-in unlocks once the room is verified ready.</p>
            </div>
            <a href="https://www.iitp.ac.in/hostels" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center text-xs font-semibold text-[#0D5BD7] underline underline-offset-4 hover:text-[#052C65] sm:text-sm">Official hostel information →</a>
          </article>
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="how-title" className="scroll-mt-24 py-10 sm:py-14" data-reveal>
        <h2 id="how-title" className="text-2xl font-semibold tracking-tight">How it works</h2>
        <ol className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[{title:'Automatic phase match',detail:'Your programme, specialization, and semester set your December phase.'},{title:'Coordinate with roommates',detail:'Invite eligible friends. Each student confirms their own bed.'},{title:'Choose a bed and arrival slot',detail:'Select an available bed and a one-hour arrival window.'},{title:'Show your digital pass',detail:'Present your QR pass when your room is ready.'}].map(({title,detail},index)=><motion.li key={title} initial={shouldReduceMotion?false:{opacity:0,y:12}} whileInView={{opacity:1,y:0}} viewport={{once:true,amount:0.2}} transition={{duration:shouldReduceMotion?0:0.35,delay:shouldReduceMotion?0:index*0.08}} className="flex min-h-48 flex-col rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] transition-transform hover:-translate-y-0.5"><span className="grid size-10 place-items-center rounded-full bg-indigo-50 text-sm font-semibold text-indigo-700">{String(index+1).padStart(2,'0')}</span><h3 className="mt-4 text-base font-semibold">{title}</h3><p className="mt-2 text-sm leading-6 text-slate-600">{detail}</p></motion.li>)}
        </ol>
      </section>

      <section id="travel" aria-labelledby="arrival-title" className="scroll-mt-24 py-10 sm:py-14">
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <div className="flex flex-col rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-7">
            <h2 id="arrival-title" className="text-2xl font-semibold tracking-tight">Before you travel</h2><p className="mt-2 text-sm leading-6 text-slate-600">A short checklist for reaching campus and getting settled.</p>
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Packing & documents</h3><span className={'rounded-full px-3 py-1.5 text-xs font-semibold '+(checkedTravelItems===4?'bg-emerald-50 text-emerald-700':'bg-slate-100 text-slate-600')}>{checkedTravelItems}/4 ready</span></div>
            <ul className="mt-3 grid gap-1">{travelItems.map(([title,detail],index)=><li key={title}><button type="button" role="checkbox" aria-checked={travelChecklist[index]} onClick={()=>setTravelChecklist(current=>current.map((checked,itemIndex)=>itemIndex===index?!checked:checked))} className="flex min-h-14 w-full items-start gap-3 border-b border-slate-100 py-3 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><CheckCircle2 size={19} aria-hidden="true" className={'mt-0.5 shrink-0 transition-colors '+(travelChecklist[index]?'text-emerald-600':'text-slate-300')}/><span><span className={'block text-sm font-medium transition-all '+(travelChecklist[index]?'text-slate-500 line-through':'text-slate-900')}>{title}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{detail}</span></span></button></li>)}</ul>
            <p className="mt-2 text-xs text-slate-500">Your checklist stays on this device.</p>
            <div className="mt-auto pt-5"><Button type="button" variant="outline" className="min-h-11 justify-center gap-2 rounded-full border-slate-200 bg-white px-5" onClick={()=>void copyCampusAddress()}><span>{addressCopied?<Check size={16} aria-hidden="true"/>:<Copy size={16} aria-hidden="true"/>}</span>{addressCopied?'Address copied':'Copy campus address'}</Button><p aria-live="polite" className="mt-2 min-h-5 text-xs text-slate-500">{addressCopyFailed?'Could not copy automatically. Please copy the address from the campus map.':addressCopied?'Indian Institute of Technology Patna, Bihta, Patna, Bihar 801106':''}</p></div>
          </div>
          <aside className="flex flex-col rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-5">
            <h3 className="text-xl font-semibold">Getting to Bihta campus</h3><p className="mt-1 text-xs text-slate-500">Approximate road journey; allow extra time for traffic.</p>
            <div role="group" aria-label="Choose travel mode" className="mt-4 grid grid-cols-2 rounded-full bg-slate-50 p-1"><button type="button" aria-pressed={transitMode==='train'} onClick={()=>setTransitMode('train')} className={'min-h-10 rounded-full px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 '+(transitMode==='train'?'bg-slate-900 text-white':'text-slate-600 hover:bg-white')}>By Train</button><button type="button" aria-pressed={transitMode==='flight'} onClick={()=>setTransitMode('flight')} className={'min-h-10 rounded-full px-3 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 '+(transitMode==='flight'?'bg-slate-900 text-white':'text-slate-600 hover:bg-white')}>By Flight</button></div>
            <AnimatePresence mode="wait" initial={false}><motion.dl key={transitMode} initial={{opacity:shouldReduceMotion?1:0,y:shouldReduceMotion?0:4}} animate={{opacity:1,y:0}} exit={{opacity:shouldReduceMotion?1:0,y:shouldReduceMotion?0:-4}} transition={{duration:shouldReduceMotion?0:0.18}} className="mt-4 min-h-28 space-y-3 text-sm">
              {transitMode==='train'?<><div><dt className="font-medium">Bihta Railway Station</dt><dd className="mt-0.5 text-slate-600">~15 min · Auto / e-rickshaw</dd></div><div><dt className="font-medium">Patna Junction (PNBE)</dt><dd className="mt-0.5 text-slate-600">~1.5 hr · Cab / bus via Danapur–Bihta road</dd></div></>:<div><dt className="font-medium">Jay Prakash Narayan Airport (PAT)</dt><dd className="mt-0.5 text-slate-600">~1.25 hr · Prepaid taxi / cab via Danapur–Bihta road</dd></div>}
            </motion.dl></AnimatePresence>
            <div className="mt-auto border-t border-slate-100 pt-4"><div className="flex flex-wrap gap-2 text-xs"><span className="rounded-full bg-indigo-50 px-3 py-1.5 text-indigo-800"><strong>Check-in:</strong> 2:00 PM IST</span><span className="rounded-full bg-slate-100 px-3 py-1.5 text-slate-700"><strong>Checkout:</strong> 10:00 AM IST</span></div><a href="https://www.iitp.ac.in/visit/find-us" target="_blank" rel="noreferrer" className="mt-4 inline-flex min-h-10 items-center rounded-full bg-slate-900 px-4 text-sm font-medium text-white">Open directions ↗</a></div>
          </aside>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title" className="scroll-mt-6 py-10 sm:py-14">
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-12">
          <div className="flex flex-col rounded-3xl border border-white bg-white/95 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] lg:col-span-7"><h2 id="faq-title" className="text-2xl font-semibold tracking-tight">Frequently asked questions</h2><div className="mt-4 divide-y divide-slate-100">{[
            ['What if my roommate has not signed in yet?','You can share a room invitation with an eligible friend. They must sign in and book their own available bed; an invitation does not reserve a bed for them.'],
            ['Can I change rooms after booking?','Room changes depend on the immersion’s published policy. Review it before confirming, or contact Hostel Affairs for help.'],
            ['What if I miss my arrival time?','Follow your immersion instructions and contact the hostel team if your plans change.'],
            ['Can I stay beyond my phase dates?','A booking only covers its published accommodation dates. Ask the immersion administrator before making plans beyond that period.'],
            ['What if my phase or dates look wrong?','Check your programme, specialization and semester, then contact Hostel Affairs using the details below.'],
            ['Do I need to print a QR pass?','You can show your digital allotment pass on your phone. Download the PDF if you need an offline copy, and keep the QR code private.'],
          ].map(([question,answer])=><div key={question} className="py-1"><button type="button" aria-expanded={openFaq===question} onClick={()=>setOpenFaq(openFaq===question?null:question)} className="flex min-h-11 w-full items-center justify-between gap-4 text-left text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><span>{question}</span><span className="grid size-7 shrink-0 place-items-center rounded-full bg-slate-50 text-slate-500" aria-hidden="true">{openFaq===question?'−':'+'}</span></button><AnimatePresence initial={false}>{openFaq===question&&<motion.div initial={shouldReduceMotion?false:{height:0,opacity:0}} animate={{height:'auto',opacity:1}} exit={shouldReduceMotion?undefined:{height:0,opacity:0}} transition={{duration:shouldReduceMotion?0:0.2}} className="overflow-hidden"><p className="max-w-3xl pb-3 pt-1 text-sm leading-6 text-slate-600">{answer}</p></motion.div>}</AnimatePresence></div>)}</div></div>
          <div id="help" className="flex flex-col rounded-3xl border border-white bg-white/75 p-6 shadow-[0_2px_12px_rgba(15,23,42,0.03)] backdrop-blur-md lg:col-span-5"><h2 className="text-2xl font-semibold tracking-tight">Need a hand?</h2><div className="mt-4 flex-1 space-y-5"><div><h3 className="font-semibold">Hostel Affairs</h3><p className="mt-1 text-sm leading-6 text-slate-600">For hostel and arrival questions, contact the office or check the official directory.</p><p className="mt-3 text-sm"><a className="font-medium text-slate-800 underline underline-offset-4" href="mailto:chairperson_hostel@iitp.ac.in">chairperson_hostel@iitp.ac.in</a></p><p className="mt-1 text-sm"><a className="font-medium text-slate-800 underline underline-offset-4" href="tel:+916115233148">06115-233-148</a></p><p className="mt-2 text-xs text-slate-500">Office hours: please confirm by email or phone.</p><a href="https://www.iitp.ac.in/images/pdf/Anti_Ragging_Committee_Contact_Details.pdf" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-slate-600 underline underline-offset-4">Published Hostel Affairs contact listing</a></div><div className="border-t border-slate-100 pt-4"><h3 className="font-semibold">CampusSync sign-in help</h3><p className="mt-1 text-sm leading-6 text-slate-600">This demonstration has no separate technical help desk. If your account was provided by a programme coordinator, contact them for access support.</p><a href="https://www.iitp.ac.in/contact" target="_blank" rel="noreferrer" className="mt-3 inline-block text-sm text-slate-600 underline underline-offset-4">Official contact directory</a></div></div></div>
        </div>
      </section>
      <footer className="border-t border-slate-200 py-7 text-sm text-slate-600"><div className="flex flex-wrap items-start justify-between gap-6"><div className="max-w-2xl"><CampusSyncBrand markSize={30} textClassName="text-sm"/><p className="mt-2 text-xs leading-5">CampusSync is an unofficial prototype for IIT Patna hybrid programme workflows and is not affiliated with or approved by IIT Patna. All demo records are synthetic.</p></div><nav aria-label="Footer" className="flex flex-wrap gap-x-5 gap-y-2 text-sm"><a href="https://www.iitp.ac.in/" target="_blank" rel="noreferrer" className="hover:text-blue-700">IIT Patna website</a><a href="#privacy" className="hover:text-blue-700">Privacy</a><a href="#help" className="hover:text-blue-700">Contact</a><Link to="/login" className="hover:text-blue-700">Admin &amp; Staff demo</Link></nav></div><p id="privacy" className="mt-5 max-w-3xl border-t border-slate-200 pt-4 text-xs leading-5 text-slate-500">Privacy: This prototype is not connected to IIT Patna sign-in. Do not enter real student, identity, medical or other sensitive information.</p><p className="mt-3 text-xs text-slate-500">Schedule and phase rules are loaded from the published public schedule endpoint. Photos are published institutional imagery; verify current arrangements with Hostel Affairs.</p></footer>
    </main>
  </div>
}


