import { describe, expect, it } from 'vitest'
import { checkInInput, counterInput, delayInput, keyIssueInput, readinessInput, slotInput } from '../apps/api/src/modules/immersion/arrival.js'

describe('arrival operations validation', () => {
  it('requires a pass or exact reservation reference and identity attestation for admission', () => {
    const base = { counterId: 'counter-demo', identityConfirmed: true, verificationMethod: 'MANUAL' as const, idempotencyKey: '2de45837-c983-44e0-91b4-20f02d37a96a' }
    expect(checkInInput.safeParse(base).success).toBe(false)
    expect(checkInInput.safeParse({ ...base, bookingReference: 'CS-2026-000001' }).success).toBe(true)
    expect(checkInInput.safeParse({ ...base, bookingReference: 'CS-2026-000001', identityConfirmed: false }).success).toBe(false)
  })

  it('requires exactly one target for room readiness', () => {
    const counter = { counterId: 'counter-demo' }
    expect(readinessInput.safeParse({ ...counter, phaseId: 'phase', roomId: 'room', status: 'READY', reason: 'Room checked' }).success).toBe(true)
    expect(readinessInput.safeParse({ ...counter, phaseId: 'phase', status: 'READY', reason: 'Room checked' }).success).toBe(false)
    expect(readinessInput.safeParse({ ...counter, phaseId: 'phase', roomId: 'room', bedId: 'bed', status: 'READY', reason: 'Room checked' }).success).toBe(false)
  })

  it('requires a stable idempotency identifier for individual key issuance', () => {
    const operation = { bookingId: 'booking', keyAssetId: 'key', admissionId: 'admission', acknowledged: true, idempotencyKey: '2de45837-c983-44e0-91b4-20f02d37a96a' }
    expect(keyIssueInput.safeParse(operation).success).toBe(true)
    expect(keyIssueInput.safeParse({ ...operation, idempotencyKey: undefined }).success).toBe(false)
  })

  it('rejects non-positive or reversed appointment capacity windows', () => {
    const valid = { phaseId: 'phase', startsAt: '2026-12-10T08:30:00+05:30', endsAt: '2026-12-10T09:30:00+05:30', capacity: 12 }
    expect(slotInput.safeParse(valid).success).toBe(true)
    expect(slotInput.safeParse({ ...valid, capacity: 0 }).success).toBe(false)
    expect(slotInput.safeParse({ ...valid, endsAt: valid.startsAt }).success).toBe(false)
  })

  it('validates delay reports as timestamped arrival estimates', () => {
    expect(delayInput.safeParse({ arrival: '2026-12-10T09:15:00+05:30' }).success).toBe(true)
    expect(delayInput.safeParse({ arrival: 'tomorrow' }).success).toBe(false)
  })

  it('bounds counter throughput and rejects malformed configurations', () => {
    expect(counterInput.safeParse({ code: 'GATE-A', name: 'Hostel Gate A', capacityPerHour: 12 }).success).toBe(true)
    expect(counterInput.safeParse({ code: 'GATE-A', name: 'Hostel Gate A', capacityPerHour: 0 }).success).toBe(false)
  })
})
