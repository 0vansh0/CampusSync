import { createHash } from 'node:crypto'
import { readFile, writeFile, access } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = process.cwd()
const schema = resolve(root, 'apps/api/prisma/schema.prisma')
const marker = resolve(root, '.qa-prisma-schema.sha256')
const clientEntry = resolve(root, 'node_modules/.prisma/client/index.js')
const schemaHash = createHash('sha256').update(await readFile(schema)).digest('hex')

let generatedHash = ''
try { generatedHash = (await readFile(marker, 'utf8')).trim() } catch {}
let clientExists = true
try { await access(clientEntry) } catch { clientExists = false }

if (clientExists && generatedHash === schemaHash) {
  process.stdout.write('Prisma Client is current for the schema fingerprint; generation skipped.\n')
  process.exit(0)
}

const result = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'generate', '--schema', 'apps/api/prisma/schema.prisma'], {
  cwd: root,
  stdio: 'inherit',
  env: process.env,
})
if (result.error) throw result.error
if (result.status !== 0) process.exit(result.status ?? 1)
await writeFile(marker, `${schemaHash}\n`, { encoding: 'utf8' })
