import { describe, expect, it, vi } from 'vitest'
import { assertHostelAccommodationCategory, normalizeAccommodationCategory, requireAccommodationCategory } from '../apps/api/src/modules/immersion/accommodation-eligibility.js'
import { phaseInventoryPreview } from '../apps/api/src/modules/immersion/phase-inventory.js'

describe('mandatory accommodation category checks', () => {
  it('normalizes only explicit MEN and WOMEN values', () => {
    expect(normalizeAccommodationCategory(' women ')).toBe('WOMEN')
    expect(normalizeAccommodationCategory('Men')).toBe('MEN')
    expect(normalizeAccommodationCategory('Unspecified')).toBeNull()
    expect(() => requireAccommodationCategory('')).toThrow(/missing or unverified/i)
  })

  it('rejects direct hostel identifier requests for an incompatible category', async () => {
    const db = { $queryRaw: vi.fn().mockResolvedValue([]), hostel: { findUnique: vi.fn().mockResolvedValue({ id: 'h-women', audience: 'Women' }) } }
    await expect(assertHostelAccommodationCategory(db as never, 'h-women', 'MEN')).rejects.toThrow(/not eligible/i)
    await expect(assertHostelAccommodationCategory(db as never, 'h-women', 'WOMEN')).resolves.toMatchObject({ expected: 'WOMEN', actual: 'WOMEN' })
  })

  it('rejects mismatched or unclassified hostels in canonical phase inventory validation', async () => {
    const db = {
      immersionPhase: { findUnique: vi.fn().mockResolvedValue({ id: 'phase-1', eventId: 'event-1', accommodationStart: new Date('2026-12-10T08:30:00Z'), accommodationEnd: new Date('2026-12-19T04:30:00Z') }) },
      $queryRaw: vi.fn().mockResolvedValue([
        { bedId: 'bed-women', category: 'WOMEN', conflict: null },
        { bedId: 'bed-unknown', category: 'Unspecified', conflict: null },
      ]),
    }
    const result = await phaseInventoryPreview(db as never, 'phase-1', { beds: [
      { bedId: 'bed-women', category: 'MEN' }, { bedId: 'bed-unknown', category: 'WOMEN' },
    ] })
    expect(result.valid).toBe(0)
    expect(result.conflicts.map(item => item.conflict)).toEqual([
      'Bed belongs to a hostel with an incompatible accommodation category.',
      'Hostel has no verified accommodation category.',
    ])
  })
})
