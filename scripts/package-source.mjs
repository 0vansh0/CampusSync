import { createHash, randomUUID } from 'node:crypto'
import { mkdir, readFile, readdir, rm, writeFile, copyFile, access } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { join, resolve, relative, sep } from 'node:path'

const root = process.cwd()
const release = resolve(root, 'release')
const requestedOutput = process.argv.find(value => value.startsWith('--output='))?.slice('--output='.length)
const archive = resolve(root, requestedOutput || 'release/campussync-source.zip')
const stage = resolve(release, `.source-stage-${randomUUID()}`)
if (!stage.startsWith(release + sep) || !archive.startsWith(release + sep)) throw new Error('Packaging paths must stay inside the ignored release directory.')
await mkdir(release, { recursive: true })
try { await access(archive); throw new Error('Refusing to overwrite an existing archive. Choose a new --output path.') } catch (error) { if (error.code !== 'ENOENT') throw error }
await mkdir(stage, { recursive: true })
const excludedDirs = new Set(['node_modules', 'dist', '.git', '.vite', '.turbo', 'coverage', 'test-results', 'playwright-report', 'artifacts', 'release', 'backups', 'database-backups', 'private', 'sensitive-test-artifacts', 'private-test-data', 'tmp', 'temp'])
const excludedFile = name => name === '.env' || (name.startsWith('.env.') && !['.env.example', '.env.qa.example'].includes(name)) || /^(?:storageState|auth-state)(?:\..*)?$/i.test(name) || /(?:actual-student-data|student-records|actual-hostel-inventory|private-reservations)/i.test(name) || /\.(?:log|dump|zip|tmp|temp|bak|backup|sqlite|sqlite3|db|sql\.gz|tar|tar\.gz|pem|key|p8|p12|pfx|keystore)$/i.test(name)
const excludedPath = rel => /(^|\/)docs\/verification\/[^/]+\.(png|jpe?g|webp)$/i.test(rel)
  || /(^|\/)apps\/web\/public\/images\/landing\/[^/]+\.webp$/i.test(rel)
  || /(^|\/)docs\/asset-review\/withheld-institutional-assets\/[^/]+\.webp$/i.test(rel)
  || /^(?:data\/(?:private|incoming|exports)|imports\/private|institutional-data|private-data|student-imports|private-uploads)(?:\/|$)/i.test(rel)
async function copyTree(from, to) {
  await mkdir(to, { recursive: true })
  for (const entry of await readdir(from, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue
    const source = join(from, entry.name), destination = join(to, entry.name)
    if (entry.isDirectory()) { if (!excludedDirs.has(entry.name)) await copyTree(source, destination) }
    else if (entry.isFile() && !excludedFile(entry.name) && !excludedPath(relative(root, source).split(sep).join('/'))) await copyFile(source, destination)
  }
}
try {
for (const dir of ['apps', 'packages', 'tests', 'scripts', 'docs', '.github']) await copyTree(join(root, dir), join(stage, dir))
for (const file of ['package.json', 'package-lock.json', 'docker-compose.yml', 'docker-compose.qa.yml', 'playwright.config.ts', 'tsconfig.json', '.gitignore', '.env.example', '.env.qa.example', 'README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'CHANGELOG.md']) {
  try { await copyFile(join(root, file), join(stage, file)) } catch (error) { if (error.code !== 'ENOENT') throw error }
}
const files = []
async function inventory(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) await inventory(path)
    else if (entry.isFile()) files.push(path)
  }
}
await inventory(stage)
const manifest = []
for (const file of files.sort()) {
  const rel = relative(stage, file).split(sep).join('/')
  if (excludedFile(rel.split('/').at(-1)) || excludedPath(rel) || /(^|\/)(node_modules|dist|test-results|private|backups)(\/|$)/i.test(rel)) throw new Error('Source packaging safety validation failed.')
  const digest = createHash('sha256').update(await readFile(file)).digest('hex')
  manifest.push(`${digest}  ${rel}`)
}
await writeFile(join(stage, 'SOURCE_MANIFEST.sha256'), manifest.join('\n') + '\n')
const zipped = spawnSync('tar', ['-a', '-c', '-f', archive, '-C', stage, '.'], { cwd: root, stdio: 'inherit' })
if (zipped.error) throw zipped.error
if (zipped.status !== 0) throw new Error('Source archive creation failed.')
const listing = spawnSync('tar', ['-tf', archive], { cwd: root, encoding: 'utf8' })
if (listing.status !== 0) throw new Error('Could not inspect source archive after creation.')
if (listing.stdout.split(/\r?\n/).map(path => path.replace(/^\.\//, '')).some(path => {
  const basename = path.split('/').at(-1)
  return (!['.env.example', '.env.qa.example'].includes(basename) && /^\.env(?:$|\.)/i.test(basename)) || excludedPath(path) || /(^|\/)(node_modules|dist|test-results|private|backups)(\/|$)/i.test(path)
})) throw new Error('Forbidden private or generated content found in archive.')
console.log(`Created source-only archive with ${files.length} files at ${relative(root, archive)}; private environment files and generated dependencies were excluded.`)
} finally {
  await rm(stage, { recursive: true, force: true })
}
