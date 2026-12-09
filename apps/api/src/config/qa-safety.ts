import type { PrismaClient } from '@prisma/client'

/** Fail-closed guard for commands that create or mutate synthetic QA data. */
export function assertQaEnvironment(env: NodeJS.ProcessEnv = process.env): void {
  const expected = {
    QA_ENVIRONMENT: 'isolated', QA_TESTS_ALLOWED: 'true', QA_DATABASE_NAME: 'campussync_qa',
    QA_DB_HOST: '127.0.0.1', QA_DB_PORT: '55432', QA_DB_USER: 'campussync_qa',
    QA_EXTERNAL_DELIVERY: 'false', NODE_ENV: 'development', PORT: '3011',
    APP_ORIGIN: 'http://127.0.0.1:5175', QA_APP_ORIGIN: 'http://127.0.0.1:5175',
    QA_API_ORIGIN: 'http://127.0.0.1:3011', VITE_API_PROXY_TARGET: 'http://127.0.0.1:3011',
    SUPPORT_ATTACHMENT_DIR: 'var/qa-private/support-attachments',
  }
  for (const [key, value] of Object.entries(expected)) {
    if (env[key] !== value) throw new Error(`QA safety guard refused operation: ${key} does not identify the isolated QA environment.`)
  }
  const password = env.QA_DB_PASSWORD
  if (!password || password.length < 32 || password === 'campussync_dev') throw new Error('QA safety guard refused operation: QA database credentials are not independently configured.')
  const secret = env.ACCESS_TOKEN_SECRET
  if (!secret || secret.length < 32) throw new Error('QA safety guard refused operation: QA application secret is missing or too short.')
  if (!env.DATABASE_URL) throw new Error('QA safety guard refused operation: database URL is missing.')
  let url: URL
  try { url = new URL(env.DATABASE_URL) } catch { throw new Error('QA safety guard refused operation: database URL is invalid.') }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/campussync_qa' || decodeURIComponent(url.username) !== 'campussync_qa' || decodeURIComponent(url.password) !== password) {
    throw new Error('QA safety guard refused operation: database URL does not exactly match the isolated QA identity.')
  }
  if (env.DEMO_SEED !== 'true' || !env.DEMO_PASSWORD || env.DEMO_PASSWORD.length < 12) throw new Error('QA safety guard refused operation: synthetic seed authorization is missing.')
}

export async function assertQaDatabaseIdentity(db: PrismaClient): Promise<void> {
  assertQaEnvironment()
  const rows = await db.$queryRaw<Array<{ database: string; username: string; port: number | null; address: string | null }>>`
    SELECT current_database() AS database, current_user AS username,
      inet_server_port() AS port, inet_server_addr()::text AS address
  `
  const identity = rows[0]
  // Docker may expose a bridge address rather than loopback to the host process;
  // the fixed host port plus exact DB and role are the identity boundary.
  if (!identity || identity.database !== 'campussync_qa' || identity.username !== 'campussync_qa' || identity.port !== 5432 || !identity.address) {
    throw new Error('QA safety guard refused operation: connected PostgreSQL identity is not the isolated QA database.')
  }
}
