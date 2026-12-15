import { describe, expect, it } from 'vitest'
import { configuredCommunicationProviders, providerAvailable } from '../apps/api/src/modules/communication/providers.js'
import { isFeatureEnabled, pilotReadiness } from '../apps/api/src/modules/pilot.js'

describe('pilot feature and notification foundations', () => {
  it('uses the most specific hostel and role feature flag', async () => {
    const rows = [
      { scopeKey: 'campus_sync_assistant:*:*', enabled: true },
      { scopeKey: 'campus_sync_assistant:hostel-a:*', enabled: false },
      { scopeKey: 'campus_sync_assistant:hostel-a:STUDENT', enabled: true },
    ]
    const db = { featureFlag: { findMany: async () => rows } } as never
    await expect(isFeatureEnabled(db, 'campus_sync_assistant', { hostelId: 'hostel-a', role: 'STUDENT' })).resolves.toBe(true)
  })

  it('uses a non-delivering dry-run adapter outside production when credentials are absent', async () => {
    const providers = configuredCommunicationProviders({ NODE_ENV: 'test' })
    expect(providers.EMAIL?.name).toBe('dry-run-sandbox')
    expect(providerAvailable('EMAIL', providers)).toBe(false)
    await expect(providers.EMAIL?.send({ deliveryId: 'delivery-test', recipient: 'synthetic@example.invalid', title: 'Test', body: 'Test' })).resolves.toMatchObject({ simulated: true })
  })

  it('does not configure fallback delivery adapters in production', () => {
    expect(configuredCommunicationProviders({ NODE_ENV: 'production' })).toEqual({})
  })

  it('reports exactly the three measured pilot readiness checks', () => {
    expect(pilotReadiness(100, 0, 2)).toMatchObject({ passed: 3, total: 3, ticks: [true, true, true] })
    expect(pilotReadiness(0, 0, 0)).toMatchObject({ passed: 1, total: 3, ticks: [false, true, false] })
  })
})
