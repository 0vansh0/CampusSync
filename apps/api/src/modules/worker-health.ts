export type WorkerName = 'immersion-scheduler' | 'communication-dispatcher' | 'realtime-outbox'
export type WorkerState = 'UNKNOWN' | 'OPERATIONAL' | 'DEGRADED' | 'STALE'
type WorkerSnapshot = { name: WorkerName; state: WorkerState; lastAttemptAt: string | null; lastSuccessAt: string | null; lastFailure: string | null }

const workers = new Map<WorkerName, WorkerSnapshot>([
  ['immersion-scheduler', { name: 'immersion-scheduler', state: 'UNKNOWN', lastAttemptAt: null, lastSuccessAt: null, lastFailure: null }],
  ['communication-dispatcher', { name: 'communication-dispatcher', state: 'UNKNOWN', lastAttemptAt: null, lastSuccessAt: null, lastFailure: null }],
  ['realtime-outbox', { name: 'realtime-outbox', state: 'UNKNOWN', lastAttemptAt: null, lastSuccessAt: null, lastFailure: null }],
])

export function workerAttempt(name: WorkerName, now = new Date()) {
  const current = workers.get(name)!
  workers.set(name, { ...current, lastAttemptAt: now.toISOString() })
}

export function workerSucceeded(name: WorkerName, now = new Date()) {
  workers.set(name, { name, state: 'OPERATIONAL', lastAttemptAt: now.toISOString(), lastSuccessAt: now.toISOString(), lastFailure: null })
}

export function workerFailed(name: WorkerName, code: string, now = new Date()) {
  const current = workers.get(name)!
  workers.set(name, { ...current, state: 'DEGRADED', lastAttemptAt: now.toISOString(), lastFailure: code.slice(0, 64) })
}

export function workerHealthSnapshot(now = new Date(), staleAfterMs = 45_000) {
  return [...workers.values()].map(worker => {
    const lastAttempt = worker.lastAttemptAt ? Date.parse(worker.lastAttemptAt) : NaN
    return { ...worker, state: worker.state !== 'UNKNOWN' && now.getTime() - lastAttempt > staleAfterMs ? 'STALE' as const : worker.state }
  })
}

export function resetWorkerHealthForTests() {
  for (const name of workers.keys()) workers.set(name, { name, state: 'UNKNOWN', lastAttemptAt: null, lastSuccessAt: null, lastFailure: null })
}
