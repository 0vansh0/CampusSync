import type { PrismaClient } from '@prisma/client'

function fail(detail: string): never {
  throw new Error(`QA safety guard refused operation: ${detail}.`)
}

function expectedDatabaseIdentity(env: NodeJS.ProcessEnv): { database: string; username: string; hostPort: number } {
  const database = env.QA_DATABASE_NAME
  const username = env.QA_DB_USER
  const host = env.QA_DB_HOST
  const port = Number(env.QA_DB_PORT)
  const runId = env.QA_TEST_RUN_ID

  if (env.QA_TESTS_ALLOWED !== 'true') fail('QA_TESTS_ALLOWED is not explicitly true')
  if (host !== '127.0.0.1') fail('QA_DB_HOST is not loopback')
  if (!Number.isInteger(port)) fail('QA_DB_PORT is invalid')
  if (env.QA_EXTERNAL_DELIVERY !== 'false') fail('QA_EXTERNAL_DELIVERY is not disabled')
  if (env.NODE_ENV !== 'development') fail('NODE_ENV is not development')
  if (env.DEMO_SEED !== 'true' || !env.DEMO_PASSWORD || env.DEMO_PASSWORD.length < 12) fail('synthetic seed authorization is missing')
  if (!env.ACCESS_TOKEN_SECRET || env.ACCESS_TOKEN_SECRET.length < 32) fail('isolated application secret is missing or too short')
  if (!env.DATABASE_URL) fail('database URL is missing')

  if (env.QA_ENVIRONMENT === 'isolated') {
    const fixed = {
      database: 'campussync_qa', username: 'campussync_qa', port: 55432,
      PORT: '3011', APP_ORIGIN: 'http://127.0.0.1:5175', QA_APP_ORIGIN: 'http://127.0.0.1:5175',
      QA_API_ORIGIN: 'http://127.0.0.1:3011', VITE_API_PROXY_TARGET: 'http://127.0.0.1:3011',
      SUPPORT_ATTACHMENT_DIR: 'var/qa-private/support-attachments',
    }
    if (database !== fixed.database) fail('QA_DATABASE_NAME does not identify the fixed manual-QA database')
    if (username !== fixed.username) fail('QA_DB_USER does not identify the fixed manual-QA role')
    if (port !== fixed.port) fail('QA_DB_PORT does not identify the fixed manual-QA port')
    for (const [key, value] of Object.entries(fixed).filter(([key]) => key !== 'database' && key !== 'username' && key !== 'port')) {
      if (env[key] !== value) fail(`${key} does not identify the isolated manual-QA environment`)
    }
    const password = env.QA_DB_PASSWORD
    if (!password || password.length < 32 || password === 'campussync_dev') fail('manual-QA database credentials are not independently configured')
    if (!runId && env.QA_ENV_ID?.length !== 32) fail('manual-QA environment identity is missing')
    if (runId) fail('test-run ID cannot be used with the persistent manual-QA environment')
  } else if (env.QA_ENVIRONMENT === 'disposable') {
    if (!runId || !/^[a-f0-9]{12}$/.test(runId)) fail('test-run ID is invalid')
    if (env.QA_DISPOSABLE_AUTHORIZATION !== `DISPOSABLE-${runId}`) fail('explicit disposable-run authorization is missing')
    if (database !== `campussync_test_${runId}`) fail('QA_DATABASE_NAME does not match the disposable run ID')
    if (username !== `campussync_test_${runId}`) fail('QA_DB_USER does not match the disposable run ID')
    if (port < 55433 || port > 55999) fail('disposable host port is outside the reserved test range')
    const apiPort = env.QA_API_PORT
    const webPort = env.QA_WEB_PORT
    if (!apiPort || !/^31[1-9]\d$/.test(apiPort) || !webPort || !/^51[7-9]\d$/.test(webPort)) fail('disposable API/web ports are outside the reserved local ranges')
    if (env.PORT !== apiPort || env.QA_API_ORIGIN !== `http://127.0.0.1:${apiPort}` || env.APP_ORIGIN !== `http://127.0.0.1:${webPort}` || env.QA_APP_ORIGIN !== env.APP_ORIGIN || env.VITE_API_PROXY_TARGET !== env.QA_API_ORIGIN) fail('disposable service origins do not match reserved ports')
    if (env.SUPPORT_ATTACHMENT_DIR !== `var/qa-runs/${runId}/support-attachments`) fail('disposable attachment storage is not run-scoped')
    if (!env.QA_DB_PASSWORD || env.QA_DB_PASSWORD.length < 32) fail('disposable database credentials are missing or too short')
  } else {
    fail('QA_ENVIRONMENT is neither the fixed manual QA environment nor an authorized disposable run')
  }

  let url: URL
  try { url = new URL(env.DATABASE_URL!) } catch { return fail('database URL is invalid') }
  if (!['postgres:', 'postgresql:'].includes(url.protocol) || url.hostname !== '127.0.0.1' || Number(url.port) !== port || url.pathname !== `/${database}` || decodeURIComponent(url.username) !== username || decodeURIComponent(url.password) !== env.QA_DB_PASSWORD) {
    fail('database URL does not exactly match the isolated database identity')
  }
  return { database: database!, username: username!, hostPort: port }
}

/** Guard for synthetic QA writes. A database suffix alone is never accepted. */
export function assertQaEnvironment(env: NodeJS.ProcessEnv = process.env): void {
  expectedDatabaseIdentity(env)
}

/** Verify the actual connected PostgreSQL identity immediately before writes. */
export async function assertQaDatabaseIdentity(db: PrismaClient, env: NodeJS.ProcessEnv = process.env): Promise<void> {
  const expected = expectedDatabaseIdentity(env)
  const rows = await db.$queryRaw<Array<{ database: string; username: string; port: number | null; address: string | null; is_superuser: boolean }>>`
    SELECT current_database() AS database, current_user AS username,
      inet_server_port() AS port, inet_server_addr()::text AS address,
      (SELECT rolsuper FROM pg_roles WHERE rolname = current_user) AS is_superuser
  `
  const identity = rows[0]
  // PostgreSQL inside QA Docker listens on 5432; the host-side port is checked above.
  if (!identity || identity.database !== expected.database || identity.username !== expected.username || identity.port !== 5432 || !identity.address) {
    fail('connected PostgreSQL identity does not match the explicitly authorized isolated target')
  }
  if (env.QA_ENVIRONMENT === 'disposable' && identity.is_superuser) fail('disposable database credentials must not be a PostgreSQL superuser')
}
