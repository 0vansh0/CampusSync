import { describe, expect, it, beforeEach } from 'vitest'
import { resetWorkerHealthForTests, workerAttempt, workerFailed, workerHealthSnapshot, workerSucceeded } from '../apps/api/src/modules/worker-health.js'

describe('worker health snapshots', () => {
  beforeEach(() => resetWorkerHealthForTests())

  it('starts unknown, records successes, and marks stale heartbeats', () => {
    const start = new Date('2026-12-09T10:00:00Z')
    expect(workerHealthSnapshot(start)[0].state).toBe('UNKNOWN')
    workerAttempt('realtime-outbox', start)
    workerSucceeded('realtime-outbox', start)
    expect(workerHealthSnapshot(new Date(start.getTime() + 1000))[2].state).toBe('OPERATIONAL')
    expect(workerHealthSnapshot(new Date(start.getTime() + 46_000))[2].state).toBe('STALE')
  })

  it('records only a bounded failure code', () => {
    workerFailed('communication-dispatcher', 'ProviderError')
    const worker = workerHealthSnapshot().find(item => item.name === 'communication-dispatcher')!
    expect(worker.state).toBe('DEGRADED')
    expect(worker.lastFailure).toBe('ProviderError')
  })
})
