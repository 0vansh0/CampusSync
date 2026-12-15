import { randomBytes } from 'node:crypto'
import { spawn, spawnSync } from 'node:child_process'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import net from 'node:net'
import { totalmem } from 'node:os'
import { resolve, sep } from 'node:path'

const root = process.cwd()
const runsRoot = resolve(root, '.qa-runs')
const composeFile = resolve(root, 'docker-compose.qa-run.yml')
const firstArg = process.argv[2]
const mode = ['run', 'repeat', 'clean'].includes(firstArg) ? firstArg : 'run'
const optionStart = mode === 'run' && firstArg !== 'run' ? 2 : 3
const args = process.argv.slice(optionStart)

function parseArgs(values) {
  const parsed = { suite: 'integration', repeat: 1, id: null, students: 1000 }
  for (let index = 0; index < values.length; index++) {
    const value = values[index]
    if (value === '--suite') parsed.suite = values[++index]
    else if (value === '--repeat') parsed.repeat = Number(values[++index])
    else if (value === '--id') parsed.id = values[++index]
    else if (value === '--students') parsed.students = Number(values[++index])
    else throw new Error(`Unknown option: ${value}`)
  }
  if (!['auth', 'inventory', 'immersion', 'operations', 'realtime', 'realtime-browser', 'offline-pass', 'performance', 'mixed-load', 'integration', 'e2e', 'browser-smoke', 'authenticated-a11y', 'assistant', 'assistant-e2e', 'all'].includes(parsed.suite)) throw new Error('Suite must be auth, inventory, immersion, operations, realtime, realtime-browser, offline-pass, performance, mixed-load, integration, e2e, browser-smoke, authenticated-a11y, assistant, assistant-e2e or all.')
  if (!Number.isInteger(parsed.repeat) || parsed.repeat < 1 || parsed.repeat > 2) throw new Error('--repeat must be 1 or 2; repeatability runs are capped at two fresh databases.')
  if (!Number.isInteger(parsed.students) || parsed.students < 8 || parsed.students > 5000) throw new Error('--students must be an integer from 8 to 5000.')
  return parsed
}

function exec(command, commandArgs, options = {}) {
  const result = spawnSync(command, commandArgs, { cwd: root, encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...options })
  if (result.error) throw result.error
  return { status: result.status ?? 1, stdout: result.stdout ?? '', stderr: result.stderr ?? '' }
}

function redact(text, env) {
  let value = text
  for (const key of ['QA_DB_PASSWORD', 'DEMO_PASSWORD', 'ACCESS_TOKEN_SECRET', 'DATABASE_URL']) {
    if (env[key]) value = value.split(env[key]).join('[REDACTED]')
  }
  return value.replace(/("?(?:password|accessToken|refreshToken|token|secret)"?\s*[:=]\s*")[^"]+("?)/gi, '$1[REDACTED]$2')
}

function writeLog(dir, name, text, env) {
  const safe = redact(text, env)
  return writeFile(resolve(dir, name), safe, { encoding: 'utf8', mode: 0o600 })
}

async function freePort(start, end) {
  for (let port = start; port <= end; port++) {
    const free = await new Promise(resolveFree => {
      const server = net.createServer()
      server.once('error', () => resolveFree(false))
      server.listen({ host: '127.0.0.1', port, exclusive: true }, () => server.close(() => resolveFree(true)))
    })
    if (free) return port
  }
  throw new Error(`No free local port in reserved range ${start}-${end}.`)
}

async function waitForPort(port, timeoutMs = 30_000) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    const connected = await new Promise(resolveConnected => {
      const socket = net.connect({ host: '127.0.0.1', port })
      socket.setTimeout(500)
      socket.once('connect', () => { socket.destroy(); resolveConnected(true) })
      socket.once('error', () => resolveConnected(false))
      socket.once('timeout', () => { socket.destroy(); resolveConnected(false) })
    })
    if (connected) return
    await new Promise(resolveWait => setTimeout(resolveWait, 500))
  }
  throw new Error(`Disposable PostgreSQL host port ${port} did not become reachable.`)
}

async function waitForHttp(url, timeoutMs = 45_000) {
  const deadline = Date.now() + timeoutMs
  let lastError = null
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url)
      if (response.ok) return
    } catch (error) { lastError = error }
    await new Promise(resolveWait => setTimeout(resolveWait, 300))
  }
  throw new Error(`QA API did not become healthy: ${lastError instanceof Error ? lastError.name : 'health check timed out'}`)
}

async function runPerformanceSuite(run, benchmarkFile = 'qa-read-benchmark.mjs', artifactPrefix = 'performance') {
  const logPath = resolve(run.directory, `${artifactPrefix}-api.log`)
  const log = await import('node:fs').then(fs => fs.createWriteStream(logPath, { flags: 'a' }))
  const api = spawn(process.execPath, ['--import', 'tsx', 'apps/api/src/server.ts'], { cwd: root, env: { ...process.env, ...run.env, QA_PERF_PROFILE: 'true' }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
  api.stdout.pipe(log)
  api.stderr.pipe(log)
  const databaseSamples = []
  let databaseSampleTimer
  const sampleDatabaseContainer = () => {
    const containers = exec('docker', composeArgs(run.envFile, run.project, ['ps', '--quiet', 'qa-run-db']), { env: { ...process.env, ...run.env } })
    const ids = containers.stdout.split(/\r?\n/).filter(Boolean)
    if (containers.status !== 0 || !ids.length) return
    const stats = exec('docker', ['stats', '--no-stream', '--format', '{{json .}}', ...ids])
    if (stats.status !== 0) return
    for (const line of stats.stdout.split(/\r?\n/).filter(Boolean)) {
      try { databaseSamples.push(JSON.parse(line)) } catch { /* malformed docker stats sample is not evidence */ }
    }
  }
  try {
    await waitForHttp(`${run.env.QA_API_ORIGIN}/api/health`)
    sampleDatabaseContainer()
    databaseSampleTimer = setInterval(sampleDatabaseContainer, 1000)
    const result = await new Promise((resolveResult, rejectResult) => {
      const benchmark = spawn(process.execPath, [`tests/performance/${benchmarkFile}`], { cwd: root, env: { ...process.env, ...run.env }, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true })
      let stdout = ''
      let stderr = ''
      benchmark.stdout.on('data', chunk => { stdout += chunk; process.stdout.write(chunk) })
      benchmark.stderr.on('data', chunk => { stderr += chunk; process.stderr.write(chunk) })
      benchmark.once('error', rejectResult)
      benchmark.once('exit', code => code === 0 ? resolveResult({ stdout, stderr }) : rejectResult(new Error(`Performance benchmark exited ${code}; ${redact(stderr, run.env).slice(-1000)}`)))
    })
    await writeLog(run.directory, 'performance-benchmark.log', result.stdout + result.stderr, run.env)
  } finally {
    if (databaseSampleTimer) clearInterval(databaseSampleTimer)
    sampleDatabaseContainer()
    if (api.exitCode === null) api.kill('SIGTERM')
    await new Promise(resolveExit => {
      if (api.exitCode !== null) resolveExit()
      else { api.once('exit', resolveExit); setTimeout(() => { if (api.exitCode === null) api.kill('SIGKILL') }, 5000).unref() }
    })
    await new Promise(resolveEnd => log.end(resolveEnd))
    const logText = await readFile(logPath, 'utf8')
    const requestProfiles = logText.split(/\r?\n/).filter(line => line.startsWith('[qa-perf] ')).map(line => JSON.parse(line.slice('[qa-perf] '.length)))
    const processProfiles = logText.split(/\r?\n/).filter(line => line.startsWith('[qa-perf-process] ')).map(line => JSON.parse(line.slice('[qa-perf-process] '.length)))
    const percentile = (values, p) => { const sorted = [...values].sort((a, b) => a - b); return sorted.length ? sorted[Math.max(0, Math.ceil(sorted.length * p) - 1)] : null }
    const byRoute = Object.groupBy(requestProfiles, item => `${item.method} ${item.path}`)
    const summarized = Object.fromEntries(Object.entries(byRoute).map(([route, rows]) => [route, {
      n: rows.length, serverDurationP50Ms: percentile(rows.map(row => row.serverDurationMs), .5), serverDurationP95Ms: percentile(rows.map(row => row.serverDurationMs), .95),
      averageAuthJwtMs: rows.reduce((sum, row) => sum + (row.phasesMs['auth.jwtVerify'] ?? 0), 0) / rows.length,
      averageAuthSessionLookupMs: rows.reduce((sum, row) => sum + (row.phasesMs['auth.sessionLookup'] ?? 0), 0) / rows.length,
    }]))
    const system = {
      samples: processProfiles.length,
      averageCpuUserMsPerSample: processProfiles.length ? processProfiles.reduce((sum, row) => sum + row.cpuUserMs, 0) / processProfiles.length : null,
      averageCpuSystemMsPerSample: processProfiles.length ? processProfiles.reduce((sum, row) => sum + row.cpuSystemMs, 0) / processProfiles.length : null,
      peakRssBytes: processProfiles.length ? Math.max(...processProfiles.map(row => row.rssBytes)) : null,
      peakHeapUsedBytes: processProfiles.length ? Math.max(...processProfiles.map(row => row.heapUsedBytes)) : null,
      eventLoopP95MsMax: processProfiles.length ? Math.max(...processProfiles.map(row => row.eventLoopP95Ms)) : null,
      methodology: 'One-second process samples over the benchmark/API lifetime; CPU figures are per interval, not utilization percentages.',
    }
    const dockerCpu = databaseSamples.map(sample => Number(String(sample.CPUPerc ?? '').replace('%', ''))).filter(Number.isFinite)
    const dockerMemory = databaseSamples.map(sample => String(sample.MemUsage ?? '')).filter(Boolean)
    const dockerMemoryUsed = dockerMemory.map(value => Number(value.split('/')[0].replace(/[^0-9.]/g, ''))).filter(Number.isFinite)
    const dockerMemoryUnit = dockerMemory[0]?.split('/')[0].replace(/[0-9.\s]/g, '') ?? null
    const databaseRuntime = {
      samples: databaseSamples.length, cpuPercentP50: percentile(dockerCpu, .5), cpuPercentP95: percentile(dockerCpu, .95), cpuPercentMax: dockerCpu.length ? Math.max(...dockerCpu) : null,
      memoryUsedMax: dockerMemoryUsed.length ? Math.max(...dockerMemoryUsed) : null, memoryUnit: dockerMemoryUnit,
      daemonMemoryBytes: exec('docker', ['info', '--format', '{{.MemTotal}}']).stdout.trim() || null,
      hostMemoryBytes: totalmem(), methodology: 'One-second docker stats samples for the run-owned PostgreSQL container. Memory max is the numeric component with the reported unit; no samples are inferred.',
    }
    await writeFile(resolve(run.artifacts, `${artifactPrefix}-api-request-profiling.json`), JSON.stringify({ requestCount: requestProfiles.length, byRoute: summarized, apiProcess: system }, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
    await writeFile(resolve(run.artifacts, `${artifactPrefix}-database-runtime.json`), JSON.stringify(databaseRuntime, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  }
}

async function verifyRunDatabase(run) {
  const deadline = Date.now() + 30_000
  let last = null
  while (Date.now() < deadline) {
    last = exec(process.execPath, ['--import', 'tsx', 'scripts/qa-identity.ts'], { env: { ...process.env, ...run.env } })
    if (last.status === 0) {
      await writeLog(run.directory, 'qa-identity-pre-migration.log', last.stdout + last.stderr, run.env)
      process.stdout.write(`qa-identity-pre-migration: PASS\n${redact(last.stdout, run.env)}\n`)
      return
    }
    const details = last.stdout + last.stderr
    if (!/Can't reach database server|ECONNREFUSED|P1001|database system is starting up|57P03/i.test(details)) {
      await writeLog(run.directory, 'qa-identity-pre-migration.log', details, run.env)
      throw new Error(`Pre-migration database identity validation failed: ${redact(details, run.env).slice(-1000)}`)
    }
    await new Promise(resolveWait => setTimeout(resolveWait, 500))
  }
  const details = last ? redact(last.stdout + last.stderr, run.env).slice(-1000) : 'No connection attempt completed.'
  await writeLog(run.directory, 'qa-identity-pre-migration.log', details, run.env)
  throw new Error(`Disposable PostgreSQL did not pass identity validation within 30 seconds: ${details}`)
}

function composeArgs(envFile, project, tail) {
  return ['compose', '--env-file', envFile, '--project-name', project, '--file', composeFile, ...tail]
}

function parseCensus(stdout) {
  const first = stdout.indexOf('{')
  const last = stdout.lastIndexOf('}')
  if (first < 0 || last < first) throw new Error('Census command did not return JSON.')
  return JSON.parse(stdout.slice(first, last + 1))
}

async function makeRun(suite, ordinal, students) {
  const runId = randomBytes(6).toString('hex')
  const databaseName = `campussync_test_${runId}`
  const databaseUser = databaseName
  const bootstrapUser = `qa_bootstrap_${runId}`
  const project = `campussync-test-${runId}`
  const directory = resolve(runsRoot, runId)
  const artifacts = resolve(directory, 'artifacts')
  await mkdir(artifacts, { recursive: true })
  const [databasePort, apiPort, webPort] = await Promise.all([freePort(55433, 55999), freePort(3110, 3199), freePort(5170, 5199)])
  const databasePassword = randomBytes(32).toString('hex')
  const bootstrapPassword = randomBytes(32).toString('hex')
  const appSecret = randomBytes(48).toString('hex')
  const demoPassword = randomBytes(24).toString('base64url')
  const sourceRevision = exec('git', ['rev-parse', 'HEAD'])
  const env = {
    QA_ENVIRONMENT: 'disposable', QA_TESTS_ALLOWED: 'true', QA_TEST_RUN_ID: runId,
    QA_DISPOSABLE_AUTHORIZATION: `DISPOSABLE-${runId}`,
    QA_DATABASE_NAME: databaseName, QA_DB_HOST: '127.0.0.1', QA_DB_PORT: String(databasePort), QA_DB_USER: databaseUser,
    QA_DB_PASSWORD: databasePassword, DATABASE_URL: `postgresql://${databaseUser}:${databasePassword}@127.0.0.1:${databasePort}/${databaseName}?schema=public`,
    NODE_ENV: 'development', PORT: String(apiPort), QA_API_PORT: String(apiPort), QA_WEB_PORT: String(webPort),
    APP_ORIGIN: `http://127.0.0.1:${webPort}`, QA_APP_ORIGIN: `http://127.0.0.1:${webPort}`,
    QA_API_ORIGIN: `http://127.0.0.1:${apiPort}`, VITE_API_PROXY_TARGET: `http://127.0.0.1:${apiPort}`,
    ACCESS_TOKEN_SECRET: appSecret, DEMO_SEED: 'true', DEMO_PASSWORD: demoPassword,
    DEMO_STUDENTS: String(students), DEMO_ROOMS_PER_FLOOR: '40', DEMO_IMMERSION_LEAD_DAYS: '21',
    SUPPORT_ATTACHMENT_DIR: `var/qa-runs/${runId}/support-attachments`, QA_EXTERNAL_DELIVERY: 'false',
    QA_ARTIFACT_DIR: artifacts, QA_FIXTURE_VERSION: '12e3a4b-v1',
    QA_ASSISTANT_CROSS_INSTITUTE: ['assistant', 'assistant-e2e'].includes(suite) ? 'true' : 'false',
    QA_SOURCE_REVISION: sourceRevision.status === 0 ? sourceRevision.stdout.trim() : 'unavailable',
  }
  const envFile = resolve(directory, 'compose.env')
  const composeEnv = Object.entries({ QA_DB_PORT: env.QA_DB_PORT, QA_DB_USER: env.QA_DB_USER, QA_DB_PASSWORD: env.QA_DB_PASSWORD, QA_DATABASE_NAME: env.QA_DATABASE_NAME, QA_BOOTSTRAP_USER: bootstrapUser, QA_BOOTSTRAP_PASSWORD: bootstrapPassword })
    .map(([key, value]) => `${key}=${value}`).join('\n') + '\n'
  await writeFile(envFile, composeEnv, { encoding: 'utf8', mode: 0o600, flag: 'wx' })
  const git = exec('git', ['rev-parse', 'HEAD'])
  const status = exec('git', ['status', '--porcelain'])
  const manifest = {
    testRunId: runId, repeatOrdinal: ordinal, sourceRevision: git.status === 0 ? git.stdout.trim() : 'unavailable',
    workingTreeDirty: status.status !== 0 || Boolean(status.stdout.trim()), fixtureVersion: env.QA_FIXTURE_VERSION,
    randomSeed: runId, database: databaseName, databaseRole: databaseUser, host: '127.0.0.1', hostPort: databasePort,
    composeProject: project, testSuite: suite, population: students, startedAt: new Date().toISOString(), fixtureOwner: runId,
    externalDelivery: false, apiPort, webPort, status: 'INITIALIZING', processId: process.pid,
  }
  await writeFile(resolve(directory, 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  return { runId, project, directory, artifacts, envFile, env, manifest }
}

async function step(run, name, command, args, quiet = false, envOverrides = {}) {
  const result = exec(command, args, { env: { ...process.env, ...run.env, ...envOverrides } })
  await writeLog(run.directory, `${name}.log`, result.stdout + result.stderr, run.env)
  process.stdout.write(`${name}: ${result.status === 0 ? 'PASS' : 'FAIL'}${quiet ? '' : `${result.stdout ? `\n${redact(result.stdout, run.env).slice(-3500)}` : ''}${result.stderr ? `\n${redact(result.stderr, run.env).slice(-2000)}` : ''}`}\n`)
  if (result.status !== 0) throw new Error(`${name} exited ${result.status}.`)
  return result.stdout
}

async function census(run, label) {
  const stdout = await step(run, label, process.execPath, ['--import', 'tsx', 'scripts/qa-census.ts'], true)
  const value = parseCensus(stdout)
  await writeFile(resolve(run.directory, `${label}.json`), JSON.stringify(value, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  const counts = value.counts
  process.stdout.write(`${label}: identity=${value.database.database}/${value.database.username}; users=${counts.User}; students=${counts.StudentProfile}; hostels=${counts.Hostel}; rooms=${counts.Room}; beds=${counts.Bed}; bookings=${counts.StudentBooking}; outbox=${counts.RealtimeOutbox}\n`)
  return value
}

const suites = {
  auth: ['tests/auth.integration.test.ts'],
  inventory: ['tests/inventory.integration.test.ts'],
  immersion: ['tests/immersion.integration.test.ts'],
  operations: ['tests/physical-operations.integration.test.ts'],
  realtime: ['tests/realtime-outbox.integration.test.ts'],
  assistant: ['tests/assistant.integration.test.ts'],
}

function selectedSuites(name) {
  // Realtime rollback fixtures depend on the pristine seeded eligibility roster;
  // run them before the immersion suite, which intentionally mutates demo profiles.
  if (name === 'integration' || name === 'all') return ['auth', 'inventory', 'realtime', 'immersion', ...(name === 'all' ? ['e2e'] : [])]
  if (name === 'assistant-e2e') return ['assistant', 'assistant-e2e-browser']
  return [name]
}

async function dispose(run) {
  let cleanupError = null
  const composeEnv = { ...process.env, ...(await parseEnvFile(run.envFile)) }
  const volumes = exec('docker', ['volume', 'ls', '--quiet', '--filter', `label=com.docker.compose.project=${run.project}`])
  if (volumes.status !== 0) cleanupError = new Error('Cannot inspect volume ownership; refusing disposable cleanup.')
  const volumeNames = volumes.stdout.split(/\r?\n/).filter(Boolean)
  if (volumeNames.some(name => !name.startsWith(`${run.project}_`))) cleanupError = new Error('Unexpected volume label detected; refusing disposable cleanup.')
  const composeFileStill = resolve(root, 'docker-compose.qa-run.yml')
  if (composeFileStill !== composeFile || !run.project.startsWith('campussync-test-') || !/^[a-f0-9]{12}$/.test(run.runId)) cleanupError = new Error('Run ownership could not be proved; refusing cleanup.')
  if (!cleanupError) {
    const down = exec('docker', composeArgs(run.envFile, run.project, ['down', '--volumes', '--remove-orphans']), { env: composeEnv })
    await writeLog(run.directory, 'cleanup.log', down.stdout + down.stderr, run.env)
    if (down.status !== 0) cleanupError = new Error(`Run-owned Compose cleanup exited ${down.status}.`)
  }
  if (!cleanupError) {
    const remainingVolumes = exec('docker', ['volume', 'ls', '--quiet', '--filter', `label=com.docker.compose.project=${run.project}`])
    const remainingContainers = exec('docker', ['ps', '--all', '--quiet', '--filter', `label=com.docker.compose.project=${run.project}`])
    if (remainingVolumes.status !== 0 || remainingContainers.status !== 0 || remainingVolumes.stdout.trim() || remainingContainers.stdout.trim()) cleanupError = new Error('Run-owned containers or volumes remain after cleanup.')
  }
  const attachmentPath = resolve(root, run.env.SUPPORT_ATTACHMENT_DIR)
  if (!attachmentPath.startsWith(resolve(root, 'var', 'qa-runs') + sep)) cleanupError ??= new Error('Refusing to remove a non-run-scoped attachment directory.')
  else await rm(attachmentPath, { recursive: true, force: true })
  if (!cleanupError) await rm(run.envFile, { force: true })
  return cleanupError
}

async function parseEnvFile(path) {
  const contents = await readFile(path, 'utf8')
  return Object.fromEntries(contents.split(/\r?\n/).filter(line => line && !line.startsWith('#')).map(line => {
    const index = line.indexOf('=')
    return [line.slice(0, index), line.slice(index + 1)]
  }))
}

async function executeRun(suite, ordinal, students) {
  const run = await makeRun(suite, ordinal, students)
  const result = { runId: run.runId, suite, baseline: null, postTest: null, status: 'FAILED', cleanup: 'NOT VERIFIED', error: null }
  let created = false
  let databaseMigrated = false
  try {
    await step(run, 'qa-environment-preflight', process.execPath, ['--import', 'tsx', 'scripts/qa-preflight.ts'])
    const up = exec('docker', composeArgs(run.envFile, run.project, ['up', '--detach', '--wait', 'qa-run-db']), { env: { ...process.env, ...(await parseEnvFile(run.envFile)) } })
    await writeLog(run.directory, 'database-start.log', up.stdout + up.stderr, run.env)
    if (up.status !== 0) throw new Error(`Disposable PostgreSQL startup exited ${up.status}.`)
    created = true
    run.manifest.status = 'RUNNING'
    await writeFile(resolve(run.directory, 'manifest.json'), JSON.stringify(run.manifest, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
    await waitForPort(Number(run.env.QA_DB_PORT))
    await verifyRunDatabase(run)
    await step(run, 'prisma-generate', process.execPath, ['scripts/prisma-generate.mjs'])
    await step(run, 'prisma-migrate', process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'deploy', '--schema', 'apps/api/prisma/schema.prisma'])
    databaseMigrated = true
    await step(run, 'qa-seed-base', process.execPath, ['--import', 'tsx', 'apps/api/prisma/seed.ts'])
    await step(run, 'qa-seed-immersions', process.execPath, ['--import', 'tsx', 'apps/api/prisma/seed-immersions.ts'])
    await step(run, 'qa-seed-run-fixtures', process.execPath, ['--import', 'tsx', 'apps/api/prisma/qa-run-fixtures.ts'])
    result.baseline = await census(run, 'fixture-baseline-census')
    const runSuites = selectedSuites(suite)
    for (let index = 0; index < runSuites.length; index++) {
      const current = runSuites[index]
      await census(run, `suite-${index + 1}-${current}-before-census`)
      if (current === 'realtime') await step(run, 'reseed-phase-fixtures-before-realtime', process.execPath, ['--import', 'tsx', 'apps/api/prisma/seed-immersions.ts'])
      if (current === 'performance') await runPerformanceSuite(run)
      if (current === 'mixed-load') await runPerformanceSuite(run, 'qa-mixed-load.mjs', 'mixed-load')
      if (current === 'e2e' || current === 'browser-smoke' || current === 'realtime-browser' || current === 'offline-pass' || current === 'authenticated-a11y' || current === 'assistant-e2e-browser') {
        const npmCli = process.env.npm_execpath
        if (!npmCli) throw new Error('Browser QA must be launched through npm so the workspace CLI is available.')
        // The API/test environment is development-mode, but Vite's preview
        // artifact must be a real production build (not a dev React bundle).
        await step(run, 'build-web-before-browser-suite', process.execPath, [npmCli, 'run', 'build', '-w', '@campussync/web'], false, { NODE_ENV: 'production' })
        const e2eEnv = { ...run.env, CI: 'true', QA_TEST_RUN_ID: run.runId }
        const browserArgs = ['node_modules/playwright/cli.js', 'test', '-c', 'playwright.config.ts']
        if (current === 'browser-smoke') browserArgs.push('tests/a11y/authenticated-smoke.spec.ts')
        if (current === 'realtime-browser') browserArgs.push('tests/a11y/realtime-booking.spec.ts')
        if (current === 'offline-pass') browserArgs.push('tests/a11y/offline-pass-lifecycle.spec.ts')
        if (current === 'authenticated-a11y') browserArgs.push('tests/a11y/authenticated-portals.spec.ts', 'tests/a11y/student-mobile-navigation.spec.ts')
        if (current === 'assistant-e2e-browser') browserArgs.push('tests/a11y/student-assistant.spec.ts')
        const browser = exec(process.execPath, browserArgs, { env: { ...process.env, ...e2eEnv } })
        await writeLog(run.directory, `${current}.log`, browser.stdout + browser.stderr, run.env)
        process.stdout.write(`${current}: ${browser.status === 0 ? 'PASS' : 'FAIL'}\n${redact(browser.stdout, run.env).slice(-5000)}\n${redact(browser.stderr, run.env).slice(-3000)}\n`)
        if (browser.status !== 0) throw new Error(`${current} exited ${browser.status}.`)
      } else if (current !== 'performance' && current !== 'mixed-load') {
        await step(run, `suite-${current}`, process.execPath, ['node_modules/vitest/vitest.mjs', 'run', ...suites[current], '--testTimeout', '60000'])
      }
      await census(run, `suite-${index + 1}-${current}-after-census`)
    }
    result.postTest = await census(run, 'post-test-census')
    result.status = 'PASSED'
  } catch (error) {
    result.error = error instanceof Error ? error.message : 'Unknown test-run failure.'
    result.status = 'FAILED'
    if (created) {
      const logs = exec('docker', composeArgs(run.envFile, run.project, ['logs', '--no-color', 'qa-run-db']), { env: { ...process.env, ...(await parseEnvFile(run.envFile)) } })
      await writeLog(run.directory, 'database-failure.log', logs.stdout + logs.stderr, run.env)
    }
  } finally {
    if (databaseMigrated && !result.postTest) {
      try { result.postTest = await census(run, 'post-test-census-after-failure') }
      catch (error) { result.error = `${result.error ?? ''} Post-test census failed: ${error instanceof Error ? error.message : 'unknown error'}`.trim() }
    }
    if (created || result.status !== 'PASSED') {
      const cleanup = await dispose(run)
      result.cleanup = cleanup ? `FAILED: ${cleanup.message}` : 'VERIFIED: run-owned database containers and volume removed; manual QA project untouched'
      if (cleanup) result.status = 'FAILED'
    }
    run.manifest.finishedAt = new Date().toISOString()
    run.manifest.status = result.status
    run.manifest.cleanup = result.cleanup
    await writeFile(resolve(run.directory, 'manifest.json'), JSON.stringify(run.manifest, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
    await writeFile(resolve(run.directory, 'result.json'), JSON.stringify(result, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
  }
  return result
}

async function cleanRun(runId) {
  if (!runId || !/^[a-f0-9]{12}$/.test(runId)) throw new Error('Cleanup requires a 12-character run ID generated by this tool.')
  const directory = resolve(runsRoot, runId)
  const manifest = JSON.parse(await readFile(resolve(directory, 'manifest.json'), 'utf8'))
  if (manifest.testRunId !== runId || !['12c1-v1', '12e3a4b-v1'].includes(manifest.fixtureVersion) || manifest.database !== `campussync_test_${runId}` || manifest.databaseRole !== manifest.database || manifest.composeProject !== `campussync-test-${runId}` || manifest.host !== '127.0.0.1') throw new Error('Run manifest does not prove ownership of the disposable environment; refusing cleanup.')
  if (manifest.processId) {
    try { process.kill(manifest.processId, 0); throw new Error('Refusing cleanup while the owning test-run process is still alive.') }
    catch (error) { if (error instanceof Error && error.message.includes('owning test-run')) throw error; if (error?.code !== 'ESRCH') throw new Error('Cannot verify whether the owning test-run process is active; refusing cleanup.') }
  }
  const envFile = resolve(directory, 'compose.env')
  const env = await parseEnvFile(envFile)
  if (env.QA_DATABASE_NAME !== manifest.database || env.QA_DB_USER !== manifest.databaseRole || env.QA_DB_PORT !== String(manifest.hostPort)) throw new Error('Disposable environment config does not match its manifest; refusing cleanup.')
  const run = { runId, project: manifest.composeProject, directory, envFile, env: {
    SUPPORT_ATTACHMENT_DIR: `var/qa-runs/${runId}/support-attachments`,
  } }
  const error = await dispose(run)
  if (error) throw error
  process.stdout.write(`Cleaned only disposable test-run ${runId}; no persistent QA or main environment was targeted.\n`)
}

if (mode === 'clean') {
  const options = parseArgs(args)
  await cleanRun(options.id)
} else {
  const options = parseArgs(args)
  if (mode === 'repeat') options.repeat = 2
  if (mode !== 'run' && mode !== 'repeat') throw new Error('Usage: node scripts/qa-run.mjs [run|repeat|clean] [--suite integration|e2e|all] [--repeat 1|2] [--id RUN_ID]')
  const results = []
  for (let ordinal = 1; ordinal <= options.repeat; ordinal++) results.push(await executeRun(options.suite, ordinal, options.students))
  if (results.length === 2) {
    const counts = result => JSON.stringify(result.baseline?.counts ?? null, Object.keys(result.baseline?.counts ?? {}).sort())
    const identicalBaselines = results.every(result => counts(result) === counts(results[0]))
    const comparison = { fixtureVersion: '12e3a4b-v1', suite: options.suite, runs: results.map(({ runId, status, cleanup }) => ({ runId, status, cleanup })), identicalBaselineCensus: identicalBaselines }
    await mkdir(runsRoot, { recursive: true })
    await writeFile(resolve(runsRoot, `repeatability-${new Date().toISOString().replace(/[:.]/g, '-')}.json`), JSON.stringify(comparison, null, 2) + '\n', { encoding: 'utf8', mode: 0o600 })
    if (!identicalBaselines) process.exitCode = 1
  }
  if (results.some(result => result.status !== 'PASSED' || !result.cleanup.startsWith('VERIFIED'))) process.exitCode = 1
  process.stdout.write(JSON.stringify(results.map(({ runId, suite, status, cleanup, error }) => ({ runId, suite, status, cleanup, error })), null, 2) + '\n')
}
