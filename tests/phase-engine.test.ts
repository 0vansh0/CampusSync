import { describe, expect, it } from 'vitest'
import { evaluatePhase, matchingPhaseIds, missingAcademicFields, phaseRulesSchema, type AcademicSnapshot } from '../apps/api/src/modules/immersion/phase-engine.js'

const phaseOne = phaseRulesSchema.parse([
  { programmeCode: 'BS-MS', specializationMode: 'SELECTED', specializationCodes: ['AICS', 'CSDA'], semesterOrdinals: [1, 2, 4] },
  { programmeCode: 'BSc', specializationMode: 'SELECTED', specializationCodes: ['CSDA'], semesterOrdinals: [5] },
  { programmeCode: 'BBA', specializationMode: 'UNRESTRICTED', semesterOrdinals: [1] },
  { programmeCode: 'BBA-MBA', specializationMode: 'UNRESTRICTED', semesterOrdinals: [1] },
])
const phaseTwo = phaseRulesSchema.parse([
  { programmeCode: 'BS-MS', specializationMode: 'SELECTED', specializationCodes: ['AICS', 'CSDA'], semesterOrdinals: [3, 6] },
  { programmeCode: 'BS', specializationMode: 'SELECTED', specializationCodes: ['AICS', 'CSDA'], semesterOrdinals: [3, 6, 7] },
  { programmeCode: 'BSc', specializationMode: 'SELECTED', specializationCodes: ['AICS', 'CSDA'], semesterOrdinals: [3, 6] },
  { programmeCode: 'BBA', specializationMode: 'UNRESTRICTED', semesterOrdinals: [3, 5] },
  { programmeCode: 'BBA-MBA', specializationMode: 'UNRESTRICTED', semesterOrdinals: [3, 5] },
])

function student(programmeCode: string, semesterOrdinal: number, specializationCode: string | null = 'AICS'): AcademicSnapshot {
  return { studentId: 'synthetic-student', programmeCode, semesterOrdinal, specializationCode, batchId: 'batch-demo', cohortId: null, verification: 'VERIFIED', academicStatus: 'ACTIVE' }
}

describe('multi-phase academic rules', () => {
  it.each([
    ['BS-MS', 1, 'AICS', 'phase1'], ['BS-MS', 2, 'CSDA', 'phase1'], ['BSc', 5, 'CSDA', 'phase1'],
    ['BBA', 1, null, 'phase1'], ['BBA-MBA', 1, null, 'phase1'], ['BS-MS', 3, 'AICS', 'phase2'],
    ['BS', 7, 'CSDA', 'phase2'], ['BBA-MBA', 5, null, 'phase2'],
  ])('%s semester %s specialization %s maps to %s', (programme, semester, specialization, expected) => {
    const record = student(programme, Number(semester), specialization === null ? null : specialization)
    const phases = [{ phaseId: 'phase1', rules: phaseOne }, { phaseId: 'phase2', rules: phaseTwo }]
    expect(matchingPhaseIds(phases, record)).toEqual([expected])
  })

  it.each([['BS-MS', 5, 'AICS'], ['BSc', 5, 'AICS'], ['BSc', 7, 'CSDA']])('does not invent a phase for %s semester %s %s', (programme, semester, specialization) => {
    expect(matchingPhaseIds([{ phaseId: 'phase1', rules: phaseOne }, { phaseId: 'phase2', rules: phaseTwo }], student(programme, Number(semester), specialization))).toEqual([])
  })

  it('reports pending verification and detects multiple phase matches without choosing one', () => {
    const pending = { ...student('BS-MS', 3), verification: 'PENDING' as const }
    expect(evaluatePhase(phaseTwo, pending).state).toBe('PENDING_VERIFICATION')
    const overlap = matchingPhaseIds([{ phaseId: 'one', rules: phaseOne }, { phaseId: 'two', rules: phaseTwo }], student('BS-MS', 3))
    expect(overlap).toEqual(['two'])
  })

  it('applies active and verification requirements within each OR rule', () => {
    const rules = phaseRulesSchema.parse([
      { programmeCode: 'BS-MS', specializationMode: 'SELECTED', specializationCodes: ['AICS'], semesterOrdinals: [3], requireActive: true, requireVerified: true },
      { programmeCode: 'BS-MS', specializationMode: 'SELECTED', specializationCodes: ['AICS'], semesterOrdinals: [3], requireActive: false, requireVerified: false },
    ])
    expect(evaluatePhase(rules, { ...student('BS-MS', 3), academicStatus: 'INACTIVE', verification: 'REJECTED' }).state).toBe('ELIGIBLE')
  })

  it('reports missing semester and specialization instead of silently assigning a phase', () => {
    const incomplete = { ...student('BS-MS', 3, null), semesterOrdinal: null }
    expect(missingAcademicFields(phaseTwo, incomplete)).toEqual(['semester', 'specialization'])
    expect(evaluatePhase(phaseTwo, incomplete)).toMatchObject({ state: 'INELIGIBLE', reason: 'Academic record incomplete: missing semester and specialization.' })
    expect(evaluatePhase(phaseTwo, student('BS-MS', 3, null))).toMatchObject({ state: 'INELIGIBLE', reason: 'Academic record incomplete: missing specialization.' })
  })

  it('treats a configured ANY specialization rule as any, including a null specialization', () => {
    const any = phaseRulesSchema.parse([{ programmeCode: 'BS-MS', specializationMode: 'ANY', semesterOrdinals: [3] }])
    expect(evaluatePhase(any, student('BS-MS', 3, null)).state).toBe('ELIGIBLE')
  })

  it('explains when a semester or known specialization has no configured rule', () => {
    expect(evaluatePhase(phaseTwo, student('BS-MS', 8)).reason).toBe('Semester 8 is not included in this programme\'s configured phase rules.')
    expect(evaluatePhase(phaseTwo, student('BS-MS', 3, 'OTHER')).reason).toBe('Specialization OTHER is not included in this semester\'s configured phase rules.')
  })
})
