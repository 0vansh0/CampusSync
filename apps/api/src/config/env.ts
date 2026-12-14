import { z } from 'zod'
import { readFileSync } from 'node:fs'

const origin = z.string().url().refine(value => {
  try {
    const url = new URL(value)
    return ['http:', 'https:'].includes(url.protocol) && url.origin === value
  } catch {
    return false
  }
}, 'Use a complete origin without a trailing slash')

const config = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).default('127.0.0.1'),
  BACKGROUND_PROCESSING_MODE: z.enum(['embedded', 'external']).default('embedded'),
  APP_ORIGIN: origin,
  DATABASE_URL: z.string().url().refine(value => /^postgres(?:ql)?:\/\//.test(value), 'Use a PostgreSQL URL'),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  REQUIRE_BACKGROUND_WORKER: z.enum(['true', 'false']).default('false').transform(value => value === 'true'),
  LOG_LEVEL: z.enum(['info', 'warn', 'error']).default('info'),
  OBSERVABILITY_OUTBOX_AGE_WARN_SECONDS: z.coerce.number().int().min(30).max(86_400).default(300),
  OBSERVABILITY_API_ERROR_RATIO_WARN: z.coerce.number().min(0.01).max(1).default(0.05),
  OBSERVABILITY_API_RSS_WARN_MB: z.coerce.number().int().min(0).max(1_048_576).default(0),
  OBSERVABILITY_EVENT_LOOP_P95_WARN_MS: z.coerce.number().min(0).max(60_000).default(0),
  PILOT_TELEMETRY_RETENTION_DAYS: z.coerce.number().int().min(30).max(3650).default(90),
  REALTIME_REDIS_URL: z.string().url().optional(),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && !value.APP_ORIGIN.startsWith('https://')) {
    context.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'Production requires HTTPS' })
  }
  if (value.NODE_ENV === 'production' && value.HOST === '127.0.0.1') {
    context.addIssue({ code: 'custom', path: ['HOST'], message: 'Production containers must bind to their service interface.' })
  }
  if (value.NODE_ENV === 'production' && value.BACKGROUND_PROCESSING_MODE !== 'external') {
    context.addIssue({ code: 'custom', path: ['BACKGROUND_PROCESSING_MODE'], message: 'Production requires the independent background worker.' })
  }
})

export type Config = z.infer<typeof config>

const workerConfig = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  DATABASE_URL: z.string().url().refine(value => /^postgres(?:ql)?:\/\//.test(value), 'Use a PostgreSQL URL'),
  BACKGROUND_PROCESSING_MODE: z.enum(['embedded', 'external']).default('embedded'),
  WORKER_HEALTH_PORT: z.coerce.number().int().min(1).max(65535).default(3002),
  LOG_LEVEL: z.enum(['info', 'warn', 'error']).default('info'),
  PILOT_TELEMETRY_RETENTION_DAYS: z.coerce.number().int().min(30).max(3650).default(90),
})
export type WorkerConfig = z.infer<typeof workerConfig>

function loadFileBackedSecret(name: 'DATABASE_URL' | 'ACCESS_TOKEN_SECRET' | 'REALTIME_REDIS_URL') {
  const file = process.env[`${name}_FILE`]
  const direct = process.env[name]
  if (file && direct) throw new Error(`Invalid configuration: choose ${name} or ${name}_FILE, not both`)
  if (!file) return
  try {
    const value = readFileSync(file, 'utf8').trim()
    if (!value) throw new Error('empty')
    process.env[name] = value
  } catch {
    throw new Error(`Invalid configuration: ${name}_FILE`)
  }
}

export function readConfig() {
  loadFileBackedSecret('DATABASE_URL')
  loadFileBackedSecret('ACCESS_TOKEN_SECRET')
  loadFileBackedSecret('REALTIME_REDIS_URL')
  const result = config.safeParse(process.env)
  if (!result.success) {
    throw new Error('Invalid configuration: ' + result.error.issues.map(issue => issue.path.join('.')).join(', '))
  }
  return result.data
}

export function readWorkerConfig(): WorkerConfig {
  loadFileBackedSecret('DATABASE_URL')
  const result = workerConfig.safeParse(process.env)
  if (!result.success) throw new Error('Invalid worker configuration: ' + result.error.issues.map(issue => issue.path.join('.')).join(', '))
  if (result.data.NODE_ENV === 'production' && result.data.BACKGROUND_PROCESSING_MODE !== 'external') {
    throw new Error('Production worker requires BACKGROUND_PROCESSING_MODE=external.')
  }
  return result.data
}
