import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import Busboy from 'busboy'
import type { Request, RequestHandler } from 'express'
import sharp from 'sharp'
import { ApiError } from '../middleware/errors.js'

export const MAX_SUPPORT_IMAGES = 5
export const MAX_SUPPORT_IMAGE_BYTES = 5 * 1024 * 1024
const MAX_TOTAL_BYTES = MAX_SUPPORT_IMAGES * MAX_SUPPORT_IMAGE_BYTES
const uploadMap = new WeakMap<Request, BufferedSupportImage[]>()

export type BufferedSupportImage = { bytes: Buffer; mediaType: string; extension: 'jpg' | 'png' | 'webp' }
export type StoredSupportImage = BufferedSupportImage & { storageKey: string; byteSize: number }

export const collectSupportImages: RequestHandler = (req, _res, next) => {
  if (!req.is('multipart/form-data')) return next()
  let parser: ReturnType<typeof Busboy>
  try { parser = Busboy({ headers: req.headers, limits: { files: MAX_SUPPORT_IMAGES, fileSize: MAX_SUPPORT_IMAGE_BYTES, fields: 10, fieldSize: 8_192, parts: MAX_SUPPORT_IMAGES + 10 } }) }
  catch { return next(new ApiError(400, 'INVALID_UPLOAD', 'The photo upload was malformed. Please try again.')) }
  const fields: Record<string, string> = {}
  const raw: Array<{ bytes: Buffer; declaredType: string }> = []
  let totalBytes = 0
  let issue: string | undefined
  parser.on('field', (name, value, info) => {
    if (info.valueTruncated || name in fields) { issue = 'The report contains an invalid or oversized field.'; return }
    fields[name] = value
  })
  parser.on('file', (_name, stream, info) => {
    const chunks: Buffer[] = []
    let size = 0
    stream.on('data', (chunk: Buffer) => {
      size += chunk.length
      totalBytes += chunk.length
      if (size <= MAX_SUPPORT_IMAGE_BYTES && totalBytes <= MAX_TOTAL_BYTES) chunks.push(chunk)
      else issue = 'Attach up to five photos, each no larger than 5 MB.'
    })
    stream.on('limit', () => { issue = 'Each photo must be no larger than 5 MB.' })
    stream.on('end', () => { if (size && size <= MAX_SUPPORT_IMAGE_BYTES && totalBytes <= MAX_TOTAL_BYTES) raw.push({ bytes: Buffer.concat(chunks, size), declaredType: info.mimeType.toLowerCase() }) })
  })
  parser.on('filesLimit', () => { issue = 'Attach no more than five photos to one report.' })
  parser.on('fieldsLimit', () => { issue = 'The report contains too many fields.' })
  parser.on('partsLimit', () => { issue = 'The report contains too many fields or photos.' })
  parser.on('error', () => { issue = 'The photo upload was interrupted. Please try again.' })
  parser.on('close', () => {
    if (issue) { next(new ApiError(400, 'INVALID_UPLOAD', issue)); return }
    req.body = fields
    void Promise.all(raw.map(image => sanitizeSupportImage(image.bytes, image.declaredType)))
      .then(images => { uploadMap.set(req, images); next() })
      .catch(error => next(error instanceof ApiError ? error : new ApiError(400, 'INVALID_IMAGE', 'One or more photos are not valid JPG, PNG or WebP images.')))
  })
  req.pipe(parser)
}

export function takeSupportImages(req: Request) {
  const images = uploadMap.get(req) ?? []
  uploadMap.delete(req)
  return images
}

export async function sanitizeSupportImage(input: Buffer, declaredType = ''): Promise<BufferedSupportImage> {
  if (!input.length || input.length > MAX_SUPPORT_IMAGE_BYTES) throw new ApiError(400, 'INVALID_IMAGE', 'Each photo must be between 1 byte and 5 MB.')
  try {
    const source = sharp(input, { failOn: 'error', limitInputPixels: 25_000_000 })
    const metadata = await source.metadata()
    const format = metadata.format
    const mapping = format === 'jpeg' ? { mediaType: 'image/jpeg', extension: 'jpg' as const } : format === 'png' ? { mediaType: 'image/png', extension: 'png' as const } : format === 'webp' ? { mediaType: 'image/webp', extension: 'webp' as const } : null
    if (!mapping || !metadata.width || !metadata.height || metadata.width * metadata.height > 25_000_000) throw new ApiError(400, 'INVALID_IMAGE', 'Use a valid JPG, PNG or WebP photo.')
    if (declaredType && declaredType !== 'application/octet-stream' && declaredType !== mapping.mediaType) throw new ApiError(400, 'INVALID_IMAGE', 'The photo content does not match its image type.')
    const options = format === 'jpeg' ? { quality: 86, mozjpeg: true } : format === 'webp' ? { quality: 84 } : { compressionLevel: 8 }
    const { data } = await source.rotate().toFormat(format, options).toBuffer({ resolveWithObject: true })
    if (!data.length || data.length > MAX_SUPPORT_IMAGE_BYTES) throw new ApiError(400, 'IMAGE_TOO_LARGE', 'The processed photo exceeds the 5 MB limit.')
    return { bytes: data, mediaType: mapping.mediaType, extension: mapping.extension }
  } catch (error) {
    if (error instanceof ApiError) throw error
    throw new ApiError(400, 'INVALID_IMAGE', 'One or more photos are not valid JPG, PNG or WebP images.')
  }
}

function storageRoot() {
  const root = path.resolve(process.env.SUPPORT_ATTACHMENT_DIR || path.join(process.cwd(), 'var', 'private', 'support-attachments'))
  const publicRoot = path.resolve(process.cwd(), 'apps', 'web', 'public')
  const relative = path.relative(publicRoot, root)
  if (relative === '' || (!relative.startsWith('..' + path.sep) && relative !== '..' && !path.isAbsolute(relative))) {
    throw new Error('SUPPORT_ATTACHMENT_DIR must be outside the public web directory.')
  }
  return root
}

export async function storeSupportImage(image: BufferedSupportImage): Promise<StoredSupportImage> {
  const storageKey = `${randomUUID()}.${image.extension}`
  const root = storageRoot()
  await mkdir(root, { recursive: true, mode: 0o700 })
  await writeFile(path.join(root, storageKey), image.bytes, { flag: 'wx', mode: 0o600 })
  return { ...image, storageKey, byteSize: image.bytes.length }
}

export async function readSupportImage(storageKey: string) {
  if (!/^[a-f\d-]{36}\.(jpg|png|webp)$/i.test(storageKey)) throw new ApiError(404, 'ATTACHMENT_NOT_FOUND', 'Photo not found.')
  try { return await readFile(path.join(storageRoot(), storageKey)) }
  catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') throw new ApiError(404, 'ATTACHMENT_NOT_FOUND', 'Photo not found.')
    throw error
  }
}

export async function removeSupportImage(storageKey: string) {
  if (!/^[a-f\d-]{36}\.(jpg|png|webp)$/i.test(storageKey)) return
  await rm(path.join(storageRoot(), storageKey), { force: true })
}
