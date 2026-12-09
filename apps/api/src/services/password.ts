import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const derive = promisify(scrypt)
const keyLength = 64

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex')
  const key = await derive(password, salt, keyLength) as Buffer
  return salt + ':' + key.toString('hex')
}

export async function verifyPassword(password: string, encoded: string) {
  const [salt, digest] = encoded.split(':')
  if (!salt || !digest || !/^[a-f0-9]{128}$/.test(digest)) return false
  const candidate = await derive(password, salt, keyLength) as Buffer
  return timingSafeEqual(candidate, Buffer.from(digest, 'hex'))
}
