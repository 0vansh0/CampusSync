import { z } from 'zod'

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
  APP_ORIGIN: origin,
  DATABASE_URL: z.string().url().refine(value => /^postgres(?:ql)?:\/\//.test(value), 'Use a PostgreSQL URL'),
  ACCESS_TOKEN_SECRET: z.string().min(32),
  REALTIME_REDIS_URL: z.string().url().optional(),
}).superRefine((value, context) => {
  if (value.NODE_ENV === 'production' && !value.APP_ORIGIN.startsWith('https://')) {
    context.addIssue({ code: 'custom', path: ['APP_ORIGIN'], message: 'Production requires HTTPS' })
  }
})

export type Config = z.infer<typeof config>

export function readConfig() {
  const result = config.safeParse(process.env)
  if (!result.success) {
    throw new Error('Invalid configuration: ' + result.error.issues.map(issue => issue.path.join('.')).join(', '))
  }
  return result.data
}
