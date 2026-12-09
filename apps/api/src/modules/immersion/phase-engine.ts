import { z } from 'zod'

const key = z.string().trim().min(1).max(80)
export const phaseRuleSchema = z.object({
  programmeCode: key,
  specializationMode: z.enum(['UNRESTRICTED', 'ANY', 'SELECTED']),
  specializationCodes: z.array(key).max(30).default([]),
  semesterOrdinals: z.array(z.number().int().min(1).max(20)).min(1).max(20),
  batchIds: z.array(key).max(150).default([]),
  cohortIds: z.array(key).max(150).default([]),
  requireVerified: z.boolean().default(true),
  requireActive: z.boolean().default(true),
}).strict().superRefine((rule, context) => {
  if (rule.specializationMode === 'SELECTED' && !rule.specializationCodes.length) {
    context.addIssue({ code: 'custom', path: ['specializationCodes'], message: 'Selected specialization mode needs at least one specialization.' })
  }
  if (rule.specializationMode !== 'SELECTED' && rule.specializationCodes.length) {
    context.addIssue({ code: 'custom', path: ['specializationCodes'], message: 'Specialization codes only apply to selected mode.' })
  }
})
export const phaseRulesSchema = z.array(phaseRuleSchema).max(100)
export type PhaseRule = z.output<typeof phaseRuleSchema>

export type AcademicSnapshot = {
  studentId: string
  programmeCode: string
  specializationCode: string | null
  semesterOrdinal: number | null
  batchId: string
  cohortId: string | null
  verification: 'PENDING' | 'VERIFIED' | 'REJECTED'
  academicStatus: 'ACTIVE' | 'INACTIVE' | 'GRADUATED' | 'WITHDRAWN'
}

export type PhaseMatch = { state: 'ELIGIBLE' | 'INELIGIBLE' | 'PENDING_VERIFICATION'; reason: string }

function inRuleScope(rule: PhaseRule, student: AcademicSnapshot) {
  return rule.programmeCode === student.programmeCode
    && (!rule.batchIds.length || rule.batchIds.includes(student.batchId))
    && (!rule.cohortIds.length || (!!student.cohortId && rule.cohortIds.includes(student.cohortId)))
}

export function missingAcademicFields(rules: PhaseRule[], student: AcademicSnapshot): string[] {
  const scoped = rules.filter(rule => inRuleScope(rule, student))
  if (!scoped.length) return []
  const relevant = student.semesterOrdinal === null
    ? scoped
    : scoped.filter(rule => rule.semesterOrdinals.includes(student.semesterOrdinal!))
  const missing: string[] = []
  if (student.semesterOrdinal === null) missing.push('semester')
  if (!student.specializationCode && relevant.some(rule => rule.specializationMode === 'SELECTED')) missing.push('specialization')
  return missing
}

/** Rules are ORed; each rule's programme, specialization, semester and cohort checks are ANDed. */
export function evaluatePhase(rules: PhaseRule[], student: AcademicSnapshot): PhaseMatch {
  const scoped = rules.filter(rule => inRuleScope(rule, student))
  if (student.semesterOrdinal === null && scoped.length) {
    const fields = missingAcademicFields(rules, student)
    return { state: 'INELIGIBLE', reason: `Academic record incomplete: missing ${fields.join(' and ')}.` }
  }
  const semesterRules = scoped.filter(rule => rule.semesterOrdinals.includes(student.semesterOrdinal ?? -1))
  const matching = semesterRules.filter(rule => rule.specializationMode === 'UNRESTRICTED'
      || rule.specializationMode === 'ANY'
      || (rule.specializationMode === 'SELECTED' && !!student.specializationCode && rule.specializationCodes.includes(student.specializationCode)))
  if (!matching.length) {
    const fields = missingAcademicFields(rules, student)
    if (fields.length) return { state: 'INELIGIBLE', reason: `Academic record incomplete: missing ${fields.join(' and ')}.` }
    if (scoped.length && !semesterRules.length && student.semesterOrdinal !== null) {
      return { state: 'INELIGIBLE', reason: `Semester ${student.semesterOrdinal} is not included in this programme's configured phase rules.` }
    }
    if (semesterRules.some(rule => rule.specializationMode === 'SELECTED') && student.specializationCode) {
      return { state: 'INELIGIBLE', reason: `Specialization ${student.specializationCode} is not included in this semester's configured phase rules.` }
    }
    return { state: 'INELIGIBLE', reason: 'No configured phase rule matches this academic record.' }
  }
  const activeMatches = matching.filter(rule => !rule.requireActive || student.academicStatus === 'ACTIVE')
  if (!activeMatches.length) {
    return { state: 'INELIGIBLE', reason: 'The matching phase rule requires active academic status.' }
  }
  const verifiedMatches = activeMatches.filter(rule => !rule.requireVerified || student.verification === 'VERIFIED')
  if (!verifiedMatches.length) {
    return { state: student.verification === 'PENDING' ? 'PENDING_VERIFICATION' : 'INELIGIBLE', reason: 'The matching phase rule requires verified student records.' }
  }
  return { state: 'ELIGIBLE', reason: `Matches ${verifiedMatches.length} configured academic rule${verifiedMatches.length === 1 ? '' : 's'}.` }
}

export function matchingPhaseIds(rulesByPhase: Array<{ phaseId: string; rules: PhaseRule[] }>, student: AcademicSnapshot) {
  return rulesByPhase.filter(phase => evaluatePhase(phase.rules, student).state === 'ELIGIBLE').map(phase => phase.phaseId)
}
