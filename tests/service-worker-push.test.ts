import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { describe, expect, it, vi } from 'vitest'

type WorkerEvent = {
  data?: { json: () => unknown } | null
  notification?: { data?: { path?: unknown }; close: () => void }
  waitUntil: (promise: Promise<unknown>) => void
}

function workerHarness() {
  const listeners = new Map<string, (event: WorkerEvent) => void>()
  const showNotification = vi.fn(async () => undefined)
  const openWindow = vi.fn(async (url: string) => ({ url, focus: async () => undefined }))
  const self = {
    location: { origin: 'https://campussync.test' },
    addEventListener: (name: string, listener: (event: WorkerEvent) => void) => listeners.set(name, listener),
    registration: { showNotification },
    clients: { matchAll: async () => [], openWindow },
  }
  const source = readFileSync(new URL('../apps/web/public/sw.js', import.meta.url), 'utf8')
  runInNewContext(source, { self, caches: { keys: async () => [], open: async () => ({ addAll: async () => undefined }) }, URL, Response: { error: () => ({}) } })
  return { listeners, showNotification, openWindow }
}

describe('service worker push handling', () => {
  it('shows bounded non-sensitive notification fields and rejects external navigation', async () => {
    const { listeners, showNotification } = workerHarness()
    let completed: Promise<unknown> | undefined
    listeners.get('push')!({ data: { json: () => ({ title: 'Update', body: 'A new notice', path: 'https://attacker.test/steal' }) }, waitUntil: (promise: Promise<unknown>) => { completed = promise } })
    await completed
    expect(showNotification).toHaveBeenCalledWith('Update', expect.objectContaining({ body: 'A new notice', data: { path: '/' } }))
  })

  it('opens only a same-origin application route on notification click', async () => {
    const { listeners, openWindow } = workerHarness()
    let completed: Promise<unknown> | undefined
    listeners.get('notificationclick')!({ notification: { data: { path: '/student/stay/pass' }, close: vi.fn() }, waitUntil: (promise: Promise<unknown>) => { completed = promise } })
    await completed
    expect(openWindow).toHaveBeenCalledWith('https://campussync.test/student/stay/pass')
  })
})
