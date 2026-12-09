import { describe, expect, it } from 'vitest'
import { mkdtemp, readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import sharp from 'sharp'
import { MAX_SUPPORT_IMAGES, MAX_SUPPORT_IMAGE_BYTES, readSupportImage, removeSupportImage, sanitizeSupportImage, storeSupportImage } from '../apps/api/src/modules/support-attachments.js'

describe('private support photo validation', () => {
  it('enforces the configured initial photo limits', () => {
    expect(MAX_SUPPORT_IMAGES).toBe(5)
    expect(MAX_SUPPORT_IMAGE_BYTES).toBe(5 * 1024 * 1024)
  })

  it('decodes and re-encodes supported photos, stripping metadata', async () => {
    const original = await sharp({ create: { width: 20, height: 12, channels: 3, background: '#164e9a' } })
      .jpeg().withMetadata({ exif: { IFD0: { Artist: 'private test metadata' } } }).toBuffer()
    const clean = await sanitizeSupportImage(original, 'image/jpeg')
    const output = await sharp(clean.bytes).metadata()
    expect(clean.mediaType).toBe('image/jpeg')
    expect(clean.extension).toBe('jpg')
    expect(output.exif).toBeUndefined()
    expect(output.width).toBe(20)
    expect(output.height).toBe(12)
  })

  it('rejects unsupported or malformed image content', async () => {
    await expect(sanitizeSupportImage(Buffer.from('<svg/>'), 'image/svg+xml')).rejects.toMatchObject({ code: 'INVALID_IMAGE' })
    await expect(sanitizeSupportImage(Buffer.from('not an image'), 'image/jpeg')).rejects.toMatchObject({ code: 'INVALID_IMAGE' })
  })

  it('rejects mismatched content types and oversized files', async () => {
    const png = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#ffffff' } }).png().toBuffer()
    await expect(sanitizeSupportImage(png, 'image/jpeg')).rejects.toMatchObject({ code: 'INVALID_IMAGE' })
    await expect(sanitizeSupportImage(Buffer.alloc(MAX_SUPPORT_IMAGE_BYTES + 1), 'image/jpeg')).rejects.toMatchObject({ code: 'INVALID_IMAGE' })
  })

  it('stores images under opaque keys outside public web assets and rejects path traversal', async () => {
    const root = await mkdtemp(path.join(tmpdir(), 'campussync-private-support-'))
    const previous = process.env.SUPPORT_ATTACHMENT_DIR
    process.env.SUPPORT_ATTACHMENT_DIR = root
    try {
      const bytes = await sharp({ create: { width: 3, height: 3, channels: 3, background: '#052c65' } }).png().toBuffer()
      const stored = await storeSupportImage(await sanitizeSupportImage(bytes, 'image/png'))
      expect(stored.storageKey).toMatch(/^[a-f\d-]{36}\.png$/i)
      expect(await readSupportImage(stored.storageKey)).toEqual(stored.bytes)
      await expect(readSupportImage('..\\public\\malicious.png')).rejects.toMatchObject({ code: 'ATTACHMENT_NOT_FOUND' })
      expect(await readdir(root)).toEqual([stored.storageKey])
      await removeSupportImage(stored.storageKey)
      expect(await readdir(root)).toEqual([])
    } finally {
      if (previous === undefined) delete process.env.SUPPORT_ATTACHMENT_DIR
      else process.env.SUPPORT_ATTACHMENT_DIR = previous
      await rm(root, { recursive: true, force: true })
    }
  })
})
