import { describe, expect, it } from 'vitest'
import { assertQaEnvironment } from '../apps/api/src/config/qa-safety'

const valid: NodeJS.ProcessEnv = {
  QA_ENVIRONMENT: 'isolated', QA_TESTS_ALLOWED: 'true', QA_DATABASE_NAME: 'campussync_qa',
  QA_DB_HOST: '127.0.0.1', QA_DB_PORT: '55432', QA_DB_USER: 'campussync_qa',
  QA_DB_PASSWORD: 'q'.repeat(40), DATABASE_URL: 'postgresql://campussync_qa:' + 'q'.repeat(40) + '@127.0.0.1:55432/campussync_qa?schema=public',
  NODE_ENV: 'development', PORT: '3011', APP_ORIGIN: 'http://127.0.0.1:5175',
  QA_APP_ORIGIN: 'http://127.0.0.1:5175', QA_API_ORIGIN: 'http://127.0.0.1:3011',
  VITE_API_PROXY_TARGET: 'http://127.0.0.1:3011', ACCESS_TOKEN_SECRET: 's'.repeat(48),
  DEMO_SEED: 'true', DEMO_PASSWORD: 'local-only-password', SUPPORT_ATTACHMENT_DIR: 'var/qa-private/support-attachments',
  QA_EXTERNAL_DELIVERY: 'false',
}

describe('isolated QA mutation safety guard', () => {
  it('accepts the exact QA identity', () => expect(() => assertQaEnvironment(valid)).not.toThrow())
  it('rejects a main database URL even if QA marker variables are set', () => {
    expect(() => assertQaEnvironment({ ...valid, DATABASE_URL: 'postgresql://campussync:campussync_dev@127.0.0.1:5432/campussync' })).toThrow(/database URL/)
  })
  it('rejects missing explicit test authorization', () => {
    expect(() => assertQaEnvironment({ ...valid, QA_TESTS_ALLOWED: 'false' })).toThrow(/QA_TESTS_ALLOWED/)
  })
  it('rejects non-loopback hosts, mismatched role, and real delivery', () => {
    expect(() => assertQaEnvironment({ ...valid, QA_DB_HOST: 'db.internal' })).toThrow(/QA_DB_HOST/)
    expect(() => assertQaEnvironment({ ...valid, QA_DB_USER: 'campussync' })).toThrow(/QA_DB_USER/)
    expect(() => assertQaEnvironment({ ...valid, QA_EXTERNAL_DELIVERY: 'true' })).toThrow(/QA_EXTERNAL_DELIVERY/)
  })
})
