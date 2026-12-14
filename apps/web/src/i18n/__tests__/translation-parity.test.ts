import { describe, expect, it } from 'vitest'
import { resources } from '../resources'

function flattened(value: unknown, prefix = ''): string[] {
  if (typeof value === 'string') return [prefix]
  if (!value || typeof value !== 'object' || Array.isArray(value)) return []
  return Object.entries(value).flatMap(([key, child]) => flattened(child, prefix ? `${prefix}.${key}` : key))
}

function atPath(value: unknown, path: string): unknown {
  return path.split('.').reduce<unknown>((current, key) => current && typeof current === 'object' ? (current as Record<string, unknown>)[key] : undefined, value)
}

describe('English and Hindi translation parity', () => {
  it('keeps every English key present and non-empty in Hindi', () => {
    const english = flattened(resources.en.translation)
    const hindi = resources.hi.translation
    const missing = english.filter(key => typeof atPath(hindi, key) !== 'string' || !(atPath(hindi, key) as string).trim())
    expect(missing, `Missing or empty Hindi translation keys: ${missing.join(', ')}`).toEqual([])
  })
})
