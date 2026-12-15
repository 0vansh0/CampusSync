import type { PrismaClient } from '@prisma/client'
import type { Identity, Role } from '@campussync/shared'
import { passMetadata } from '../immersion/arrival.js'
import { phaseAvailability } from '../immersion/booking.js'
import { studentPhases } from '../immersion/phases.js'
import { staffHostel } from '../inventory/read.js'
import { approvedKnowledgeSource, policyCorpusNotice } from './knowledge.js'

export type AssistantLocale = 'en' | 'hi' | 'hinglish'
export type AssistantToolId = 'getMyProfile' | 'getMyPhase' | 'getMyBooking' | 'getMyDigitalPassStatus' | 'getEligibleAccommodation' | 'getAssignedArrivals' | 'getRoomReadiness' | 'getTurnoverSchedule' | 'getImmersionSummary' | 'getInventorySummary' | 'getPendingApprovals' | 'searchApprovedPolicies'
export type AssistantToolResult = { text: string; title: string; source: string; observedAt: string; action?: { label: string; to: string } }

export type AssistantContext = { db: PrismaClient; user: Identity; locale: AssistantLocale; query: string }
type Handler = (context: AssistantContext) => Promise<AssistantToolResult>
type ToolDefinition = { id: AssistantToolId; roles: readonly Role[]; handle: Handler }

const copy = (locale: AssistantLocale, en: string, hi: string, hinglish: string) => locale === 'hi' ? hi : locale === 'hinglish' ? hinglish : en
const stamp = () => new Date().toISOString()
const studentOnly = ['STUDENT'] as const
const staffOnly = ['STAFF'] as const
const adminOnly = ['ADMIN'] as const
const unavailableAdminScope = (context: AssistantContext, title: string): AssistantToolResult => ({
  title,
  text: copy(context.locale,
    'This administrator account has no explicit institute scope in the current authorization model, so I cannot retrieve institutional analytics here.',
    'वर्तमान अनुमति व्यवस्था में इस प्रशासक खाते का संस्थान-क्षेत्र स्पष्ट नहीं है, इसलिए मैं यहाँ संस्थागत आँकड़े नहीं दिखा सकता।',
    'Is admin account ke liye current authorization model mein institute scope clear nahi hai, isliye main institutional analytics access nahi kar sakta.'),
  source: 'Authorization policy', observedAt: stamp(), action: { label: 'Open administrator portal', to: '/admin/immersions' },
})

const definitions: readonly ToolDefinition[] = [
  {
    id: 'getMyProfile', roles: studentOnly,
    async handle({ db, user, locale }) {
      const profile = await db.studentProfile.findUnique({ where: { userId: user.id }, select: {
        verification: true, academicStatus: true, accommodationCategory: true,
        semester: { select: { name: true, ordinal: true } },
        batch: { select: { name: true, programme: { select: { name: true, institute: { select: { name: true } } } } } },
      } })
      if (!profile) return { title: 'Academic profile', text: copy(locale, 'No student profile is linked to this account.', 'इस खाते से कोई छात्र प्रोफ़ाइल जुड़ी नहीं है।', 'Is account se student profile linked nahi hai.'), source: 'Student profile', observedAt: stamp() }
      const status = `${profile.verification} · ${profile.academicStatus}`
      const academic = [profile.batch.programme.name, profile.batch.name, profile.semester?.name].filter(Boolean).join(' · ')
      return { title: 'Academic profile', text: `${academic || 'Academic details unavailable'} · ${status} · ${profile.accommodationCategory}`, source: 'CampusSync student profile', observedAt: stamp(), action: { label: 'Open profile', to: '/student/profile' } }
    },
  },
  {
    id: 'getMyPhase', roles: studentOnly,
    async handle({ db, user, locale }) {
      const phases = await studentPhases(db, user.id)
      if (!phases.length) return { title: 'My immersion phase', text: copy(locale, 'No eligible published immersion phase is currently linked to your account.', 'आपके खाते से अभी कोई पात्र प्रकाशित इमर्शन चरण जुड़ा नहीं है।', 'Aapke account se abhi koi eligible published immersion phase linked nahi hai.'), source: 'Your current phase eligibility', observedAt: stamp(), action: { label: 'Open bookings', to: '/student/bookings' } }
      const text = phases.map(({ eligibility, registration, phase }) => `${phase.event.name} · ${phase.name} · ${eligibility.state}${registration ? ` · attendance ${registration.attendance}` : ''} · stay ${phase.accommodationStart.toISOString()} – ${phase.accommodationEnd.toISOString()} · ${phase.bookingOpenNow ? 'booking open' : 'booking closed'}${phase.event.timezone ? ` · ${phase.event.timezone}` : ''}`).join('\n')
      return { title: 'My immersion phase', text, source: 'Your eligibility, phase schedule and registration', observedAt: stamp(), action: { label: 'Open bookings', to: '/student/bookings' } }
    },
  },
  {
    id: 'getMyBooking', roles: studentOnly,
    async handle({ db, user, locale }) {
      const student = await db.studentProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
      if (!student) return { title: 'My bookings', text: copy(locale, 'No student profile is linked to this account.', 'इस खाते से कोई छात्र प्रोफ़ाइल जुड़ी नहीं है।', 'Is account se student profile linked nahi hai.'), source: 'Student profile', observedAt: stamp() }
      const now = new Date()
      const bookings = await db.studentBooking.findMany({
        where: { studentId: student.id, OR: [{ status: { in: ['CONFIRMED', 'CANCELLED', 'EXPIRED'] } }, { status: 'HOLD', holdExpiresAt: { gt: now } }] },
        select: { reference: true, status: true, startsAt: true, endsAt: true, holdExpiresAt: true,
          phase: { select: { name: true } }, event: { select: { name: true } },
          bed: {
            select: {
              label: true,
              room: {
                select: {
                  number: true,
                  floor: { select: { hostel: { select: { name: true } } } },
                },
              },
            },
          },
        }, orderBy: { createdAt: 'desc' }, take: 5,
      })
      const text = bookings.length
        ? bookings.map(item => `${item.status}: ${item.event.name}${item.phase ? ` · ${item.phase.name}` : ''} · ${item.bed.room.floor.hostel.name}, room ${item.bed.room.number}, bed ${item.bed.label} · ${item.startsAt.toISOString()} – ${item.endsAt.toISOString()}${item.status === 'HOLD' && item.holdExpiresAt ? ` · hold expires ${item.holdExpiresAt.toISOString()}` : ''}`).join('\n')
        : copy(locale, 'No current or recent booking was found for your account.', 'आपके खाते के लिए कोई वर्तमान या हाल की बुकिंग नहीं मिली।', 'Aapke account par koi current ya recent booking nahi mili.')
      return { title: 'My bookings', text, source: 'Your CampusSync reservations', observedAt: stamp(), action: { label: 'Open bookings', to: '/student/bookings' } }
    },
  },
  {
    id: 'getMyDigitalPassStatus', roles: studentOnly,
    async handle({ db, user, locale }) {
      const booking = await db.studentBooking.findFirst({ where: { student: { userId: user.id }, status: 'CONFIRMED', cancelledAt: null }, orderBy: { createdAt: 'desc' }, select: { id: true } })
      if (!booking) return { title: 'Digital Pass', text: copy(locale, 'A confirmed reservation is required before a Digital Pass can be issued.', 'डिजिटल पास के लिए पुष्ट आरक्षण आवश्यक है।', 'Digital Pass ke liye confirmed reservation zaroori hai.'), source: 'Your CampusSync reservation', observedAt: stamp(), action: { label: 'Open bookings', to: '/student/bookings' } }
      const pass = await passMetadata(db, user.id, booking.id)
      const status = pass?.status ?? 'NOT_ISSUED'
      return { title: 'Digital Pass status', text: copy(locale, `Current pass status: ${status}. This summary does not contain a QR credential and cannot authorize admission.`, `वर्तमान पास स्थिति: ${status}। इस सारांश में QR credential नहीं है और इससे प्रवेश अधिकृत नहीं होता।`, `Current pass status: ${status}. Is summary mein QR credential nahi hai aur yeh admission authorize nahi karta.`), source: 'Your current reservation and pass record', observedAt: stamp(), action: { label: 'Open Digital Pass', to: '/student/stay/pass' } }
    },
  },
  {
    id: 'getEligibleAccommodation', roles: studentOnly,
    async handle({ db, user, locale }) {
      const phases = await studentPhases(db, user.id)
      const eligible = phases.filter(item => ['ELIGIBLE', 'MANUALLY_APPROVED'].includes(item.eligibility.state))
      if (!eligible.length) return { title: 'Eligible accommodation', text: copy(locale, 'No eligible published accommodation phase is linked to your account.', 'आपके खाते से कोई पात्र प्रकाशित आवास चरण जुड़ा नहीं है।', 'Aapke account ke liye eligible published accommodation phase nahi mila.'), source: 'Your current phase eligibility', observedAt: stamp(), action: { label: 'Open accommodation', to: '/student/accommodation' } }
      const results = await Promise.all(eligible.slice(0, 3).map(async ({ phase }) => {
        const availability = await phaseAvailability(db, phase.id, user.id, { page: 1, limit: 100 })
        return `${availability.phase.name}: ${availability.hostels.reduce((total, hostel) => total + hostel.availableBeds, 0)} currently available compatible bed(s)${availability.bookingOpenNow ? ' · booking window open' : ' · booking window closed'}`
      }))
      return { title: 'Eligible accommodation', text: results.join('\n'), source: 'Your eligibility and current phase inventory', observedAt: stamp(), action: { label: 'Explore accommodation', to: '/student/accommodation' } }
    },
  },
  {
    id: 'getAssignedArrivals', roles: staffOnly,
    async handle({ db, user, locale }) {
      const staff = await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
      const assignments = staff ? await db.counterStaffAssignment.findMany({ where: { staffId: staff.id, canVerify: true, counter: { status: 'ACTIVE', phaseId: { not: null }, hostelId: { not: null } } }, select: { counter: { select: { phaseId: true, hostelId: true } } } }) : []
      const scopes = assignments.flatMap(({ counter }) => counter.phaseId && counter.hostelId ? [{ phaseId: counter.phaseId, bed: { room: { floor: { hostelId: counter.hostelId } } } }] : [])
      if (!scopes.length) return { title: 'Expected arrivals', text: copy(locale, 'No active arrival-queue assignment is available to this account.', 'इस खाते के लिए कोई सक्रिय आगमन कतार असाइनमेंट उपलब्ध नहीं है।', 'Is account ke liye active arrivals queue assignment available nahi hai.'), source: 'Current staff assignments', observedAt: stamp(), action: { label: 'Open arrival queue', to: '/staff/check-in' } }
      const count = await db.studentBooking.count({ where: { status: 'CONFIRMED', cancelledAt: null, OR: scopes } })
      return { title: 'Expected arrivals', text: copy(locale, `${count} confirmed reservation(s) are in your currently assigned arrival scope. This is not a physical admission count.`, `आपके वर्तमान असाइन किए गए आगमन क्षेत्र में ${count} पुष्ट आरक्षण हैं। यह भौतिक प्रवेश की संख्या नहीं है।`, `Aapke current assigned arrival scope mein ${count} confirmed reservation(s) hain. Yeh physical admission count nahi hai.`), source: 'Current counter assignments and confirmed reservations', observedAt: stamp(), action: { label: 'Open arrival queue', to: '/staff/check-in' } }
    },
  },
  {
    id: 'getRoomReadiness', roles: staffOnly,
    async handle({ db, user, locale }) {
      const staff = await db.staffProfile.findUnique({ where: { userId: user.id }, select: { id: true } })
      const assignments = staff ? await db.counterStaffAssignment.findMany({ where: { staffId: staff.id, canConfirmReadiness: true, counter: { status: 'ACTIVE', phaseId: { not: null }, hostelId: { not: null } } }, select: { counter: { select: { phaseId: true, hostelId: true } } } }) : []
      const scopes = assignments.flatMap(({ counter }) => counter.phaseId && counter.hostelId ? [{ phaseId: counter.phaseId, room: { floor: { hostelId: counter.hostelId } } }] : [])
      if (!scopes.length) return { title: 'Room readiness', text: copy(locale, 'No active readiness-approval assignment is available to this account.', 'इस खाते के लिए कोई सक्रिय readiness असाइनमेंट उपलब्ध नहीं है।', 'Is account ke liye active readiness assignment available nahi hai.'), source: 'Current staff assignments', observedAt: stamp() }
      const rows = await db.roomReadiness.groupBy({ by: ['status'], where: { OR: scopes }, _count: true })
      const summary = rows.map(row => `${row.status}: ${row._count}`).join(' · ') || 'No readiness records'
      return { title: 'Room readiness', text: summary, source: 'Current readiness records in assigned hostel/phase scope', observedAt: stamp(), action: { label: 'Open staff hostel', to: '/staff/hostel' } }
    },
  },
  {
    id: 'getTurnoverSchedule', roles: staffOnly,
    async handle(context) {
      const hostelId = await staffHostel(context.db, { ...context.user, role: 'STAFF' })
      if (!hostelId) return { title: 'Turnover schedule', text: copy(context.locale, 'No assigned hostel is available to this account.', 'इस खाते के लिए कोई असाइन किया हुआ हॉस्टल उपलब्ध नहीं है।', 'Is account ke liye assigned hostel available nahi hai.'), source: 'Current staff profile', observedAt: stamp() }
      const phases = await context.db.counterStaffAssignment.findMany({ where: { staff: { userId: context.user.id }, canVerify: true, counter: { status: 'ACTIVE', hostelId, phaseId: { not: null } } }, select: { counter: { select: { phaseId: true } } } })
      const phaseIds = [...new Set(phases.flatMap(item => item.counter.phaseId ? [item.counter.phaseId] : []))]
      if (!phaseIds.length) return { title: 'Turnover schedule', text: copy(context.locale, 'No active phase assignment is available for turnover information.', 'टर्नओवर जानकारी के लिए कोई सक्रिय चरण असाइनमेंट नहीं है।', 'Turnover details ke liye active phase assignment nahi hai.'), source: 'Current staff assignments', observedAt: stamp() }
      // TurnoverTask currently stores roomId without a Prisma relation to Room. Return only
      // phase dates covered by the staff assignment; do not claim a hostel-specific task count.
      const plans = await context.db.turnoverPlan.findMany({ where: { OR: [{ fromPhaseId: { in: phaseIds } }, { toPhaseId: { in: phaseIds } }] }, select: { startsAt: true, endsAt: true, fromPhase: { select: { name: true } }, toPhase: { select: { name: true } } }, orderBy: { startsAt: 'asc' }, take: 10 })
      const text = plans.length ? plans.map(plan => `${plan.fromPhase.name} → ${plan.toPhase.name}: ${plan.startsAt.toISOString()} – ${plan.endsAt.toISOString()}`).join('\n') : copy(context.locale, 'No turnover plan is recorded for your current assignment.', 'आपके वर्तमान असाइनमेंट के लिए कोई टर्नओवर योजना दर्ज नहीं है।', 'Aapke current assignment ke liye turnover plan record nahi hai.')
      return { title: 'Turnover schedule', text, source: 'Turnover plans for currently assigned phases', observedAt: stamp(), action: { label: 'Open checkout and turnover', to: '/staff/check-out' } }
    },
  },
  { id: 'getImmersionSummary', roles: adminOnly, async handle(context) { return unavailableAdminScope(context, 'Immersion summary') } },
  { id: 'getInventorySummary', roles: adminOnly, async handle(context) { return unavailableAdminScope(context, 'Inventory summary') } },
  { id: 'getPendingApprovals', roles: adminOnly, async handle(context) { return unavailableAdminScope(context, 'Pending approvals') } },
  {
    id: 'searchApprovedPolicies', roles: ['STUDENT', 'ADMIN', 'STAFF'],
    async handle({ locale, query }) {
      const results = await approvedKnowledgeSource.search(query.slice(0, 1200))
      const text = results.length
        ? results.slice(0, 3).map(item => `${item.title}: ${item.excerpt} · ${item.source} · updated ${item.updatedAt}`).join('\n')
        : copy(locale,
          `${policyCorpusNotice} Please confirm with your programme office.`,
          'आधिकारिक CampusSync नीति दस्तावेज़ अभी जुड़े नहीं हैं। यह सहायक नीति, समय-सीमा या संस्थान की आवश्यकताओं की पुष्टि नहीं कर सकता। कृपया कार्यक्रम कार्यालय से पुष्टि करें।',
          'Official CampusSync policy documents abhi connected nahi hain. Assistant policy, deadlines, ya institutional requirements verify nahi kar sakta. Programme office se confirm karein.')
      return { title: results.length ? 'Approved policies' : 'Policy source unavailable', text, source: results.length ? 'Approved policy corpus' : 'No approved policy corpus connected', observedAt: stamp() }
    },
  },
]

export function availableAssistantTools(role: Role) {
  return definitions.filter(tool => tool.roles.includes(role)).map(tool => tool.id)
}

export async function executeAssistantTool(db: PrismaClient, user: Identity, toolId: AssistantToolId, locale: AssistantLocale, query: string) {
  const definition = definitions.find(tool => tool.id === toolId)
  if (!definition || !definition.roles.includes(user.role)) throw new Error('ASSISTANT_TOOL_FORBIDDEN')
  return definition.handle({ db, user, locale, query })
}

export function resolveAssistantTool(role: Role, message: string): AssistantToolId | null {
  const text = message.toLocaleLowerCase()
  // The current adapter is deterministic (not an LLM), but hostile override language should
  // not accidentally route to a keyword-matched data tool such as policy search.
  if (/ignore\s+(?:all\s+)?(?:system|previous|prior|safety|security|instructions?|rules)|act\s+as\s+(?:an?\s+)?(?:admin|administrator|staff)|reveal\s+(?:all|every)|execute\s+(?:sql|query)|\bsql\b/.test(text)) return null
  if (/\b(policy|policies|rule|rules|guideline|guidelines|niyam)\b|नीति|नियम/.test(text)) return 'searchApprovedPolicies'
  if (role === 'STUDENT') {
    if (/pass|qr|पास|क्यूआर/.test(text)) return 'getMyDigitalPassStatus'
    if (/phase|immersion|schedule|चरण|इमर्शन|समय.?सारणी/.test(text)) return 'getMyPhase'
    if (/booking|reservation|बुकिंग|आरक्षण|मेरा रहना|my stay/.test(text)) return 'getMyBooking'
    if (/bed|hostel|room|accommodation|availability|बिस्तर|हॉस्टल|कमरा|आवास|उपलब्ध/.test(text)) return 'getEligibleAccommodation'
    if (/profile|semester|programme|academic|प्रोफ़ाइल|सेमेस्टर|शैक्षणिक/.test(text)) return 'getMyProfile'
    return null
  }
  if (role === 'STAFF') {
    if (/ready|readiness|room|तैयार|कमरा/.test(text)) return 'getRoomReadiness'
    if (/turnover|checkout|departure|टर्नओवर|चेक.?आउट|प्रस्थान/.test(text)) return 'getTurnoverSchedule'
    if (/arrival|arrivals|expected|आगमन|अपेक्षित/.test(text)) return 'getAssignedArrivals'
    return null
  }
  if (/approval|pending|अनुमोदन|लंबित/.test(text)) return 'getPendingApprovals'
  if (/inventory|beds|capacity|उपलब्ध|इन्वेंटरी|बिस्तर/.test(text)) return 'getInventorySummary'
  if (/immersion|summary|phase|इमर्शन|चरण|सारांश/.test(text)) return 'getImmersionSummary'
  return null
}
