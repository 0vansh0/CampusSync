import { useState } from 'react'
import { Download, ShieldAlert } from 'lucide-react'
import { authorized } from '@/services/api'

function decodeKey(value: string) {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)
  return Uint8Array.from(atob(padded), character => character.charCodeAt(0))
}

export function StudentPrivacyControls() {
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  async function exportData() {
    setBusy(true); setMessage('')
    try {
      const blob = await authorized<Blob>('/student/privacy/export', {}, true)
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'campussync-my-data.json'; anchor.click(); window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
      setMessage('Your data export has downloaded.')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The export is unavailable.') }
    finally { setBusy(false) }
  }
  async function requestDeletion() {
    if (!window.confirm('Submit a request for an administrator to review account deletion? No account data is deleted by this request.')) return
    setBusy(true); setMessage('')
    try {
      const result = await authorized<{ status: string }>('/student/privacy/delete-request', { method: 'POST', body: '{}' })
      setMessage(`Request recorded: ${result.status}. An administrator must review it.`)
    } catch (error) { setMessage(error instanceof Error ? error.message : 'The request could not be saved.') }
    finally { setBusy(false) }
  }
  return <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" aria-labelledby="privacy-controls-title">
    <div className="flex items-center gap-2"><ShieldAlert size={18} aria-hidden="true"/><h2 id="privacy-controls-title" className="font-semibold">Privacy controls</h2></div>
    <p className="mt-2 text-sm text-slate-600">Download a copy of your account data or submit a deletion request for administrator review. A request does not immediately delete records needed for booking and audit integrity.</p>
    <div className="mt-4 flex flex-wrap gap-2"><button type="button" disabled={busy} onClick={() => void exportData()} className="inline-flex min-h-10 items-center gap-2 rounded-full border border-slate-300 px-4 text-sm font-medium hover:bg-slate-50 disabled:opacity-50"><Download size={15}/>Download my data (JSON)</button><button type="button" disabled={busy} onClick={() => void requestDeletion()} className="min-h-10 rounded-full border border-rose-200 px-4 text-sm font-medium text-rose-800 hover:bg-rose-50 disabled:opacity-50">Request account deletion review</button></div>
    {message && <p role="status" className="mt-3 text-sm text-slate-700">{message}</p>}
  </section>
}

export async function subscribeToBrowserPush() {
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) throw new Error('This browser does not support push notifications.')
  const result = await authorized<{ publicKey: string | null }>('/communication/push-key')
  if (!result.publicKey) throw new Error('Browser push is not configured for this service.')
  const permission = await Notification.requestPermission()
  if (permission !== 'granted') throw new Error('Browser notification permission was not granted.')
  const registration = await navigator.serviceWorker.ready
  const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeKey(result.publicKey) })
  await authorized('/communication/push-subscription', { method: 'PUT', body: JSON.stringify(subscription.toJSON()) })
}

export async function unsubscribeFromBrowserPush() {
  if ('serviceWorker' in navigator) {
    const registration = await navigator.serviceWorker.getRegistration()
    const subscription = await registration?.pushManager.getSubscription()
    if (subscription) await subscription.unsubscribe()
  }
  await authorized('/communication/preferences', { method: 'PATCH', body: JSON.stringify({ push: false }) })
}
