import { createHash, randomUUID } from 'node:crypto'
import { spawnSync } from 'node:child_process'
import { createReadStream } from 'node:fs'
import { mkdir, open, rename, stat, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const connection = process.env.DATABASE_URL
const outputDirValue = process.env.LEGACY_GROUP_EXPORT_DIR
const expectedDatabase = process.env.LEGACY_GROUP_EXPORT_DATABASE
const confirmation = process.env.LEGACY_GROUP_EXPORT_CONFIRM
const passfile = process.env.PGPASSFILE

if (!connection || !outputDirValue || !expectedDatabase || !passfile) {
  throw new Error('Set DATABASE_URL, LEGACY_GROUP_EXPORT_DIR, LEGACY_GROUP_EXPORT_DATABASE, and PGPASSFILE before export.')
}

const url = new URL(connection)
const database = decodeURIComponent(url.pathname.slice(1))
if (!database || database !== expectedDatabase || confirmation !== `EXPORT ${database}`) {
  throw new Error('Database identity confirmation does not match DATABASE_URL.')
}

const outputDir = path.resolve(outputDirValue)
const relativeOutput = path.relative(repoRoot, outputDir)
if (!relativeOutput.startsWith('..') || path.isAbsolute(relativeOutput)) {
  throw new Error('Choose a restricted export directory outside the repository.')
}

const tables = [
  'RoommateGroup', 'GroupMembership', 'GroupInvitation', 'RoommateGroupPreference',
  'GroupBookingProposal', 'ProposedBedAssignment', 'GroupBookingConsent', 'StudentBooking',
]
const stamp = new Date().toISOString().replaceAll(':', '-').replaceAll('.', '-')
const archiveName = `legacy-groups-${database}-${stamp}-${randomUUID()}.dump`
const archivePath = path.join(outputDir, archiveName)
const temporaryPath = `${archivePath}.partial`
await mkdir(outputDir, { recursive: true, mode: 0o700 })

const args = [
  '--format=custom', '--data-only', '--no-owner', '--no-privileges',
  '--host', url.hostname, '--port', url.port || '5432', '--username', decodeURIComponent(url.username),
  '--dbname', database, '--file', temporaryPath,
]
for (const table of tables) args.push('--table', `public.${table}`)

const result = spawnSync('pg_dump', args, {
  env: { ...process.env, PGPASSFILE: passfile },
  encoding: 'utf8',
  stdio: ['ignore', 'ignore', 'pipe'],
  windowsHide: true,
})
if (result.error || result.status !== 0) {
  throw new Error(`pg_dump failed (${result.status ?? 'no exit code'}); credentials and command arguments are omitted from this diagnostic.`)
}

const archive = await open(temporaryPath, 'r')
const size = (await archive.stat()).size
await archive.close()
if (size < 1024) throw new Error('Export archive is unexpectedly small; refusing to mark it complete.')
await rename(temporaryPath, archivePath)
const archiveBytes = await stat(archivePath)
const hash = createHash('sha256')
for await (const chunk of createReadStream(archivePath)) hash.update(chunk)
const manifest = {
  archive: archiveName,
  database,
  createdAt: new Date().toISOString(),
  format: 'PostgreSQL custom-format, data-only',
  includedTables: tables,
  sizeBytes: archiveBytes.size,
  sha256: hash.digest('hex'),
  sensitiveDataWarning: 'Private historical records; restrict access and retention. Do not commit or upload this file.',
}
await writeFile(`${archivePath}.manifest.json`, `${JSON.stringify(manifest, null, 2)}\n`, { flag: 'wx', mode: 0o600 })
console.log(`Legacy data export created: ${archivePath}`)
console.log(`Size: ${archiveBytes.size} bytes; SHA-256 recorded in adjacent manifest.`)
