import { randomBytes } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = process.cwd()
const envPath = resolve(root, '.env.qa')
const mode = process.argv[2]
const template = `QA_ENVIRONMENT=isolated\nQA_TESTS_ALLOWED=true\nQA_ENV_ID=${randomBytes(16).toString('hex')}\nQA_DATABASE_NAME=campussync_qa\nQA_DB_HOST=127.0.0.1\nQA_DB_PORT=55432\nQA_DB_USER=campussync_qa\nQA_DB_PASSWORD=${randomBytes(32).toString('hex')}\nDATABASE_URL=postgresql://campussync_qa:__QA_DB_PASSWORD__@127.0.0.1:55432/campussync_qa?schema=public\nNODE_ENV=development\nPORT=3011\nAPP_ORIGIN=http://127.0.0.1:5175\nQA_APP_ORIGIN=http://127.0.0.1:5175\nQA_API_ORIGIN=http://127.0.0.1:3011\nVITE_API_PROXY_TARGET=http://127.0.0.1:3011\nACCESS_TOKEN_SECRET=${randomBytes(32).toString('hex')}\nDEMO_SEED=true\nDEMO_PASSWORD=${randomBytes(18).toString('base64url')}\nDEMO_STUDENTS=1000\nDEMO_ROOMS_PER_FLOOR=40\nSUPPORT_ATTACHMENT_DIR=var/qa-private/support-attachments\nQA_EXTERNAL_DELIVERY=false\n`

if (mode === 'init') {
  if (existsSync(envPath)) throw new Error('.env.qa already exists; refusing to overwrite local QA credentials.')
  writeFileSync(envPath, template.replace('__QA_DB_PASSWORD__', template.match(/^QA_DB_PASSWORD=(.*)$/m)[1]), { flag: 'wx', mode: 0o600 })
  console.log('Created private .env.qa with isolated local credentials. Values were not printed.')
  process.exit(0)
}
if (!existsSync(envPath)) throw new Error('Missing .env.qa. Run `npm run qa:init` first.')

const raw = readFileSync(envPath, 'utf8')
const env = Object.fromEntries(raw.split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
  const split = line.indexOf('='); return [line.slice(0, split), line.slice(split + 1)]
}))
const expected = { QA_ENVIRONMENT: 'isolated', QA_TESTS_ALLOWED: 'true', QA_DATABASE_NAME: 'campussync_qa', QA_DB_HOST: '127.0.0.1', QA_DB_PORT: '55432', QA_DB_USER: 'campussync_qa', NODE_ENV: 'development', PORT: '3011', APP_ORIGIN: 'http://127.0.0.1:5175', QA_APP_ORIGIN: 'http://127.0.0.1:5175', QA_API_ORIGIN: 'http://127.0.0.1:3011', VITE_API_PROXY_TARGET: 'http://127.0.0.1:3011', SUPPORT_ATTACHMENT_DIR: 'var/qa-private/support-attachments', QA_EXTERNAL_DELIVERY: 'false', DEMO_SEED: 'true' }
for (const [key, value] of Object.entries(expected)) if (env[key] !== value) throw new Error(`Refusing QA operation: ${key} does not match the fixed local QA identity.`)
if (!env.QA_DB_PASSWORD || env.QA_DB_PASSWORD.length < 32 || !env.ACCESS_TOKEN_SECRET || env.ACCESS_TOKEN_SECRET.length < 32 || !env.DEMO_PASSWORD || env.DEMO_PASSWORD.length < 12) throw new Error('Refusing QA operation: local QA credentials are incomplete.')
const url = new URL(env.DATABASE_URL ?? '')
if (url.hostname !== '127.0.0.1' || url.port !== '55432' || url.pathname !== '/campussync_qa' || decodeURIComponent(url.username) !== 'campussync_qa' || decodeURIComponent(url.password) !== env.QA_DB_PASSWORD) throw new Error('Refusing QA operation: DATABASE_URL does not match the fixed QA database.')

const docker = (...args) => spawnSync('docker', ['compose', '--env-file', '.env.qa', '-p', 'campussync-qa', '-f', 'docker-compose.qa.yml', ...args], { cwd: root, stdio: 'inherit' })
const run = (command, args) => {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit', env: { ...process.env, ...env, DATABASE_URL: env.DATABASE_URL } })
  if (result.error) throw result.error
  process.exitCode = result.status ?? 1
}
const verifyDb = () => {
  const result = spawnSync('node', ['--env-file=.env.qa', '--import', 'tsx', 'scripts/qa-identity.ts'], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })
  if (result.error) throw result.error
  if (result.status !== 0) throw new Error('QA database identity verification failed; refusing database mutation.')
}
switch (mode) {
  case 'start': { const res = docker('up', '-d', '--wait', 'qa-db'); process.exitCode = res.status ?? 1; break }
  case 'stop': { const res = docker('stop', 'qa-db'); process.exitCode = res.status ?? 1; break }
  case 'status': { const res = docker('ps', '--all'); if (res.status) process.exitCode = res.status; else run('node', ['--env-file=.env.qa', '--import', 'tsx', 'scripts/qa-identity.ts']); break }
  case 'migrate': verifyDb(); run('node', ['--env-file=.env.qa', 'node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'apps/api/prisma/schema.prisma']); break
  case 'generate': run('node', ['--env-file=.env.qa', 'node_modules/prisma/build/index.js', 'generate', '--schema', 'apps/api/prisma/schema.prisma']); break
  case 'report': verifyDb(); run('node', ['--env-file=.env.qa', '--import', 'tsx', 'scripts/qa-report.ts']); break
  case 'seed': run('node', ['--env-file=.env.qa', '--import', 'tsx', 'apps/api/prisma/seed.ts']); if (!process.exitCode) run('node', ['--env-file=.env.qa', '--import', 'tsx', 'apps/api/prisma/seed-immersions.ts']); break
  case 'seed:phases': verifyDb(); run('node', ['--env-file=.env.qa', '--import', 'tsx', 'apps/api/prisma/seed-immersions.ts']); break
  case 'api': verifyDb(); run('node', ['--env-file=.env.qa', '--import', 'tsx', 'apps/api/src/server.ts']); break
  case 'web': run('node', ['--env-file=.env.qa', 'node_modules/vite/bin/vite.js', 'apps/web', '--config', 'apps/web/vite.config.ts', '--host', '127.0.0.1', '--port', '5175', '--strictPort']); break
  case 'test:integration': case 'test:inventory': case 'test:immersion': case 'test:realtime': case 'test:a11y': case 'test:e2e': {
    const files = { 'test:integration': ['tests/auth.integration.test.ts', 'tests/immersion.integration.test.ts'], 'test:inventory': ['tests/inventory.integration.test.ts'], 'test:immersion': ['tests/immersion.integration.test.ts'], 'test:realtime': ['tests/realtime-outbox.integration.test.ts'], 'test:a11y': [], 'test:e2e': [] }[mode]
    if (!files.length) {
      verifyDb()
      run('node', ['--env-file=.env.qa', 'node_modules/playwright/cli.js', 'test', '-c', 'playwright.config.ts'])
      break
    }
    if (mode === 'test:realtime') {
      const seeded = spawnSync('node', ['--env-file=.env.qa', '--import', 'tsx', 'apps/api/prisma/seed-immersions.ts'], { cwd: root, stdio: 'inherit', env: { ...process.env, ...env } })
      if (seeded.error) throw seeded.error
      if (seeded.status !== 0) throw new Error('Could not restore the isolated synthetic phase fixtures; refusing the realtime test.')
    }
    run('node', ['--env-file=.env.qa', 'node_modules/vitest/vitest.mjs', 'run', ...files, '--testTimeout', mode === 'test:realtime' ? '30000' : mode === 'test:immersion' ? '20000' : mode === 'test:inventory' ? '15000' : '60000']); break
  }
  default: throw new Error('Usage: node scripts/qa.mjs init|start|stop|status|migrate|generate|seed|api|web|test:integration|test:inventory|test:immersion|test:realtime|test:e2e|test:a11y')
}
