import { useEffect, useRef } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { restoreSession, useSession, type AuthTabMessage } from './api'
import { clearOfflinePassOwnerHint, clearOfflinePassesForOwner } from './offline-pass-vault'

const channelName = 'campussync-auth-state'

function clearUnownedLegacyPreferences() {
  try {
    localStorage.removeItem('campussync_student_prefs_v1')
    localStorage.removeItem('campussync_admin_prefs_v1')
  } catch { /* Best-effort cleanup when browser storage is disabled. */ }
}

/** Clears in-memory private data and synchronizes session transitions across tabs. */
export function AuthIsolation() {
  const queryClient = useQueryClient()
  const session = useSession(state => state.session)
  const previousUserId = useRef(session?.user.id ?? null)

  useEffect(() => {
    const clearPrivateState = () => {
      clearUnownedLegacyPreferences()
      void queryClient.cancelQueries().finally(() => queryClient.clear())
    }
    const handleMessage = (raw: unknown) => {
      if (!raw || typeof raw !== 'object' || !('type' in raw)) return
      const message = raw as AuthTabMessage
      if (message.type === 'logout') {
        try { localStorage.setItem('campussync.local-logout', '1') } catch { /* Storage may be disabled. */ }
        useSession.getState().setSession(null)
        clearPrivateState()
      } else if (message.type === 'session-changed') {
        clearPrivateState()
        useSession.getState().setSession(null)
        useSession.getState().setAuthStatus('INITIALIZING')
        void restoreSession()
      }
    }

    let channel: BroadcastChannel | null = null
    try {
      if ('BroadcastChannel' in window) {
        channel = new BroadcastChannel(channelName)
        channel.addEventListener('message', event => handleMessage(event.data))
      }
    } catch { channel = null }
    const onStorage = (event: StorageEvent) => {
      if (event.key !== 'campussync.auth-event' || !event.newValue) return
      try { handleMessage(JSON.parse(event.newValue)) } catch { /* Ignore malformed cross-tab signals. */ }
    }
    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        clearPrivateState()
        void restoreSession()
      }
    }
    window.addEventListener('storage', onStorage)
    window.addEventListener('pageshow', onPageShow)
    return () => {
      channel?.close()
      window.removeEventListener('storage', onStorage)
      window.removeEventListener('pageshow', onPageShow)
    }
  }, [queryClient])

  useEffect(() => {
    const currentUserId = session?.user.id ?? null
    if (previousUserId.current && previousUserId.current !== currentUserId) {
      clearOfflinePassOwnerHint()
      void clearOfflinePassesForOwner(previousUserId.current).catch(() => undefined)
      clearUnownedLegacyPreferences()
      void queryClient.cancelQueries().finally(() => queryClient.clear())
    }
    previousUserId.current = currentUserId
  }, [queryClient, session?.user.id])

  return null
}
