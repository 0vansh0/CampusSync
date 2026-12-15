import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { Check, Copy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Button } from '@/components/ui/button'
import { TopMenuHeader } from '@/components/navigation/TopMenuHeader'
import { CampusSyncBrand } from '@/components/branding/CampusSyncLogo'

type PublicRule = { programmeCode: string; specializationMode: 'UNRESTRICTED'|'ANY'|'SELECTED'; specializationCodes: string[]; semesterOrdinals: number[] }
type PublicPhase = { id: string; name: string; number: number; status: string; accommodationStart: string; accommodationEnd: string; checkInOpen: string|null; checkoutDeadline: string|null; turnoverBufferMinutes: number; rules: PublicRule[] }
type PublicEvent = { id: string; name: string; description: string|null; location: string|null; status: string; timezone: string; startsAt: string; endsAt: string; phases: PublicPhase[] }
type PublicSchedule = { items: PublicEvent[] }
const fallbackProgrammes = [
  { code: 'BS-MS', label: 'BS-MS in AI & Cyber Security' },
  { code: 'BSC-HONS-CSDA', label: 'BSc (Hons) in Computer Science & Data Analytics' },
  { code: 'BBA', label: 'BBA' },
]
const fallbackSpecializations: Record<string, string[]> = {
  'BS-MS': ['Artificial Intelligence', 'Cyber Security', 'NA'],
  'BSC-HONS-CSDA': ['Computer Science', 'Data Analytics', 'NA'],
  BBA: ['Business Analytics', 'NA'],
}
const fallbackPhase = (number: number, name: string, start: string, end: string, semesters: number[]): PublicPhase => ({
  id: `december-2026-phase-${number}`, name, number, status: 'PUBLISHED', accommodationStart: start, accommodationEnd: end,
  checkInOpen: start, checkoutDeadline: end, turnoverBufferMinutes: 0,
  rules: fallbackProgrammes.flatMap(programme => {
    const specializations = fallbackSpecializations[programme.code] ?? []
    return specializations.map(specialization => ({ programmeCode: programme.code, specializationMode: 'SELECTED' as const,
      specializationCodes: [specialization], semesterOrdinals: semesters }))
  }),
})
const fallbackSchedule: PublicEvent = {
  id: 'configured-december-2026-fallback', name: 'December 2026 campus immersion schedule',
  description: 'Configured fallback schedule shown when the public schedule service is unavailable or empty.',
  location: 'IIT Patna · Bihta campus', status: 'PUBLISHED', timezone: 'Asia/Kolkata',
  startsAt: '2026-12-10T08:30:00.000Z', endsAt: '2026-12-29T04:30:00.000Z',
  phases: [
    fallbackPhase(1, 'Phase 1', '2026-12-10T08:30:00.000Z', '2026-12-19T04:30:00.000Z', [1, 2, 3]),
    fallbackPhase(2, 'Phase 2', '2026-12-20T08:30:00.000Z', '2026-12-29T04:30:00.000Z', [4, 5, 6, 7]),
  ],
}
const partsInZone = (value: string, timeZone: string, withTime = true) => Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
  timeZone, day: '2-digit', month: 'short', year: 'numeric', ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
}).formatToParts(new Date(value)).map(part => [part.type, part.value]))
const dateInZone = (value: string, zone: string) => { const p = partsInZone(value, zone, false); return `${p.day} ${p.month} ${p.year}` }
const dateTimeInZone = (value: string, zone: string) => { const p = partsInZone(value, zone); return `${p.day} ${p.month} ${p.year}, ${p.hour}:${p.minute} ${p.dayPeriod?.toUpperCase() ?? ''} ${zone === 'Asia/Kolkata' ? 'IST' : zone}`.replace(/\s+/g, ' ').trim() }
const shortDateTimeInZone = (value: string, zone: string) => { const p = partsInZone(value, zone); return `${p.day} ${p.month} · ${p.hour}:${p.minute} ${p.dayPeriod?.toUpperCase() ?? ''}${zone === 'Asia/Kolkata' ? ' IST' : ` ${zone}`}`.replace(/\s+/g, ' ').trim() }
const datePartsInZone = (value: Date, zone: string) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(value).map(part => [part.type, part.value]))
const calendarDayOffset = (from: string, to: Date, zone: string) => {
  const start = datePartsInZone(new Date(from), zone)
  const end = datePartsInZone(to, zone)
  return Math.floor((Date.UTC(Number(end.year), Number(end.month) - 1, Number(end.day)) - Date.UTC(Number(start.year), Number(start.month) - 1, Number(start.day))) / 86_400_000)
}
const localCalendarStamp = (value: string, zone: string) => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(value)).map(part => [part.type, part.value]))
  return `${p.year}${p.month}${p.day}T${p.hour}${p.minute}${p.second}`
}
const heroSlides = [
  { src: '/images/landing/hostel-mess.webp', width: 1400, height: 1051, alt: 'Campus courtyard building reflected in water' },
  { src: '/images/landing/campus-sunset.webp', width: 1280, height: 960, alt: 'Bihta campus buildings at sunset' },
  { src: '/images/landing/hostel-exterior.webp', width: 1201, height: 1600, alt: 'Hostel exterior on the IIT Patna campus' },
]
function matchPhase(phases: PublicPhase[], programme: string, specialization: string, semester: string) {
  if (!programme || !semester) return null
  return phases.find(phase => !['DRAFT', 'CANCELLED', 'ARCHIVED'].includes(phase.status) && phase.rules.some(rule =>
    rule.programmeCode === programme && rule.semesterOrdinals.includes(Number(semester))
    && (rule.specializationMode === 'UNRESTRICTED' || rule.specializationMode === 'ANY'
      || (rule.specializationMode === 'SELECTED' && !!specialization && rule.specializationCodes.includes(specialization))))) ?? null
}
function ruleSummary(rule: PublicRule) {
  const specialization = rule.specializationMode === 'SELECTED' ? rule.specializationCodes.map(code => code === 'NA' ? 'Not applicable' : code).join(' / ') : rule.specializationMode === 'ANY' ? 'Any specialization' : ''
  const programme = fallbackProgrammes.find(item => item.code === rule.programmeCode)?.label ?? rule.programmeCode
  return [programme, specialization, `Sem ${rule.semesterOrdinals.join(', ')}`].filter(Boolean).join(' · ')
}

export function Landing() {
  const { t } = useTranslation()
  const motionRoot = useRef<HTMLElement>(null)
  const heroRef = useRef<HTMLElement>(null)
  const [scrollStep, setScrollStep] = useState(-1)
  const shouldReduceMotion = useReducedMotion()
  const [activeSlide, setActiveSlide] = useState(0)
  const [spaceIndex, setSpaceIndex] = useState(0)
  const [selectedHowStep, setSelectedHowStep] = useState(0)
  const [hoveredHowStep, setHoveredHowStep] = useState<number | null>(null)
  const [programme, setProgramme] = useState('BSC-HONS-CSDA')
  const [semester, setSemester] = useState('3')
  const [specialization, setSpecialization] = useState('Computer Science')
  const [checkFriend, setCheckFriend] = useState(false)
  const [cohortEditorOpen, setCohortEditorOpen] = useState(false)
  const [eligibilityOpen, setEligibilityOpen] = useState(false)
  const [friendProgramme, setFriendProgramme] = useState('')
  const [friendSemester, setFriendSemester] = useState('')
  const [friendSpecialization, setFriendSpecialization] = useState('')
  const [transitMode, setTransitMode] = useState<'train' | 'flight'>('train')
  const [addressCopied, setAddressCopied] = useState(false)
  const [addressCopyFailed, setAddressCopyFailed] = useState(false)
  const [openFaq, setOpenFaq] = useState<string | null>(null)
  const [hoveredFaq, setHoveredFaq] = useState<string | null>(null)
  const [clockNow, setClockNow] = useState(() => Date.now())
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
  const publishedEvents = scheduleQuery.data?.items ?? []
  const hasUsablePublishedSchedule = publishedEvents.some(item => item.phases.some(phase => phase.rules.length > 0))
  const usingFallbackSchedule = !hasUsablePublishedSchedule
  const scheduleEvents = hasUsablePublishedSchedule ? publishedEvents : [fallbackSchedule]
  const now = clockNow
  const event = scheduleEvents.find(item => item.phases.some(phase => new Date(phase.accommodationEnd).getTime() > now)) ?? scheduleEvents[0]
  const phases = event?.phases ?? []
  const programmeOptions = [...new Set(phases.flatMap(phase => phase.rules.map(rule => rule.programmeCode)))].sort()
  const specializationsFor = (selectedProgramme: string) => [...new Set(phases.flatMap(phase => phase.rules.flatMap(rule => rule.programmeCode === selectedProgramme && rule.specializationMode === 'SELECTED' ? rule.specializationCodes : [])))].sort()
  const defaultProgramme = programmeOptions.find(item => item === 'BSC-HONS-CSDA' || item === 'DEMO-BSC') ?? programmeOptions[0] ?? ''
  const selectedProgramme = programmeOptions.includes(programme) ? programme : defaultProgramme
  const specializationOptions = specializationsFor(selectedProgramme)
  const friendSpecializationOptions = specializationsFor(friendProgramme)
  const semesterOptions = [...new Set(phases.flatMap(phase => phase.rules.flatMap(rule => rule.semesterOrdinals)))].sort((a,b) => a-b)
  const hasSpecialization = selectedProgramme !== '' && phases.some(item => item.rules.some(rule => rule.programmeCode === selectedProgramme && rule.specializationMode === 'SELECTED'))
  const selectedSpecialization = specializationOptions.includes(specialization) ? specialization : specializationOptions[0] ?? ''
  const phase = matchPhase(phases, selectedProgramme, selectedSpecialization, semester)
  const assignment = phase ? { phase: phase.number, arrival: dateTimeInZone(phase.checkInOpen ?? phase.accommodationStart, event?.timezone ?? 'Asia/Kolkata'), departure: dateTimeInZone(phase.accommodationEnd, event?.timezone ?? 'Asia/Kolkata'), record: phase } : null
  const friendHasSpecialization = friendProgramme !== '' && phases.some(item => item.rules.some(rule => rule.programmeCode === friendProgramme && rule.specializationMode === 'SELECTED'))
  const selectedFriendSpecialization = friendSpecializationOptions.includes(friendSpecialization) ? friendSpecialization : friendSpecializationOptions[0] ?? ''
  const friendHasSelection = friendProgramme !== '' && friendSemester !== '' && (!friendHasSpecialization || selectedFriendSpecialization !== '')
  const friendPhase = matchPhase(phases, friendProgramme, selectedFriendSpecialization, friendSemester)
  const phaseOne = phases.find(item => item.number === 1 && item.status !== 'CANCELLED')
  const phaseTwo = phases.find(item => item.number === 2 && item.status !== 'CANCELLED')
  const activePhases = phases.filter(item => !['DRAFT', 'CANCELLED', 'ARCHIVED'].includes(item.status))
  const phaseDates = (item: PublicPhase) => `${dateInZone(item.accommodationStart, event?.timezone ?? 'Asia/Kolkata')} – ${dateInZone(item.accommodationEnd, event?.timezone ?? 'Asia/Kolkata')}`
  const turnoverMinutes = phaseOne && phaseTwo ? Math.max(0, Math.round((new Date(phaseTwo.accommodationStart).getTime() - new Date(phaseOne.accommodationEnd).getTime()) / 60_000)) : 0
  const timeZone = event?.timezone ?? 'Asia/Kolkata'
  const currentPhaseStart = assignment?.record.checkInOpen ?? assignment?.record.accommodationStart
  const currentPhaseEnd = assignment?.record.accommodationEnd
  const phaseStartTime = currentPhaseStart ? new Date(currentPhaseStart).getTime() : 0
  const phaseEndTime = currentPhaseEnd ? new Date(currentPhaseEnd).getTime() : 0
  const phaseIsUpcoming = !!assignment && now < phaseStartTime
  const phaseIsCurrent = !!assignment && now >= phaseStartTime && now < phaseEndTime
  const phaseStatusLabel = !assignment ? 'COHORT NOT MATCHED' : phaseIsCurrent ? `PHASE ${assignment.phase} · IN PROGRESS` : phaseIsUpcoming ? `PHASE ${assignment.phase} · UPCOMING` : `PHASE ${assignment.phase} · COMPLETED`
  const phaseDayCount = assignment ? Math.max(1, Math.ceil((phaseEndTime - phaseStartTime) / 86_400_000)) : 0
  const phaseDay = assignment ? Math.min(phaseDayCount, Math.max(1, calendarDayOffset(currentPhaseStart!, new Date(now), timeZone) + 1)) : 0
  const selectedPhaseTarget = assignment ? phaseIsUpcoming ? phaseStartTime : phaseEndTime : 0
  const countdownTotalHours = assignment ? Math.max(0, Math.floor((selectedPhaseTarget - now) / 3_600_000)) : 0
  const countdownDays = Math.floor(countdownTotalHours / 24)
  const countdownHours = countdownTotalHours % 24
  const shortPhaseArrival = assignment ? shortDateTimeInZone(assignment.record.checkInOpen ?? assignment.record.accommodationStart, timeZone) : 'Unavailable'
  const shortPhaseDeparture = assignment ? shortDateTimeInZone(assignment.record.accommodationEnd, timeZone) : 'Unavailable'
  const nextPhase = assignment ? phases.find(item => item.number > assignment.phase && !['DRAFT', 'CANCELLED', 'ARCHIVED'].includes(item.status)) : undefined
  const nextPhaseArrival = nextPhase ? shortDateTimeInZone(nextPhase.checkInOpen ?? nextPhase.accommodationStart, timeZone) : '—'
  const selectedProgrammeLabel = fallbackProgrammes.find(item => item.code === selectedProgramme)?.label ?? (selectedProgramme === 'DEMO-BSC' ? 'BSc (Hons) in Computer Science & Data Analytics' : selectedProgramme)
  const compactProgrammeLabel = selectedProgramme === 'BSC-HONS-CSDA' || selectedProgramme === 'DEMO-BSC' ? 'BSc (Hons) CS & Data Analytics' : selectedProgrammeLabel
  const selectedSpecializationLabel = selectedSpecialization === 'NA' ? 'Not applicable' : selectedSpecialization
  const summaryText = assignment ? phaseIsCurrent && assignment.phase === 1
    ? `Arrived ${shortPhaseArrival}. Check-out is ${shortPhaseDeparture}, then a ${Math.floor(turnoverMinutes / 60)}-hour turnover before Phase 2.`
    : phaseIsCurrent ? `Arrived ${shortPhaseArrival}. Check-out is ${shortPhaseDeparture}.`
      : phaseIsUpcoming ? `Check-in is ${shortPhaseArrival}. Check-out is ${shortPhaseDeparture}.` : `This phase ran from ${shortPhaseArrival} to ${shortPhaseDeparture}.`
    : 'Choose a matching programme and semester to see your accommodation dates.'
  const timelineStart = phaseOne ? new Date(phaseOne.checkInOpen ?? phaseOne.accommodationStart).getTime() : 0
  const timelineEnd = phaseTwo ? new Date(phaseTwo.accommodationEnd).getTime() : timelineStart
  const phaseOneStart = phaseOne ? new Date(phaseOne.checkInOpen ?? phaseOne.accommodationStart).getTime() : 0
  const phaseOneEnd = phaseOne ? new Date(phaseOne.accommodationEnd).getTime() : phaseOneStart
  const phaseOneProgress = phaseOneEnd > phaseOneStart ? Math.min(100, Math.max(0, ((now - phaseOneStart) / (phaseOneEnd - phaseOneStart)) * 100)) : 0
  const timelinePosition = timelineEnd > timelineStart ? Math.min(100, Math.max(0, ((now - timelineStart) / (timelineEnd - timelineStart)) * 100)) : 0
  const todayInZone = new Intl.DateTimeFormat('en-GB', { timeZone, day: '2-digit', month: 'short' }).format(new Date(now))
  const travelItems = [
    [t('landingTravel.checklist.id.title'), t('landingTravel.checklist.id.description')],
    [t('landingTravel.checklist.bedding.title'), t('landingTravel.checklist.bedding.description')],
    [t('landingTravel.checklist.arrival.title'), t('landingTravel.checklist.arrival.description')],
    [t('landingTravel.checklist.booking.title'), t('landingTravel.checklist.booking.description')],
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
  const calendarStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')
  const startDate = assignment ? localCalendarStamp(assignment.record.accommodationStart, event?.timezone ?? 'Asia/Kolkata') : ''
  const endDate = assignment ? localCalendarStamp(assignment.record.accommodationEnd, event?.timezone ?? 'Asia/Kolkata') : ''
  const calendarEvent = assignment && event ? `BEGIN:VCALENDAR\r\nVERSION:2.0\r\nPRODID:-//CampusSync//Immersion Schedule//EN\r\nBEGIN:VEVENT\r\nUID:campussync-${assignment.record.id}@campussync.example\r\nDTSTAMP:${calendarStamp}\r\nDTSTART;TZID=${event.timezone}:${startDate}\r\nDTEND;TZID=${event.timezone}:${endDate}\r\nSUMMARY:${event.name} — ${assignment.record.name}\r\nDESCRIPTION:CampusSync demonstration schedule. Confirm dates with your programme office.\r\nEND:VEVENT\r\nEND:VCALENDAR` : ''
  const calendarFile = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(calendarEvent)
  const googleCalendar = assignment && event ? `https://calendar.google.com/calendar/render?action=TEMPLATE&text=${encodeURIComponent(`${event.name} — ${assignment.record.name}`)}&dates=${startDate}%2F${endDate}&ctz=${encodeURIComponent(event.timezone)}&details=${encodeURIComponent('CampusSync demonstration schedule. Confirm dates with your programme office.')}` : '#schedule'
  const galleryItems = [
    { label: 'Hostel exterior', src: '/images/landing/hostel-card.webp', alt: 'Hostel exterior at IIT Patna', width: 1201, height: 1600 },
    { label: 'Gym', src: '/images/landing/gym.webp', alt: 'Indoor gym at IIT Patna', width: 600, height: 800 },
    { label: 'Hostel mess', src: '/images/landing/mess.webp', alt: 'Hostel mess at IIT Patna', width: 800, height: 601 },
  ]
  const entranceVariants = {
    hidden: shouldReduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 },
    visible: { opacity: 1, y: 0, transition: shouldReduceMotion ? { duration: 0 } : { duration: 0.4, ease: [0.2, 0.7, 0.2, 1] as const } },
  }
  useEffect(() => {
    const timer = window.setInterval(() => setClockNow(Date.now()), 60_000)
    return () => window.clearInterval(timer)
  }, [])
  useEffect(() => {
    heroSlides.slice(1).forEach(slide => {
      const image = new Image()
      image.src = slide.src
    })
    if (shouldReduceMotion) return
    let timer = 0
    const start = () => { if (!document.hidden && !timer) timer = window.setInterval(() => setActiveSlide(index => (index + 1) % heroSlides.length), 6000) }
    const stop = () => { window.clearInterval(timer); timer = 0 }
    const onVisibility = () => document.hidden ? stop() : start()
    start()
    document.addEventListener('visibilitychange', onVisibility)
    return () => { stop(); document.removeEventListener('visibilitychange', onVisibility) }
  }, [shouldReduceMotion])
  useEffect(() => {
    try { window.localStorage.setItem('campussync_travel_checklist_v1', JSON.stringify(travelChecklist)) } catch { /* Checklist remains usable when storage is unavailable. */ }
  }, [travelChecklist])
  useEffect(() => {
    const root = motionRoot.current
    if (!root) return
    root.dataset.motionReady = 'true'
    const elements = root.querySelectorAll<HTMLElement>('[data-reveal], [data-reveal-item]')
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !('IntersectionObserver' in window)) {
      elements.forEach(element => element.classList.add('is-visible'))
      return () => { delete root.dataset.motionReady }
    }
    elements.forEach((element, index) => element.style.setProperty('--d', `${Math.min(index % 6, 5) * 75}ms`))
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return
        entry.target.classList.add('is-visible')
        observer.unobserve(entry.target)
      })
    }, { threshold: 0.12, rootMargin: '0px 0px -32px 0px' })
    elements.forEach(element => observer.observe(element))
    return () => { observer.disconnect(); delete root.dataset.motionReady }
  }, [])
  useEffect(() => {
    const root = motionRoot.current
    const hero = heroRef.current
    if (!root || !hero || shouldReduceMotion) return
    let frame = 0
    let lastStep = -2
    const update = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const heroProgress = Math.max(0, Math.min(1, window.scrollY / Math.max(hero.offsetHeight, 1)))
        hero.style.setProperty('--hero-scale', String(0.94 + heroProgress * 0.06))
        hero.style.setProperty('--hero-parallax', `${heroProgress * 22}px`)
        hero.style.setProperty('--hero-copy-parallax', `${heroProgress * -8}px`)
        const gallery = root.querySelector<HTMLElement>('#space-gallery-panel')
        if (gallery) {
          const rect = gallery.getBoundingClientRect()
          const progress = Math.max(0, Math.min(1, (window.innerHeight - rect.top) / (window.innerHeight + rect.height)))
          gallery.style.setProperty('--gallery-pan', `${(progress - 0.5) * 14}px`)
        }
        const flow = root.querySelector<HTMLElement>('.landing-step-flow')
        if (flow) {
          const rect = flow.getBoundingClientRect()
          const progress = Math.max(0, Math.min(1, (window.innerHeight * 0.78 - rect.top) / Math.max(rect.height * 0.8, 1)))
          flow.style.setProperty('--step-progress', String(progress))
          flow.querySelectorAll<HTMLElement>('.landing-step-connector').forEach((connector, index) => connector.style.setProperty('--connector-progress', String(Math.max(0, Math.min(1, progress * 4 - index)))))
          const nextStep = Math.min(3, Math.floor(progress * 4))
          if (nextStep !== lastStep) { lastStep = nextStep; setScrollStep(nextStep) }
        }
      })
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('scroll', update); window.removeEventListener('resize', update) }
  }, [shouldReduceMotion])
  return <div className="landing-canvas min-h-screen bg-[#F7F8FC]">
    <TopMenuHeader portal="public" />
    <main ref={motionRoot} className="mx-auto max-w-7xl px-4 pb-10 sm:px-6">
      <section ref={heroRef} id="top" aria-label="Campus immersion overview" className="landing-hero relative left-1/2 right-1/2 flex min-h-[100svh] w-screen -translate-x-1/2 flex-col justify-between overflow-hidden bg-[#F7F8FC] scroll-mt-28" style={{ clipPath: 'url(#heroBottomCurve)' }}>
        <svg aria-hidden="true" className="pointer-events-none absolute size-0" focusable="false"><defs><clipPath id="heroBottomCurve" clipPathUnits="objectBoundingBox"><path d="M 0,0 L 1,0 L 1,0.92 Q 0.5,1.02 0,0.94 Z" /></clipPath></defs></svg>
        <div aria-hidden="true" className="landing-hero-media absolute -inset-[4%] overflow-hidden bg-slate-950">
          <AnimatePresence initial={false} mode="wait">
            {heroSlides.map((slide, index) => activeSlide === index && <motion.img key={slide.src} src={slide.src} alt={slide.alt} width={slide.width} height={slide.height} fetchPriority={index === 0 ? 'high' : 'auto'} loading="eager" initial={{ opacity: shouldReduceMotion ? 1 : 0, scale: shouldReduceMotion ? 1 : 1.06 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: shouldReduceMotion ? 1 : 0 }} transition={{ opacity: { duration: shouldReduceMotion ? 0 : 1.1, ease: [0.2, 0.7, 0.2, 1] }, scale: { duration: shouldReduceMotion ? 0 : 6, ease: [0.2, 0.7, 0.2, 1] } }} className="absolute inset-0 size-full object-cover" />)}
          </AnimatePresence>
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-slate-950/75 via-slate-950/40 to-transparent" />
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-slate-950/55 via-transparent to-slate-950/25" />
        </div>
        <div className="relative z-10 mx-auto my-auto flex min-h-[100svh] w-full max-w-6xl items-center px-4 pb-28 pt-24 sm:px-6 sm:pt-28">
            <motion.div className="landing-hero-copy max-w-3xl" variants={{ visible: { transition: { staggerChildren: shouldReduceMotion ? 0 : 0.09, delayChildren: shouldReduceMotion ? 0 : 0.12 } } }} initial="hidden" animate="visible">
              <motion.p variants={entranceVariants} className="flex items-center gap-2.5 text-xs font-bold uppercase tracking-wider text-indigo-200 drop-shadow-xs"><span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-emerald-400 ring-4 ring-emerald-400/25" />{t('landingHero.eyebrow')}</motion.p>
              <motion.h1 variants={entranceVariants} className="mt-3.5 font-serif text-4xl font-bold leading-[1.06] tracking-tight text-white drop-shadow-[0_2px_18px_rgba(11,19,36,0.45)] sm:text-5xl lg:text-[60px]">{[t('landingHero.headingLineOne'), t('landingHero.headingLineTwo')].map((line, lineIndex) => <span key={lineIndex} className={`block ${lineIndex ? 'text-[#A5B4FC]' : 'text-white'}`}><span className="landing-hero-word-mask">{line.split(/\s+/).map((word, index) => <motion.span key={`${lineIndex}-${index}`} variants={{ hidden: shouldReduceMotion ? { y: 0 } : { y: '110%' }, visible: { y: 0, transition: { duration: shouldReduceMotion ? 0 : 0.75, ease: [0.2, 0.7, 0.2, 1] } } }} className="landing-hero-word inline-block">{word}{index < line.split(/\s+/).length - 1 ? '\u00a0' : ''}</motion.span>)}</span></span>)}</motion.h1>
              <motion.div variants={entranceVariants} className="mt-7"><Button asChild className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3.5 text-sm font-semibold text-[#0B1324] shadow-[0_10px_28px_rgba(11,19,36,0.28)] transition-all hover:bg-slate-100"><Link to="/login">Student sign in <span aria-hidden="true">→</span></Link></Button></motion.div>
            </motion.div>
        </div>
        <div className="pointer-events-none absolute inset-x-0 bottom-20 z-20 mx-auto flex max-w-6xl items-center justify-center px-4 sm:px-6">
          <a href="#schedule" onClick={event=>{event.preventDefault();document.getElementById('schedule')?.scrollIntoView({behavior:shouldReduceMotion?'auto':'smooth',block:'start'})}} className="pointer-events-auto inline-flex items-center rounded-full border border-white/25 bg-white/15 px-4 py-1.5 text-xs font-medium text-white/90 backdrop-blur-md transition-all hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">Scroll to schedule ↓</a>
        </div>
      </section>
      <section id="schedule" aria-labelledby="timeline-title" className="landing-motion-section relative mx-auto max-w-6xl scroll-mt-20 px-4 py-14 sm:px-6 sm:py-20" data-reveal>
        <div aria-hidden="true" className="pointer-events-none absolute -top-10 right-0 h-96 w-96 rounded-full bg-indigo-200/35 blur-3xl" />
        <div className="relative grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          <div className="lg:col-span-7">
            <div data-reveal-item className="flex items-center gap-2.5">
              <span aria-hidden="true" className={`h-2.5 w-2.5 rounded-full ring-4 ${phaseIsCurrent ? 'bg-emerald-500 ring-emerald-500/20' : phaseIsUpcoming ? 'bg-amber-400 ring-amber-400/20' : 'bg-slate-400 ring-slate-400/20'}`} />
              <span className="text-xs font-bold uppercase tracking-wider text-[#5E5CE6]">{phaseStatusLabel}</span>
            </div>
            <h2 data-reveal-item id="timeline-title" className="mt-3.5 font-serif text-4xl font-bold leading-[1.08] tracking-tight text-[#0B1324] sm:text-5xl lg:text-[54px]">
              <span className="block">You’re in <span className="font-sans font-bold tracking-tight text-[#6366F1]">{assignment ? `Phase ${assignment.phase}.` : 'your phase.'}</span></span>
              <span className="mt-1 block">{assignment ? phaseIsUpcoming ? `Starts in ${countdownDays} days.` : phaseIsCurrent ? `Day ${phaseDay} of ${phaseDayCount}.` : 'Completed.' : 'Choose your cohort.'}</span>
            </h2>
            <p className="mt-4 max-w-xl text-sm leading-relaxed text-slate-600 sm:text-base">{summaryText}</p>
            {usingFallbackSchedule && <div role="status" className="mt-3 space-y-2"><span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">{t('landingHostels.fallbackBadge')}</span><p className="text-xs text-amber-800">Configured December 2026 fallback schedule is shown because published schedule data is unavailable. Confirm travel details with your programme office.</p></div>}

            <div className="mt-6 flex flex-wrap items-center gap-2.5">
              <span className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs shadow-2xs"><span className="font-semibold uppercase text-slate-400">Programme</span><span className="font-semibold text-slate-900">{compactProgrammeLabel || 'Choose programme'}</span></span>
              <span className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs shadow-2xs"><span className="font-semibold uppercase text-slate-400">Spec</span><span className="font-semibold text-slate-900">{selectedSpecializationLabel || 'Choose specialization'}</span></span>
              <span className="flex items-center gap-2 rounded-xl border border-slate-200/80 bg-white px-3.5 py-2 text-xs shadow-2xs"><span className="font-semibold uppercase text-slate-400">Sem</span><span className="font-semibold text-slate-900">{semester || '—'}</span></span>
              <button type="button" aria-expanded={cohortEditorOpen} aria-controls="cohort-editor" onClick={() => setCohortEditorOpen(open => !open)} className="cursor-pointer rounded-xl border border-dashed border-indigo-300 bg-white/80 px-3.5 py-2 text-xs font-semibold text-[#5E5CE6] transition-colors hover:bg-indigo-50/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500">{cohortEditorOpen ? 'Done ↑' : 'Change ›'}</button>
            </div>

            <AnimatePresence initial={false}>{cohortEditorOpen && <motion.div id="cohort-editor" initial={shouldReduceMotion ? false : { opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={shouldReduceMotion ? undefined : { opacity: 0, y: -6 }} transition={{ duration: shouldReduceMotion ? 0 : 0.18 }} className="mt-3 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <label htmlFor="phase-programme" className="text-xs font-semibold text-slate-700">Programme<select id="phase-programme" value={selectedProgramme} onChange={change => { setProgramme(change.target.value); setSpecialization('') }} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><option value="">Select programme</option>{programmeOptions.map(item => <option key={item} value={item}>{fallbackProgrammes.find(programmeItem => programmeItem.code === item)?.label ?? item}</option>)}</select></label>
                <label htmlFor="phase-specialization" className="text-xs font-semibold text-slate-700">Specialization<select id="phase-specialization" value={hasSpecialization ? selectedSpecialization : 'NA'} disabled={!hasSpecialization} onChange={change => setSpecialization(change.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm disabled:text-slate-500 focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><option value="">Select specialization</option>{!specializationOptions.includes('NA') && <option value="NA">Not applicable</option>}{specializationOptions.map(item => <option key={item} value={item}>{item === 'NA' ? 'Not applicable' : item}</option>)}</select></label>
                <label htmlFor="phase-semester" className="text-xs font-semibold text-slate-700">Semester<select id="phase-semester" value={semester} onChange={change => setSemester(change.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm focus:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600"><option value="">Select semester</option>{semesterOptions.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <label className="inline-flex min-h-10 cursor-pointer items-center gap-2 text-xs font-medium text-slate-600"><input type="checkbox" checked={checkFriend} onChange={change => setCheckFriend(change.target.checked)} className="size-4 accent-indigo-600" />Check a friend’s cohort</label>
                <a href="#help" className="text-xs font-medium text-slate-700 underline underline-offset-4">Contact the hostel office.</a>
              </div>
              {checkFriend && <div className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">Friend’s programme<select value={friendProgramme} onChange={change => { setFriendProgramme(change.target.value); setFriendSpecialization('') }} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm"><option value="">Select programme</option>{programmeOptions.map(item => <option key={item} value={item}>{fallbackProgrammes.find(programmeItem => programmeItem.code === item)?.label ?? item}</option>)}</select></label>
                {friendHasSpecialization && <label className="text-xs font-semibold text-slate-700">Specialization<select value={selectedFriendSpecialization} onChange={change => setFriendSpecialization(change.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm"><option value="">Select specialization</option>{friendSpecializationOptions.map(item => <option key={item} value={item}>{item === 'NA' ? 'Not applicable' : item}</option>)}</select></label>}
                <label className="text-xs font-semibold text-slate-700">Semester<select value={friendSemester} onChange={change => setFriendSemester(change.target.value)} className="mt-1 block h-11 w-full rounded-xl border border-slate-200 bg-slate-50/60 px-3 text-sm"><option value="">Select semester</option>{semesterOptions.map(item => <option key={item} value={item}>{item}</option>)}</select></label>
                <p aria-live="polite" className="text-sm sm:col-span-3">{!friendHasSelection ? 'Choose your friend’s programme, specialization, and semester to compare phases.' : !assignment || !friendPhase ? 'A phase is not listed for one of these cohorts.' : assignment.record.id === friendPhase.id ? `Compatible: you are both in ${friendPhase.name} (${phaseDates(friendPhase)}).` : `Different phases: your friend is in ${friendPhase.name} (${phaseDates(friendPhase)}).`}</p>
              </div>}
              <details open={eligibilityOpen} onToggle={change => setEligibilityOpen(change.currentTarget.open)} className="mt-4 border-t border-slate-100 pt-3">
                <summary className="cursor-pointer list-none text-xs font-semibold text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">Phase eligibility by cohort <span aria-hidden="true" className="text-indigo-600">{eligibilityOpen ? '−' : '+'}</span></summary>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">{activePhases.map(item => <article key={item.id} className={`rounded-xl border p-3 ${assignment?.record.id === item.id ? 'border-indigo-200 bg-indigo-50/50' : 'border-slate-100 bg-slate-50/50'}`}><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold text-slate-900">{item.name}</h3><span className="text-xs text-slate-600">{phaseDates(item)}</span></div><div className="mt-2 space-y-1 text-xs leading-5 text-slate-600">{item.rules.map((rule, index) => <p key={`${item.id}-${rule.programmeCode}-${index}`}>{ruleSummary(rule)}</p>)}</div></article>)}</div>
              </details>
            </motion.div>}</AnimatePresence>
          </div>

          <aside data-reveal-item className="relative w-full max-w-[360px] rounded-[28px] border border-slate-100 bg-white p-6 shadow-[0_20px_50px_rgba(79,70,229,0.08)] lg:col-span-5 lg:justify-self-end sm:p-7">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{!assignment ? 'PHASE' : phaseIsUpcoming ? 'STARTS IN' : phaseIsCurrent ? 'LEAVES IN' : 'PHASE ENDED'}</p>
            <div className="mt-2 flex items-baseline gap-2" aria-live="polite">
              <span className="font-serif text-4xl font-bold leading-none text-[#0B1324] sm:text-[42px]">{countdownDays}</span><span className="text-sm font-medium text-slate-500">days</span>
              <span className="ml-1 font-serif text-4xl font-bold leading-none text-[#0B1324] sm:text-[42px]">{countdownHours}</span><span className="text-sm font-medium text-slate-500">h</span>
            </div>
            <dl className="mt-5 space-y-3 border-t border-slate-100 pt-4 text-xs sm:text-sm">
              <div className="flex items-center justify-between gap-4"><dt className="text-slate-500">Arrive</dt><dd className="text-right font-bold text-slate-900">{shortPhaseArrival}</dd></div>
              <div className="flex items-center justify-between gap-4"><dt className="text-slate-500">Leave</dt><dd className="text-right font-bold text-slate-900">{shortPhaseDeparture}</dd></div>
              <div className="flex items-center justify-between gap-4"><dt className="text-slate-500">Next phase</dt><dd className="text-right font-bold text-slate-900">{nextPhaseArrival}</dd></div>
            </dl>
            <div className="mt-6 flex items-center gap-2.5">
              {assignment && <><a href={googleCalendar} target="_blank" rel="noreferrer" className="flex-1 rounded-xl bg-[#0B1324] px-4 py-3 text-center text-xs font-semibold text-white transition-colors hover:bg-slate-800">Add to Google Calendar</a><a href={calendarFile} download={`campussync-phase-${assignment.record.number}.ics`} aria-label="Download calendar event" className="rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs font-semibold text-slate-800 transition-colors hover:bg-slate-50">.ics</a></>}
            </div>
          </aside>
        </div>

        <div className="relative mt-12">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-400">Your December at a glance</p>
          <div className="landing-timeline relative mt-9 h-2.5 w-full rounded-full" aria-label={`December schedule timeline; today is ${todayInZone}`}>
            <div className="absolute inset-y-0 left-0 flex w-full overflow-hidden rounded-full">
              <div className="relative h-full w-[47%] bg-indigo-200/80"><div className="landing-timeline-fill h-full rounded-l-full bg-[#5E5CE6]" style={{ width: `${phaseOneProgress}%` }} /></div>
              <div className="h-full w-[6%]" style={{ backgroundImage: 'repeating-linear-gradient(-45deg, #FBBF24 0px, #FBBF24 4px, #FEF3C7 4px, #FEF3C7 8px)' }} />
              <div className="relative h-full w-[47%] bg-indigo-100/90" />
            </div>
            <div className="landing-timeline-marker absolute -top-1.5 z-10 h-4 w-4 -translate-x-1/2" style={{ '--timeline-position': `${timelinePosition}%` } as CSSProperties}>
              <span className="absolute left-1/2 top-0 h-4 w-4 -translate-x-1/2 rounded-full border-[3.5px] border-[#5E5CE6] bg-white ring-4 ring-[#5E5CE6]/20" />
              <span className="absolute bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-lg bg-[#0B1324] px-3 py-1 text-xs font-semibold text-white shadow-md">You are here · {todayInZone}<span aria-hidden="true" className="absolute -bottom-1 left-1/2 size-2 -translate-x-1/2 rotate-45 bg-[#0B1324]" /></span>
            </div>
          </div>
          <div className="mt-3.5 grid grid-cols-3 items-start">
            <div className="text-left"><p className="text-sm font-bold text-slate-900">Phase 1</p><p className="mt-0.5 text-xs text-slate-500">{phaseOne ? `${dateInZone(phaseOne.accommodationStart, timeZone).replace(' 2026', '')} – ${dateInZone(phaseOne.accommodationEnd, timeZone).replace(' 2026', '')}` : 'Dates unavailable'}</p></div>
            <div className="text-center"><p className="text-sm font-bold text-amber-700">Turnover · {Math.floor(turnoverMinutes / 60)} h</p><p className="mt-0.5 text-xs text-slate-500">Rooms reset for next phase</p></div>
            <div className="text-right"><p className="text-sm font-bold text-slate-900">Phase 2</p><p className="mt-0.5 text-xs text-slate-500">{phaseTwo ? `${dateInZone(phaseTwo.accommodationStart, timeZone).replace(' 2026', '')} – ${dateInZone(phaseTwo.accommodationEnd, timeZone).replace(' 2026', '')}` : 'Dates unavailable'}</p></div>
          </div>
        </div>
      </section>

      <section id="hostels" aria-labelledby="stay-title" className="scroll-mt-24 py-14 sm:py-20" data-reveal>
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <p data-reveal-item className="text-xs font-bold uppercase tracking-wider text-[#5E5CE6]">{t('landingHostels.eyebrow')}</p>
              <h2 data-reveal-item id="stay-title" className="mt-2 font-serif text-4xl font-bold leading-none tracking-tight text-[#0B1324] sm:text-5xl">{t('landingHostels.headingPrefix')}<span className="font-sans font-bold text-[#6366F1]">{t('landingHostels.headingAccent')}</span></h2>
            </div>
            <div className="space-y-1.5 lg:max-w-md">
              <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">{t('landingHostels.description')}</p>
              {usingFallbackSchedule && <div role="status" className="space-y-2"><span className="inline-flex rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">{t('landingHostels.fallbackBadge')}</span><p className="text-xs font-medium leading-relaxed text-amber-700">{t('landingHostels.fallbackNotice')}</p></div>}
            </div>
          </div>

          <div className="mt-9 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            <div id="space-gallery-panel" role="tabpanel" aria-labelledby={'space-tab-'+spaceIndex} className="landing-image-wipe relative min-h-[360px] overflow-hidden rounded-[28px] bg-slate-900 shadow-[0_8px_30px_rgba(15,23,42,0.06)] sm:min-h-[430px] lg:col-span-7" data-reveal-item>
              <AnimatePresence mode="wait" initial={false}>
                {galleryItems.map((item, index) => spaceIndex === index && <motion.img key={item.src} src={item.src} alt={item.alt} width={item.width} height={item.height} loading="lazy" className="landing-wipe-image absolute inset-0 h-full w-full object-cover" style={{ objectPosition: 'calc(50% + var(--gallery-pan, 0px)) center' }} initial={{ opacity: shouldReduceMotion ? 1 : 0, scale: shouldReduceMotion ? 1 : 1.03 }} animate={{ opacity: 1, scale: 1 }} exit={shouldReduceMotion ? undefined : { opacity: 0 }} transition={{ duration: shouldReduceMotion ? 0 : 0.8, ease: [0.2, 0.7, 0.2, 1] }} />)}
              </AnimatePresence>
              <div aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/45 via-transparent to-transparent" />
              <span className="absolute right-5 top-5 z-10 rounded-full bg-white/95 px-4 py-1.5 text-xs font-semibold text-slate-900 shadow-xs backdrop-blur-md">{t('landingHostels.location')}</span>
              <div role="tablist" aria-label={t('landingHostels.gallery.label')} className="absolute bottom-5 left-5 z-10 inline-flex max-w-[calc(100%-7rem)] flex-wrap items-center gap-1 rounded-full bg-white/95 p-1.5 shadow-lg backdrop-blur-md">
                {galleryItems.map((item,index)=><button key={item.label} id={'space-tab-'+index} type="button" role="tab" aria-selected={spaceIndex===index} aria-controls="space-gallery-panel" onClick={()=>setSpaceIndex(index)} className={'cursor-pointer rounded-full px-4 py-2 text-xs font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 '+(spaceIndex===index?'bg-[#0B1324] text-white shadow-xs sm:px-5':'text-slate-700 transition-colors hover:text-slate-950')}>{t(`landingHostels.gallery.${['hostelExterior','gym','mess'][index]}`)}</button>)}
              </div>
              <p aria-live="polite" className="absolute bottom-6 right-6 z-10 text-xs font-bold tracking-wider text-white tabular-nums"><span>{String(spaceIndex+1).padStart(2,'0')}</span><span className="text-white/65"> / 03</span></p>
            </div>

            <article data-reveal-item className="flex flex-col justify-between rounded-[28px] border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.03)] sm:p-7 lg:col-span-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('landingHostels.stay.eyebrow')}</p>
                  <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-[#5E5CE6]">{t('landingHostels.stay.badge')}</span>
                </div>
                <h3 className="mt-2.5 font-serif text-2xl font-bold tracking-tight text-[#0B1324] sm:text-[28px]">{t('landingHostels.stay.title')}</h3>
                <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{t('landingHostels.stay.subtitle')}</p>

                <div className="landing-stay-timeline relative mt-5 space-y-4">
                  <div aria-hidden="true" className="absolute bottom-3 left-[7px] top-3 w-[1.5px] bg-slate-200/90"><span className="landing-stay-timeline-fill" /></div>
                  <div className="relative flex items-start gap-3.5"><span aria-hidden="true" className="z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-[2.5px] border-[#4F46E5] bg-white" /><div><p className="text-xs font-bold text-slate-900 sm:text-sm">{t('landingHostels.stay.phaseOneCheckin')}</p><p className="text-xs text-slate-500">{phaseOne ? dateTimeInZone(phaseOne.checkInOpen ?? phaseOne.accommodationStart,timeZone) : t('landingHostels.stay.scheduleUnavailable')}</p></div></div>
                  <div className="relative flex items-start gap-3.5"><span aria-hidden="true" className="z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-[2.5px] border-[#4F46E5] bg-white" /><div><p className="text-xs font-bold text-slate-900 sm:text-sm">{t('landingHostels.stay.checkout')}</p><p className="text-xs text-slate-500">{phaseOne ? dateTimeInZone(phaseOne.accommodationEnd,timeZone) : t('landingHostels.stay.scheduleUnavailable')}</p></div></div>
                  <div className="relative flex items-start gap-3.5"><span aria-hidden="true" className="z-10 mt-1 flex h-4 w-4 shrink-0 items-center justify-center rounded-full border-2 border-amber-500 bg-amber-100"><span className="h-2.5 w-px rotate-45 bg-amber-600" /></span><div><p className="text-xs font-bold text-amber-700 sm:text-sm">{t('landingHostels.stay.turnover', { hours: Math.floor(turnoverMinutes/60) })}</p><p className="text-xs text-slate-500">{t('landingHostels.stay.turnoverDescription')}</p></div></div>
                  <div className="relative flex items-start gap-3.5"><span aria-hidden="true" className="z-10 mt-1 h-4 w-4 shrink-0 rounded-full border-[2.5px] border-indigo-200 bg-white" /><div><p className="text-xs font-bold text-slate-900 sm:text-sm">{t('landingHostels.stay.phaseTwo')}</p><p className="text-xs text-slate-500">{phaseTwo ? phaseDates(phaseTwo) : t('landingHostels.stay.scheduleUnavailable')}</p></div></div>
                </div>
              </div>
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs leading-relaxed text-slate-500">{t('landingHostels.stay.note')}</p>
                <a href="https://www.iitp.ac.in/hostels" target="_blank" rel="noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5CE6] transition-colors hover:text-[#4F46E5] sm:text-sm">{t('landingHostels.stay.officialLink')} <span aria-hidden="true">→</span></a>
              </div>
            </article>
          </div>
        </div>
      </section>

      <section id="how-it-works" aria-labelledby="how-title" className="relative mx-auto max-w-6xl scroll-mt-24 px-4 py-14 sm:px-6 sm:py-20" data-reveal>
        <div aria-hidden="true" className="pointer-events-none absolute -top-6 right-0 h-80 w-80 rounded-full bg-indigo-200/35 blur-3xl" />
        <div className="relative">
          <p data-reveal-item className="text-xs font-bold uppercase tracking-wider text-[#5E5CE6]">{t('landingTravel.steps.eyebrow')}</p>
          <h2 data-reveal-item id="how-title" className="mt-2 font-serif text-4xl font-bold leading-none tracking-tight text-[#0B1324] sm:text-5xl">{t('landingTravel.steps.headingPrefix')}<span className="font-sans font-bold text-[#6366F1]">{t('landingTravel.steps.headingAccent')}</span></h2>
          <ol className="landing-step-flow mt-9 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { title: t('landingTravel.steps.items.phase.title'), detail: t('landingTravel.steps.items.phase.description') },
              { title: t('landingTravel.steps.items.roommates.title'), detail: t('landingTravel.steps.items.roommates.description') },
              { title: t('landingTravel.steps.items.bed.title'), detail: t('landingTravel.steps.items.bed.description') },
              { title: t('landingTravel.steps.items.pass.title'), detail: t('landingTravel.steps.items.pass.description') },
            ].map(({ title, detail }, index) => {
              const highlighted = hoveredHowStep === index || (hoveredHowStep === null && selectedHowStep === index) || index <= scrollStep
              const circleStyle = highlighted
                ? 'border border-[#4F46E5] bg-[#4F46E5] text-white'
                : 'border-[1.5px] border-[#5E5CE6] bg-white text-[#4F46E5]'
              const lineStyle = index === 0 ? 'bg-indigo-300/80' : index === 3 ? 'bg-indigo-100' : 'bg-indigo-200/80'
              return <li key={title} className={`landing-step-item min-w-0 ${index <= scrollStep ? 'is-scroll-active' : ''}`}>
                <button type="button" aria-pressed={selectedHowStep === index} onClick={() => setSelectedHowStep(index)} onMouseEnter={() => setHoveredHowStep(index)} onMouseLeave={() => setHoveredHowStep(null)} onFocus={() => setHoveredHowStep(index)} onBlur={() => setHoveredHowStep(null)} className="group w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:ring-offset-4">
                  <span className="flex items-center">
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-bold transition-colors ${circleStyle} ${index === 3 ? 'ring-8 ring-white/80' : ''}`}>{String(index + 1).padStart(2, '0')}</span>
                    <span aria-hidden="true" className={`landing-step-connector ml-3 hidden h-[1.5px] flex-1 lg:block ${lineStyle}`} />
                  </span>
                  <span className="mt-4 block font-serif text-lg font-bold text-[#0B1324]">{title}</span>
                  <span className="mt-1.5 block text-sm leading-relaxed text-slate-600">{detail}</span>
                </button>
              </li>
            })}
          </ol>

          <section id="travel" aria-labelledby="arrival-title" className="mt-10 grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
              <article data-reveal-item className="flex flex-col justify-between rounded-[28px] border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.03)] sm:p-8 lg:col-span-6">
              <div>
                <div className="flex items-center justify-between gap-3">
                  <h2 id="arrival-title" className="font-serif text-2xl font-bold tracking-tight text-[#0B1324] sm:text-[26px]">{t('landingTravel.checklist.title')}</h2>
                  <span className="shrink-0 rounded-full bg-indigo-50 px-3.5 py-1 text-xs font-semibold text-[#5E5CE6]">{t('landingTravel.checklist.ready', { readyCount: checkedTravelItems })}</span>
                </div>
                <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-[#4F46E5] transition-all duration-300" style={{ width: checkedTravelItems ? `${checkedTravelItems / 4 * 100}%` : '0.75rem' }} />
                </div>
                <p className="mt-2.5 text-xs text-slate-500">{t('landingTravel.checklist.caption')}</p>
                <ul className="mt-4 divide-y divide-slate-100">
                  {travelItems.map(([title, detail], index) => {
                    const checked = travelChecklist[index] === true
                    return <li key={title}>
                      <button type="button" role="checkbox" aria-checked={checked} onClick={() => setTravelChecklist(current => current.map((value, itemIndex) => itemIndex === index ? !value : value))} className="group flex w-full cursor-pointer items-start gap-3.5 py-3.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
                        <span aria-hidden="true" className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition-colors ${checked ? 'border-[#4F46E5] bg-[#4F46E5] text-white' : 'border-slate-300 text-transparent group-hover:border-[#5E5CE6]'}`}>{checked && <Check size={13} strokeWidth={3} />}</span>
                        <span className="min-w-0"><span className={`block text-sm font-semibold ${checked ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{title}</span><span className="mt-1 block text-xs leading-5 text-slate-600">{detail}</span></span>
                      </button>
                    </li>
                  })}
                </ul>
              </div>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <Button type="button" variant="outline" className="min-h-10 justify-center gap-2 rounded-full border-slate-200 bg-white px-4 text-xs font-semibold text-slate-700" onClick={() => void copyCampusAddress()}><span>{addressCopied ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}</span>{addressCopied ? t('landingTravel.checklist.addressCopied') : t('landingTravel.checklist.copyAddress')}</Button>
                <p aria-live="polite" className="min-h-5 text-xs text-slate-500">{addressCopyFailed ? t('landingTravel.checklist.copyFailed') : addressCopied ? t('landingTravel.checklist.campusAddress') : ''}</p>
              </div>
            </article>

            <article data-reveal-item className="flex flex-col justify-between rounded-[28px] border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.03)] sm:p-8 lg:col-span-6">
              <div>
                <h2 className="font-serif text-2xl font-bold tracking-tight text-[#0B1324] sm:text-[26px]">{t('landingTravel.transit.title')}</h2>
                <p className="mt-1.5 text-xs text-slate-500 sm:text-sm">{t('landingTravel.transit.subtitle')}</p>
                <div role="group" aria-label={t('landingTravel.transit.chooseMode')} className="mt-5 grid grid-cols-2 rounded-full bg-slate-100/90 p-1">
                  <button type="button" aria-pressed={transitMode === 'train'} onClick={() => setTransitMode('train')} className={`cursor-pointer rounded-full py-2.5 text-xs transition-all sm:text-sm ${transitMode === 'train' ? 'bg-[#0B1324] font-semibold text-white shadow-xs' : 'font-medium text-slate-600 hover:text-slate-900'}`}>{t('landingTravel.transit.train')}</button>
                  <button type="button" aria-pressed={transitMode === 'flight'} onClick={() => setTransitMode('flight')} className={`cursor-pointer rounded-full py-2.5 text-xs transition-all sm:text-sm ${transitMode === 'flight' ? 'bg-[#0B1324] font-semibold text-white shadow-xs' : 'font-medium text-slate-600 hover:text-slate-900'}`}>{t('landingTravel.transit.flight')}</button>
                </div>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={transitMode} initial={shouldReduceMotion ? false : { opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={shouldReduceMotion ? undefined : { opacity: 0, y: -4 }} transition={{ duration: shouldReduceMotion ? 0 : 0.18, ease: [0.2, 0.7, 0.2, 1] }} className="mt-6 min-h-[156px] space-y-5">
                    {(transitMode === 'train' ? [
                      { place: t('landingTravel.transit.patnaJunction'), code: 'PNBE', duration: '~1.5 hr', route: t('landingTravel.transit.patnaRoute') },
                      { place: t('landingTravel.transit.bihtaStation'), code: t('landingTravel.transit.nearestStation'), duration: '~15 min', route: t('landingTravel.transit.bihtaRoute') },
                    ] : [{ place: t('landingTravel.transit.airport'), code: 'PAT', duration: '~1.25 hr', route: t('landingTravel.transit.airportRoute') }]).map(row => <div key={row.place} className="flex items-center gap-2.5">
                      <div className="w-[112px] shrink-0 sm:w-[128px]"><p className="text-sm font-bold leading-snug text-slate-900">{row.place}</p><p className="mt-0.5 text-xs text-slate-500">{row.code}</p></div>
                      <div className="flex min-w-0 flex-1 flex-col items-center px-1.5 sm:px-3"><span className="text-xs font-bold text-[#5E5CE6]">{row.duration}</span><span aria-hidden="true" className="my-1.5 w-full border-t-[1.5px] border-dashed border-indigo-300"/><span className="text-center text-xs leading-4 text-slate-500">{row.route}</span></div>
                      <div className="flex w-[72px] shrink-0 items-center gap-2 sm:w-[84px]"><span aria-hidden="true" className="h-3.5 w-3.5 shrink-0 rounded-full bg-[#4F46E5] ring-4 ring-indigo-500/20"/><span className="text-xs font-bold text-slate-900 sm:text-sm">{t('landingTravel.transit.campus')}</span></div>
                    </div>)}
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="mt-6 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-5">
                <div className="flex flex-wrap items-center gap-2.5"><span className="rounded-full bg-indigo-50/90 px-3.5 py-1.5 text-xs font-semibold text-[#4F46E5]">{t('landingTravel.transit.checkIn')}</span><span className="rounded-full bg-amber-50/95 px-3.5 py-1.5 text-xs font-semibold text-amber-800">{t('landingTravel.transit.checkout')}</span></div>
                <a href="https://www.iitp.ac.in/visit/find-us" target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-[#4F46E5]">{t('landingTravel.transit.directions')}</a>
              </div>
            </article>
          </section>
        </div>
      </section>

      <section id="faq" aria-labelledby="faq-title" className="relative mx-auto max-w-6xl scroll-mt-6 px-4 pt-14 pb-12 sm:px-6" data-reveal>
        <div aria-hidden="true" className="pointer-events-none absolute -top-6 -left-10 h-80 w-80 rounded-full bg-indigo-200/35 blur-3xl" />
        <div className="relative">
          <p data-reveal-item className="text-xs font-bold uppercase tracking-wider text-[#5E5CE6]">{t('landingHelp.eyebrow')}</p>
          <h2 data-reveal-item id="faq-title" className="mt-2 font-serif text-4xl font-bold leading-none tracking-tight text-[#0B1324] sm:text-5xl">{t('landingHelp.headingPrefix')}<span className="font-sans font-bold text-[#6366F1]">{t('landingHelp.headingAccent')}</span></h2>
          <div className="mt-9 grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
            <div className="divide-y divide-slate-200/70 lg:col-span-7">
              {Array.from({ length: 6 }, (_, index) => {
                const id = `faq-${index + 1}`
                const question = t(`landingHelp.faq.${index + 1}.question`)
                const answer = t(`landingHelp.faq.${index + 1}.answer`)
                const expanded = openFaq === id
                const highlighted = expanded || hoveredFaq === id
                return <article key={id} data-reveal-item onMouseEnter={() => setHoveredFaq(id)} onMouseLeave={() => setHoveredFaq(null)} className={`landing-faq-row -mx-1 rounded-2xl px-3 transition-all duration-200 ${highlighted ? '-mx-1 border border-slate-100 bg-white px-5 shadow-[0_12px_32px_rgba(15,23,42,0.06)]' : ''}`}>
                  <button type="button" aria-expanded={expanded} aria-controls={`${id}-answer`} onFocus={() => setHoveredFaq(id)} onBlur={() => setHoveredFaq(null)} onClick={() => setOpenFaq(expanded ? null : id)} className="flex min-h-14 w-full cursor-pointer items-center justify-between gap-4 py-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600">
                    <span className="flex min-w-0 items-center gap-4"><span aria-hidden="true" className="shrink-0 text-xs font-bold tabular-nums text-[#6366F1]">{String(index + 1).padStart(2, '0')}</span><span className="text-sm font-medium text-slate-900 sm:text-[15px]">{question}</span></span>
                    <span aria-hidden="true" className={`landing-faq-icon flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-lg transition-colors ${highlighted ? 'bg-[#0B1324] text-white' : 'bg-slate-100 text-slate-600'}`}>{expanded ? '−' : '+'}</span>
                  </button>
                  <AnimatePresence initial={false}>{expanded && <motion.div id={`${id}-answer`} initial={shouldReduceMotion ? false : { height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={shouldReduceMotion ? undefined : { height: 0, opacity: 0 }} transition={{ duration: shouldReduceMotion ? 0 : 0.2, ease: [0.2, 0.7, 0.2, 1] }} className="overflow-hidden"><p className="mt-3 pb-4 pl-8 text-sm leading-relaxed text-slate-600">{answer}</p></motion.div>}</AnimatePresence>
                </article>
              })}
            </div>

            <div className="flex flex-col gap-4 lg:col-span-5">
              <article id="help" data-reveal-item className="rounded-[28px] bg-[#0B1324] p-6 text-white shadow-[0_18px_44px_rgba(11,19,36,0.14)] sm:p-7">
                <p className="text-xs font-bold uppercase tracking-wider text-[#818CF8]">{t('landingHelp.support.eyebrow')}</p>
                <h3 className="mt-2 font-serif text-2xl font-bold tracking-tight text-white sm:text-[26px]">{t('landingHelp.support.title')}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-300 sm:text-sm">{t('landingHelp.support.description')}</p>
                <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <a href="mailto:chairperson_hostel@iitp.ac.in" className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 transition-colors hover:bg-white/[0.09]"><span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('landingHelp.support.emailLabel')}</span><span className="mt-1 block break-all text-xs font-semibold text-white">chairperson_hostel@iitp.ac.in</span></a>
                  <a href="tel:06115233148" className="rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 transition-colors hover:bg-white/[0.09]"><span className="text-xs font-semibold uppercase tracking-wider text-slate-400">{t('landingHelp.support.phoneLabel')}</span><span className="mt-1 block text-xs font-semibold text-white">06115-233-148</span></a>
                </div>
                <p className="mt-4 text-xs text-slate-400">{t('landingHelp.support.officeHours')}</p>
                <a href="https://www.iitp.ac.in/images/pdf/Anti_Ragging_Committee_Contact_Details.pdf" target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-white transition-colors hover:text-indigo-300 sm:text-sm">{t('landingHelp.support.hostelListing')} <span aria-hidden="true">→</span></a>
              </article>

              <article data-reveal-item className="rounded-[28px] border border-slate-100 bg-white p-6 shadow-[0_8px_30px_rgba(15,23,42,0.03)] sm:p-7">
                <h3 className="font-serif text-xl font-bold tracking-tight text-[#0B1324] sm:text-[22px]">{t('landingHelp.signIn.title')}</h3>
                <p className="mt-2 text-xs leading-relaxed text-slate-500 sm:text-sm">{t('landingHelp.signIn.description')}</p>
                <a href="https://www.iitp.ac.in/contact" target="_blank" rel="noreferrer" className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#5E5CE6] transition-colors hover:text-[#4F46E5] sm:text-sm">{t('landingHelp.signIn.directory')} <span aria-hidden="true">→</span></a>
              </article>
            </div>
          </div>

          <footer className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-slate-200/80 pt-8 md:flex-row">
            <div className="max-w-xl">
              <CampusSyncBrand markSize={28} textClassName="text-sm text-[#0B1324]" />
              <p className="mt-2.5 text-xs leading-relaxed text-slate-500">{t('landingHelp.footer.prototype')}</p>
              <p id="privacy" className="mt-1 text-xs leading-relaxed text-slate-500">{t('landingHelp.footer.privacy')}</p>
            </div>
            <nav aria-label={t('landingHelp.footer.navigation')} className="flex flex-wrap items-center gap-5 text-xs font-medium text-slate-600">
              <a href="https://www.iitp.ac.in/" target="_blank" rel="noreferrer" className="transition-colors hover:text-[#0B1324]">{t('landingHelp.footer.iitPatna')}</a>
              <a href="#privacy" className="transition-colors hover:text-[#0B1324]">{t('landingHelp.footer.privacyLink')}</a>
              <a href="#help" className="transition-colors hover:text-[#0B1324]">{t('landingHelp.footer.contact')}</a>
              <Link to="/login" className="transition-colors hover:text-[#0B1324]">{t('landingHelp.footer.adminDemo')}</Link>
            </nav>
          </footer>
        </div>
      </section>
    </main>
  </div>
}


