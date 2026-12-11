import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Socket } from 'socket.io-client'
import { useQueryClient, type Query } from '@tanstack/react-query'
import type { RealtimeEvent, RealtimeStatus } from '@campussync/shared'
import { restoreSession, useSession } from './api'

const Context = createContext<RealtimeStatus>({ state: 'offline', lastSyncedAt: null })
const channelEvent = 'domain:event'
const recentEventIds = new Map<string, number>()

function queryPath(query: Query, userId: string): string | null {
  const key = query.queryKey
  if (key[0] === 'immersion' && key[1] === userId && typeof key[2] === 'string') return key[2]
  if (key[0] === userId && typeof key[1] === 'string' && key[1].startsWith('/')) return key[1]
  return null
}

function normalizedPath(path: string) { return path.replace(/^\/immersion(?=\/)/, '') }

function invalidateForEvent(queryClient: ReturnType<typeof useQueryClient>, userId: string, event: RealtimeEvent) {
  const adminPrefixes = ['/admin/bookings', '/admin/dashboard', '/admin/overview', '/admin/events', '/admin/arrival', '/admin/capacity']
  const studentExact = ['/student/bookings', '/student/phases', '/student/dashboard']
  const staffPrefixes = ['/staff/arrival', '/staff/arrival-queue', '/staff/dashboard', '/staff/check-in', '/staff/check-out', '/staff/occupancy', '/staff/events', '/operations/staff/checkouts', '/operations/staff/housekeeping']
  void queryClient.invalidateQueries({ predicate: query => {
    const rawPath = queryPath(query, userId)
    if (!rawPath) return false
    const path = normalizedPath(rawPath)
    if (path.startsWith('/student/phases/') && path.includes('/availability') && event.phaseId && path.includes(event.phaseId)) return true
    if (studentExact.some(prefix => path === prefix || path.startsWith(prefix + '?'))) return true
    if (adminPrefixes.some(prefix => path === prefix || path.startsWith(prefix + '/') || path.startsWith(prefix + '?'))) return true
    return staffPrefixes.some(prefix => path === prefix || path.startsWith(prefix + '/') || path.startsWith(prefix + '?'))
  } })
}

export function RealtimeProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const session = useSession(state => state.session)
  const status = useSession(state => state.status)
  const [connection, setConnection] = useState<RealtimeStatus>({ state: 'offline', lastSyncedAt: null })
  const socketRef = useRef<Socket | null>(null)

  useEffect(() => {
    if (status !== 'AUTHENTICATED' || !session) {
      socketRef.current?.disconnect()
      socketRef.current = null
      setConnection({ state: 'offline', lastSyncedAt: null })
      return
    }

    let active = true
    let sessionRefreshInFlight = false
    let socket: Socket | null = null
    setConnection({ state: 'connecting', lastSyncedAt: null })
    const onConnect = () => {
      if (!active) return
      setConnection(previous => ({ ...previous, state: 'connecting' }))
    }
    const onDisconnect = () => active && setConnection(previous => ({ ...previous, state: 'reconnecting' }))
    const onConnectError = async (error: Error) => {
      if (!active) return
      setConnection(previous => ({ ...previous, state: 'reconnecting' }))
      // A transient transport failure (offline browser, server restart, proxy
      // interruption) does not mean the access token expired. Refreshing the
      // HTTP session on every connect_error can clear a valid in-memory session
      // when the API is temporarily unreachable, forcing the user out of the
      // protected portal before Socket.IO can retry.
      if (!/authentication required/i.test(error.message)) return
      if (sessionRefreshInFlight) return
      sessionRefreshInFlight = true
      const currentSocket = socket
      if (currentSocket?.auth && typeof currentSocket.auth === 'object') {
        try {
          const restored = await restoreSession()
          if (active && restored) {
            currentSocket.auth = { token: restored.accessToken }
            if (!currentSocket.connected) currentSocket.connect()
          }
        } finally {
          sessionRefreshInFlight = false
        }
      }
    }
    const onSubscriptionsReady = () => {
      if (!active) return
      // A connection can miss events while disconnected; reconcile active views from PostgreSQL.
      void queryClient.invalidateQueries({ predicate: query => queryPath(query, session.user.id) !== null }).then(() => {
        if (active) setConnection({ state: 'live', lastSyncedAt: new Date().toISOString() })
      })
    }
    const onDomainEvent = (event: RealtimeEvent) => {
      if (!active || !event || typeof event.id !== 'string' || typeof event.type !== 'string') return
      const now = Date.now()
      for (const [id, timestamp] of recentEventIds) if (now - timestamp > 120_000) recentEventIds.delete(id)
      if (recentEventIds.has(event.id)) return
      recentEventIds.set(event.id, now)
      void invalidateForEvent(queryClient, session.user.id, event)
    }
    void import('socket.io-client').then(({ io }) => {
      if (!active) return
      socket = io(window.location.origin, {
        path: '/socket.io',
        autoConnect: false,
        transports: ['websocket', 'polling'],
        auth: { token: session.accessToken },
        reconnection: true,
        reconnectionDelay: 500,
        reconnectionDelayMax: 5000,
        timeout: 8000,
      })
      socketRef.current = socket
      socket.on('connect', onConnect)
      socket.on('disconnect', onDisconnect)
      socket.on('connect_error', onConnectError)
      socket.on('subscriptions:ready', onSubscriptionsReady)
      socket.on(channelEvent, onDomainEvent)
      socket.connect()
    }).catch(() => {
      if (active) setConnection({ state: 'offline', lastSyncedAt: null })
    })

    return () => {
      active = false
      if (!socket) return
      socket.off('connect', onConnect)
      socket.off('disconnect', onDisconnect)
      socket.off('connect_error', onConnectError)
      socket.off('subscriptions:ready', onSubscriptionsReady)
      socket.off(channelEvent, onDomainEvent)
      socket.disconnect()
      if (socketRef.current === socket) socketRef.current = null
    }
  }, [queryClient, session?.accessToken, session?.user.id, status])

  const value = useMemo(() => connection, [connection])
  return <Context.Provider value={value}>{children}</Context.Provider>
}

export function useRealtimeStatus() { return useContext(Context) }

export function RealtimeConnectionBadge() {
  const { state } = useRealtimeStatus()
  const labels = { live: 'Live updates', connecting: 'Connecting', reconnecting: 'Updates delayed', offline: 'Offline' } as const
  const colors = { live: 'bg-emerald-50 text-emerald-700', connecting: 'bg-slate-100 text-slate-600', reconnecting: 'bg-amber-50 text-amber-800', offline: 'bg-slate-100 text-slate-600' } as const
  return <span role="status" className={'inline-flex min-h-8 items-center gap-2 rounded-full px-3 text-xs font-medium ' + colors[state]}>
    <span aria-hidden="true" className={'size-1.5 rounded-full ' + (state === 'live' ? 'bg-emerald-600' : state === 'reconnecting' ? 'bg-amber-600' : 'bg-slate-400')} />
    {labels[state]}
  </span>
}
