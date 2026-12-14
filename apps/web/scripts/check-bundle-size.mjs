import { gzipSync } from 'node:zlib'
import { readFile, readdir } from 'node:fs/promises'
import { resolve, basename } from 'node:path'

const output = resolve('dist')
const html = await readFile(resolve(output, 'index.html'), 'utf8')
const entry = html.match(/<script\b[^>]*type="module"[^>]*src="([^"]+)"/i)?.[1]
if (!entry) throw new Error('Production index.html has no module entry script.')

const assetPath = resolve(output, entry.replace(/^\//, ''))
const assetRoot = resolve(output, 'assets')
if (!assetPath.startsWith(assetRoot)) throw new Error('Resolved entry script is outside the production assets directory.')
const bytes = await readFile(assetPath)
const gzipBytes = gzipSync(bytes, { level: 9 }).byteLength
const budgetBytes = Number(process.env.VITE_ENTRY_GZIP_BUDGET_BYTES ?? 160 * 1024)
if (!Number.isFinite(budgetBytes) || budgetBytes <= 0) throw new Error('VITE_ENTRY_GZIP_BUDGET_BYTES must be a positive integer.')

const assets = await readdir(assetRoot)
console.log(`Entry ${basename(assetPath)}: ${(gzipBytes / 1024).toFixed(1)} KiB gzip (budget ${(budgetBytes / 1024).toFixed(0)} KiB).`)
console.log(`Production JS assets: ${assets.filter(file => file.endsWith('.js')).length}; html5-qrcode remains lazy-loaded by the application.`)
if (gzipBytes > budgetBytes) throw new Error(`Production entry exceeds the ${(budgetBytes / 1024).toFixed(0)} KiB gzip budget.`)
