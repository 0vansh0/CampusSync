import type { Session } from '@campussync/shared'
import { create } from 'zustand'
import { clearOfflinePassOwnerHint, clearOfflinePassesForOwner } from './offline-pass-vault'

export type AuthStatus = 'INITIALIZING' | 'AUTHENTICATED' | 'UNAUTHENTICATED' | 'SERVICE_UNAVAILABLE'
const localLogoutKey = 'campussync.local-logout'
const authChannelName = 'campussync-auth-state'

export type AuthTabMessage = { type: 'logout' | 'session-changed' }
export function publishAuthTabMessage(message: AuthTabMessage) {
  if (typeof window === 'undefined') return
  try {
    if ('BroadcastChannel' in window) {
      const channel = new BroadcastChannel(authChannelName)
      channel.postMessage(message)
      channel.close()
      return
    }
  } catch { /* Fall back to a storage event where BroadcastChannel is unavailable. */ }
  try {
    localStorage.setItem('campussync.auth-event', JSON.stringify({ ...message, nonce: crypto.randomUUID() }))
    localStorage.removeItem('campussync.auth-event')
  } catch { /* Cross-tab notification is best effort; server authorization remains authoritative. */ }
}

export function isLocallyLoggedOut() {
  try { return typeof localStorage !== 'undefined' && localStorage.getItem(localLogoutKey) === '1' }
  catch { return false }
}

export function canRetryAuthorizedRequest(originalUserId: string | null, restoredUserId: string | null) {
  return restoredUserId !== null && (originalUserId === null || originalUserId === restoredUserId)
}

export const useSession = create<{
  session: Session | null
  status: AuthStatus
  statusMessage: string | null
  setSession: (session: Session | null) => void
  setAuthStatus: (status: AuthStatus, message?: string | null) => void
}>(set => ({
  session: null,
  status: 'INITIALIZING',
  statusMessage: null,
  setSession: session => set({ session, status: session ? 'AUTHENTICATED' : 'UNAUTHENTICATED', statusMessage: null }),
  setAuthStatus: (status, statusMessage = null) => set({ status, statusMessage }),
}))

export class RequestError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

async function request<T>(path: string, init: RequestInit = {}, token?: string, download = false): Promise<T> {
  const headers = new Headers(init.headers)
  if (init.body && !headers.has('Content-Type') && !(typeof FormData !== 'undefined' && init.body instanceof FormData)) headers.set('Content-Type', 'application/json')
  if (init.method === 'POST') headers.set('X-Campus-Request', '1')
  if (token) headers.set('Authorization', 'Bearer ' + token)
  let response: Response
  try {
    const timeout = AbortSignal.timeout(15_000)
    const signal = init.signal ? AbortSignal.any([init.signal, timeout]) : timeout
    response = await fetch('/api' + path, { ...init, signal, headers, credentials: 'same-origin' })
  } catch (error) {
    if (init.signal?.aborted) throw error
    throw new RequestError(503, 'API_UNAVAILABLE', 'CampusSync could not reach its service. Check your connection and try again.')
  }
  if (response.status >= 500 && path !== '/pilot/telemetry') reportPilotClientError(token)
  if (response.status === 204) return undefined as T
  if (response.ok && download) return await response.blob() as T
  const data = await response.json().catch(() => null)
  if (!response.ok || data === null) {
    throw new RequestError(response.status, data?.error?.code ?? 'SERVICE_UNAVAILABLE', data?.error?.message ?? 'CampusSync could not reach the service.')
  }
  return data as T
}

let lastPilotErrorAt = 0
export function reportPilotClientError(token = useSession.getState().session?.accessToken) {
  const now = Date.now()
  if (!token || now - lastPilotErrorAt < 1_000) return
  lastPilotErrorAt = now
  void fetch('/api/pilot/telemetry', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Campus-Request': '1', Authorization: `Bearer ${token}` }, body: JSON.stringify({ kind: 'client_error' }) }).catch(() => undefined)
}

async function withAuthLock<T>(operation: () => Promise<T>): Promise<T> {
  return typeof navigator !== 'undefined' && navigator.locks ? await navigator.locks.request('campussync-session', operation) : operation()
}

let refreshing: Promise<Session | null> | undefined
export function restoreSession(): Promise<Session | null> {
  if (!refreshing) {
    useSession.getState().setAuthStatus('INITIALIZING')
    const refresh = async () => {
      if (isLocallyLoggedOut()) {
        useSession.getState().setSession(null)
        return null
      }
      const previousUserId = useSession.getState().session?.user.id
      try {
        const session = await request<Session>('/auth/refresh', { method: 'POST' })
        if (previousUserId && previousUserId !== session.user.id) {
          try { localStorage.setItem(localLogoutKey, '1') } catch { /* Ignore unavailable local storage. */ }
          publishAuthTabMessage({ type: 'session-changed' })
        }
        try { localStorage.removeItem(localLogoutKey) } catch { /* Ignore unavailable local storage. */ }
        useSession.getState().setSession(session)
        return session
      } catch (error) {
        useSession.getState().setSession(null)
        if (error instanceof RequestError && error.status === 401) {
          if (previousUserId) {
            try { localStorage.setItem(localLogoutKey, '1') } catch { /* Ignore unavailable local storage. */ }
            publishAuthTabMessage({ type: 'logout' })
          }
          return null
        }
        const message = error instanceof RequestError && error.status >= 500
          ? 'CampusSync is temporarily unavailable. You can still use public pages or retry the connection.'
          : 'CampusSync could not connect to the sign-in service. Check your connection and try again.'
        if (import.meta.env.DEV) console.warn('Session restoration failed', error instanceof RequestError ? { status: error.status, code: error.code } : { name: error instanceof Error ? error.name : 'UnknownError' })
        useSession.getState().setAuthStatus('SERVICE_UNAVAILABLE', message)
        return null
      }
    }
    refreshing = withAuthLock(refresh).catch(error => {
      useSession.getState().setSession(null)
      const message = 'CampusSync could not verify your session because the sign-in service is unavailable.'
      if (import.meta.env.DEV) console.warn('Session restoration lock failed', error instanceof Error ? error.name : 'UnknownError')
      useSession.getState().setAuthStatus('SERVICE_UNAVAILABLE', message)
      return null
    })
      .finally(() => { refreshing = undefined })
  }
  return refreshing
}

export function getData<T>(path: string, signal: AbortSignal) {
  return authorized<T>(path, { signal })
}

export async function authorized<T>(path: string, init: RequestInit = {}, download = false) {
  const session = useSession.getState().session
  try {
    return await request<T>(path, init, session?.accessToken, download)
  } catch (error) {
    if (!(error instanceof RequestError) || error.status !== 401) throw error
    const current = useSession.getState().session
    const updated = current && current.accessToken !== session?.accessToken ? current : await restoreSession()
    // Never retry an old account's request under a newly restored account.
    if (!updated || !canRetryAuthorizedRequest(session?.user.id ?? null, updated.user.id)) throw error
    return request<T>(path, init, updated.accessToken, download)
  }
}

export function login(input: { email: string; password: string }) {
  return withAuthLock(async () => {
    const session = await request<Session>('/auth/login', { method: 'POST', body: JSON.stringify(input) })
    try { localStorage.removeItem(localLogoutKey) } catch { /* Ignore unavailable local storage. */ }
    publishAuthTabMessage({ type: 'session-changed' })
    return session
  })
}

export async function logout() {
  const currentUserId = useSession.getState().session?.user.id
  const wasAuthenticated = !!currentUserId
  return withAuthLock(async () => {
    try { localStorage.setItem(localLogoutKey, '1') } catch { /* Ignore unavailable local storage. */ }
    clearOfflinePassOwnerHint()
    if (currentUserId) void clearOfflinePassesForOwner(currentUserId).catch(() => undefined)
    useSession.getState().setSession(null)
    if (wasAuthenticated) publishAuthTabMessage({ type: 'logout' })
    try { await request<void>('/auth/logout', { method: 'POST' }) }
    catch (error) { throw error }
  })
}

