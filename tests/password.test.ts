import { describe, expect, it } from 'vitest'
import { hashPassword, verifyPassword } from '../apps/api/src/services/password'
import { loginSchema } from '@campussync/validation'

describe('authentication primitives', () => {
  it('salts identical passwords independently and verifies the right password', async () => {
    const first = await hashPassword('test-only password')
    const second = await hashPassword('test-only password')
    expect(first).not.toBe(second)
    expect(await verifyPassword('test-only password', first)).toBe(true)
    expect(await verifyPassword('incorrect password', first)).toBe(false)
    expect(await verifyPassword('test-only password', 'malformed')).toBe(false)
  })

  it('normalizes email and rejects role injection and oversized passwords', () => {
    expect(loginSchema.parse({ email: ' STUDENT@example.test ', password: 'secret' }).email).toBe('student@example.test')
    expect(loginSchema.safeParse({ email: 'test@example.test', password: 'secret', role: 'ADMIN' }).success).toBe(false)
    expect(loginSchema.safeParse({ email: 'test@example.test', password: 'a'.repeat(129) }).success).toBe(false)
  })
})
