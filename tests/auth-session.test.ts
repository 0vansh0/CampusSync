import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Session } from '@campussync/shared'
import { canRetryAuthorizedRequest, restoreSession, useSession } from '../apps/web/src/services/api'

const makeSession = () => ({ accessToken: 'access-token', user: { id: 'user-1', name: 'Demo User', email: 'user@example.test', role: 'STUDENT', isDemo: true } }) as unknown as Session
const response = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => vi.unstubAllGlobals())

describe('request isolation across account changes', () => {
  it('allows refresh retry only for the same account (or an originally anonymous request)', () => {
    expect(canRetryAuthorizedRequest('user-1', 'user-1')).toBe(true)
    expect(canRetryAuthorizedRequest('user-1', 'user-2')).toBe(false)
    expect(canRetryAuthorizedRequest('user-1', null)).toBe(false)
    expect(canRetryAuthorizedRequest(null, 'user-2')).toBe(true)
    expect(canRetryAuthorizedRequest(null, null)).toBe(false)
  })
})

describe('session restoration states', () => {
  it('treats a missing or rejected refresh cookie as unauthenticated', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(401, { error: { code: 'UNAUTHENTICATED', message: 'Please sign in.' } })))
    expect(await restoreSession()).toBeNull()
    expect(useSession.getState().status).toBe('UNAUTHENTICATED')
    expect(useSession.getState().session).toBeNull()
  })

  it('restores a valid session and marks the store authenticated', async () => {
    const session = makeSession()
    vi.stubGlobal('fetch', vi.fn(async () => response(200, session)))
    await expect(restoreSession()).resolves.toEqual(session)
    expect(useSession.getState().status).toBe('AUTHENTICATED')
  })

  it('keeps service failures recoverable instead of rejecting restoration', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => response(503, { error: { code: 'DATABASE_UNAVAILABLE', message: 'Unavailable' } })))
    expect(await restoreSession()).toBeNull()
    expect(useSession.getState().status).toBe('SERVICE_UNAVAILABLE')
    expect(useSession.getState().statusMessage).toMatch(/temporarily unavailable/i)
  })

  it('maps network failures to a recoverable service state', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('fetch failed') }))
    expect(await restoreSession()).toBeNull()
    expect(useSession.getState().status).toBe('SERVICE_UNAVAILABLE')
  })

  it('deduplicates concurrent refresh attempts in this tab', async () => {
    const session = makeSession()
    const fetchMock = vi.fn(async () => response(200, session))
    vi.stubGlobal('fetch', fetchMock)
    const result = await Promise.all([restoreSession(), restoreSession(), restoreSession()])
    expect(result).toEqual([session, session, session])
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
