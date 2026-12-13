import { AsyncLocalStorage } from 'node:async_hooks'
import { randomUUID } from 'node:crypto'

type RequestContext = { requestId: string }
type LogFields = Record<string, unknown>

const context = new AsyncLocalStorage<RequestContext>()
const secretKey = /(authorization|cookie|token|password|secret|credential|api.?key|database.?url|qr|pass|prompt|message|email|phone|registration|student|attachment|body)/i
const maxString = 240

function safeText(value: string) {
  return value.replace(/[\r\n\u0000-\u001f\u007f]/g, ' ').slice(0, maxString)
}

function clean(value: unknown, key = '', depth = 0): unknown {
  if (secretKey.test(key)) return '[REDACTED]'
  if (depth > 4) return '[TRUNCATED]'
  if (typeof value === 'string') return safeText(value)
  if (value instanceof Error) return { name: safeText(value.name), category: errorCategory(value) }
  if (Array.isArray(value)) return value.slice(0, 20).map(item => clean(item, key, depth + 1))
  if (value && typeof value === 'object') {
    const output: Record<string, unknown> = {}
    for (const [childKey, child] of Object.entries(value).slice(0, 40)) output[childKey] = clean(child, childKey, depth + 1)
    return output
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : null
  if (typeof value === 'boolean' || value === null || value === undefined) return value
  return safeText(String(value))
}

export function errorCategory(error: unknown) {
  if (error && typeof error === 'object' && 'name' in error && typeof error.name === 'string') return safeText(error.name)
  return 'UnknownError'
}

export function withRequestContext<T>(requestId: string, callback: () => T) {
  return context.run({ requestId }, callback)
}

export function currentRequestId() { return context.getStore()?.requestId }

export function requestIdFromHeader(value: unknown) {
  if (typeof value === 'string' && /^[a-zA-Z0-9._:-]{1,80}$/.test(value)) return value
  return randomUUID()
}

export function log(level: 'info' | 'warn' | 'error', event: string, fields: LogFields = {}) {
  const configured = process.env.LOG_LEVEL === 'error' ? 2 : process.env.LOG_LEVEL === 'warn' ? 1 : 0
  const rank = level === 'error' ? 2 : level === 'warn' ? 1 : 0
  if (rank < configured) return
  const record = {
    timestamp: new Date().toISOString(), level, environment: process.env.NODE_ENV ?? 'development',
    service: process.env.SERVICE_NAME ?? 'campussync-api', event: safeText(event),
    ...(currentRequestId() ? { requestId: currentRequestId() } : {}),
    ...clean(fields) as Record<string, unknown>,
  }
  const line = JSON.stringify(record)
  if (level === 'error') console.error(line)
  else if (level === 'warn') console.warn(line)
  else console.log(line)
}

