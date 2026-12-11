export type OfflinePass = {
  key: string
  userId: string
  instituteId: string
  bookingId: string
  passId: string
  version: number
  status: string
  reference: string | null
  qrDataUrl: string
  hostel: string
  room: string
  bed: string
  phase: string
  startsAt: string
  endsAt: string
  savedAt: string
  expiresAt: string
}

const DB_NAME = 'campussync-offline-passes-v1'
const STORE = 'passes'
const DB_VERSION = 1
export const OFFLINE_PASS_OWNER_HINT_KEY = 'campussync.offline-pass-owner-v1'

export function setOfflinePassOwnerHint(userId: string, instituteId: string) {
  try { sessionStorage.setItem(OFFLINE_PASS_OWNER_HINT_KEY, JSON.stringify({ userId, instituteId })) } catch { /* Offline display remains unavailable if tab storage is blocked. */ }
}

export function clearOfflinePassOwnerHint() {
  try { sessionStorage.removeItem(OFFLINE_PASS_OWNER_HINT_KEY) } catch { /* Best effort; the pass data is also cleared by owner. */ }
}

function openVault() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      const store = db.objectStoreNames.contains(STORE)
        ? request.transaction!.objectStore(STORE)
        : db.createObjectStore(STORE, { keyPath: 'key' })
      if (!store.indexNames.contains('byOwner')) store.createIndex('byOwner', ['userId', 'instituteId'])
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error('Offline pass storage is unavailable.'))
  })
}

export async function saveOfflinePass(pass: OfflinePass) {
  if (!pass.userId || !pass.instituteId || !pass.bookingId || !pass.passId || !pass.qrDataUrl.startsWith('data:image/')) {
    throw new Error('The verified pass is incomplete and cannot be saved.')
  }
  const db = await openVault()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).put(pass)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function readOfflinePass(userId: string, instituteId: string | null, bookingId: string): Promise<OfflinePass | null> {
  const db = await openVault()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const request = store.getAll()
      let result: OfflinePass | null = null
      request.onsuccess = () => {
        const value = (request.result as OfflinePass[]).find(item => item.userId === userId && item.bookingId === bookingId && (!instituteId || item.instituteId === instituteId))
        // Keep an expired snapshot long enough for the UI to explain why it
        // cannot be used. Online owner reconciliation removes expired copies.
        if (value) result = value
      }
      request.onerror = () => reject(request.error)
      tx.oncomplete = () => resolve(result)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function listOfflinePassesForOwner(userId: string): Promise<OfflinePass[]> {
  const db = await openVault()
  try {
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const request = store.index('byOwner').getAll(IDBKeyRange.bound([userId, ''], [userId, '\uffff']))
      let items: OfflinePass[] = []
      request.onsuccess = () => {
        const now = Date.now()
        items = (request.result as OfflinePass[]).filter(item => {
          if (Date.parse(item.expiresAt) > now) return true
          store.delete(item.key)
          return false
        })
      }
      request.onerror = () => reject(request.error)
      tx.oncomplete = () => resolve(items)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function removeOfflinePass(userId: string, instituteId: string, bookingId: string) {
  const db = await openVault()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      tx.objectStore(STORE).delete(`${userId}:${instituteId}:${bookingId}`)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}

export async function clearOfflinePassesForOwner(userId: string) {
  const db = await openVault()
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite')
      const store = tx.objectStore(STORE)
      const request = store.openCursor()
      request.onsuccess = () => {
        const cursor = request.result
        if (!cursor) return
        if ((cursor.value as OfflinePass).userId === userId) cursor.delete()
        cursor.continue()
      }
      request.onerror = () => reject(request.error)
      tx.oncomplete = () => resolve()
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally { db.close() }
}
