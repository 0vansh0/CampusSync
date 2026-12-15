import { afterEach, describe, expect, it } from 'vitest'
import { digitalPassToken, issuePassInput, passTokenHash } from '../apps/api/src/modules/immersion/arrival.js'

const priorSecret = process.env.ACCESS_TOKEN_SECRET

afterEach(() => {
  if (priorSecret === undefined) delete process.env.ACCESS_TOKEN_SECRET
  else process.env.ACCESS_TOKEN_SECRET = priorSecret
})

describe('digital pass token stability', () => {
  it('reconstructs the same signed token for the same pass ID and version', () => {
    process.env.ACCESS_TOKEN_SECRET = 'test-only-secret-with-at-least-32-characters'
    const first = digitalPassToken('pass-id-123', 4)
    const second = digitalPassToken('pass-id-123', 4)
    expect(second).toBe(first)
    expect(passTokenHash(second)).toBe(passTokenHash(first))
    expect(first).toMatch(/^pass-id-123\.4\.[A-Za-z0-9_-]{43}$/)
  })

  it('changes the signed payload on an explicit new pass version', () => {
    process.env.ACCESS_TOKEN_SECRET = 'test-only-secret-with-at-least-32-characters'
    expect(digitalPassToken('pass-id-123', 5)).not.toBe(digitalPassToken('pass-id-123', 4))
  })

  it('accepts only an explicit true reissue request', () => {
    expect(issuePassInput.safeParse({ bookingId: 'booking-1' }).success).toBe(true)
    expect(issuePassInput.safeParse({ bookingId: 'booking-1', reissue: true }).success).toBe(true)
    expect(issuePassInput.safeParse({ bookingId: 'booking-1', reissue: false }).success).toBe(false)
    expect(issuePassInput.safeParse({ bookingId: 'booking-1', studentId: 'student-2' }).success).toBe(false)
  })
})
