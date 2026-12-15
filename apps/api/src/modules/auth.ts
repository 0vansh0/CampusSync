import { createHash, randomBytes } from 'node:crypto'
import type { Prisma, PrismaClient } from '@prisma/client'
import type { Identity, Role } from '@campussync/shared'
import { loginSchema } from '@campussync/validation'
import { Router, type RequestHandler, type Response } from 'express'
import { rateLimit } from 'express-rate-limit'
import jwt from 'jsonwebtoken'
import type { Config } from '../config/env.js'
import { ApiError } from '../middleware/errors.js'
import { verifyPassword } from '../services/password.js'
import { profilePhase } from '../middleware/request-profiler.js'

const refreshLifetime = 7 * 24 * 60 * 60 * 1000
const issuer = 'campussync'
const identity = { id: true, name: true, email: true, role: true, isDemo: true, instituteId: true } as const
const identitySelect = {
  ...identity,
  student: { select: { batch: { select: { programme: { select: { instituteId: true } } } } } },
  staff: { select: { hostel: { select: { instituteId: true } } } },
} as const
type IdentityRecord = Prisma.UserGetPayload<{ select: typeof identitySelect }>
const toIdentity = (record: IdentityRecord): Identity => ({
  id: record.id, name: record.name, email: record.email, role: record.role, isDemo: record.isDemo,
  instituteId: record.role === 'ADMIN' ? record.instituteId : record.student?.batch.programme.instituteId ?? record.staff?.hostel?.instituteId ?? null,
})
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const unauthenticated = () => new ApiError(401, 'UNAUTHENTICATED', 'Please sign in to continue.')
const fallbackHash = '00000000000000000000000000000000:' + '0'.repeat(128)

export function createAuth(db: PrismaClient, config: Config) {
  const router = Router()
  const secure = config.NODE_ENV === 'production'
  const cookie = secure ? '__Secure-campus_refresh' : 'campus_refresh'
  const cookieOptions = { httpOnly: true, secure, sameSite: 'strict', path: '/api/auth' } as const

  const verifyOrigin: RequestHandler = (request, _response, next) => {
    const requestOrigin = request.get('origin')
    let allowedDevelopmentOrigin = false
    if (config.NODE_ENV === 'development' && requestOrigin) {
      try {
        const origin = new URL(requestOrigin)
        allowedDevelopmentOrigin = origin.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(origin.hostname)
      } catch {
        allowedDevelopmentOrigin = false
      }
    }
    if ((requestOrigin !== config.APP_ORIGIN && !allowedDevelopmentOrigin) || request.get('x-campus-request') !== '1') {
      return next(new ApiError(403, 'INVALID_ORIGIN', 'The request origin could not be verified.'))
    }
    next()
  }

  const authenticate: RequestHandler = async (request, response, next) => {
    const token = request.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1]
    if (!token) throw unauthenticated()
    let sessionId: string
    let userId: string
    try {
      const payload = profilePhase('auth.jwtVerify', () => jwt.verify(token, config.ACCESS_TOKEN_SECRET, { algorithms: ['HS256'], issuer, audience: 'campussync-api' }))
      if (typeof payload === 'string' || typeof payload.sid !== 'string' || typeof payload.sub !== 'string') throw unauthenticated()
      sessionId = payload.sid
      userId = payload.sub
    } catch {
      throw unauthenticated()
    }

    const session = await profilePhase('auth.sessionLookup', () => db.refreshSession.findFirst({
      where: { id: sessionId, userId, expiresAt: { gt: new Date() } },
      select: { user: { select: identitySelect } },
    }))
    if (!session || (secure && session.user.isDemo)) throw unauthenticated()
    response.locals.user = toIdentity(session.user)
    next()
  }

  const authorize = (...roles: Role[]): RequestHandler => (_request, response, next) => {
    const user: Identity | undefined = response.locals.user
    if (!user) return next(unauthenticated())
    if (!roles.includes(user.role)) return next(new ApiError(403, 'FORBIDDEN', 'Your role cannot access this resource.'))
    if (roles.includes('ADMIN') && user.role === 'ADMIN' && !user.instituteId) return next(new ApiError(403, 'ADMIN_INSTITUTE_SCOPE_REQUIRED', 'This administrator account has no institute assignment. Contact the system owner.'))
    next()
  }

  function sendSession(response: Response, user: Identity, sessionId: string, refreshToken: string, expiresAt: Date) {
    const accessToken = jwt.sign({ sid: sessionId }, config.ACCESS_TOKEN_SECRET, {
      subject: user.id, issuer, audience: 'campussync-api', algorithm: 'HS256', expiresIn: '10m',
    })
    response.cookie(cookie, refreshToken, { ...cookieOptions, expires: expiresAt })
    response.json({ user, accessToken })
  }

  const limited = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_request, _response, next) => next(new ApiError(429, 'RATE_LIMITED', 'Too many attempts. Please try again later.')),
  })

  router.use(verifyOrigin)
  router.post('/login', limited, async (request, response) => {
    const input = loginSchema.safeParse(request.body)
    if (!input.success) throw new ApiError(400, 'INVALID_INPUT', 'Enter an institute email or student ID and password.')
    const account = await db.user.findFirst({
      where: { OR: [
        { email: input.data.email },
        { student: { is: { registrationNo: { equals: input.data.email, mode: 'insensitive' } } } },
      ] },
      select: { ...identitySelect, passwordHash: true },
    })
    const valid = await verifyPassword(input.data.password, account?.passwordHash ?? fallbackHash)
    if (!account || !valid || (secure && account.isDemo)) throw new ApiError(401, 'INVALID_CREDENTIALS', 'The email or password is incorrect.')
    const user = toIdentity(account)
    const refreshToken = randomBytes(32).toString('base64url')
    const expiresAt = new Date(Date.now() + refreshLifetime)
    const previous: unknown = request.cookies[cookie]
    const session = await db.$transaction(async transaction => {
      if (typeof previous === 'string') await transaction.refreshSession.deleteMany({ where: { tokenHash: digest(previous) } })
      const created = await transaction.refreshSession.create({ data: { tokenHash: digest(refreshToken), userId: user.id, expiresAt } })
      if (user.role === 'ADMIN') await transaction.auditLog.create({ data: { actorId: user.id, action: 'ADMIN_LOGIN' } })
      return created
    })
    sendSession(response, user, session.id, refreshToken, expiresAt)
  })

  router.post('/refresh', async (request, response) => {
    const previous: unknown = request.cookies[cookie]
    if (typeof previous !== 'string') throw unauthenticated()
    const tokenHash = digest(previous)
    const now = new Date()
    const token = randomBytes(32).toString('base64url')
    const session = await db.$transaction(async transaction => {
      const existing = await transaction.refreshSession.findUnique({ where: { tokenHash }, include: { user: { select: identitySelect } } })
      if (!existing || existing.expiresAt <= now || (secure && existing.user.isDemo)) throw unauthenticated()
      const rotated = await transaction.refreshSession.updateMany({
        where: { id: existing.id, tokenHash, expiresAt: { gt: now } },
        data: { tokenHash: digest(token) },
      })
      if (rotated.count !== 1) throw unauthenticated()
      return { ...existing, user: toIdentity(existing.user) }
    })
    sendSession(response, session.user, session.id, token, session.expiresAt)
  })

  router.post('/logout', async (request, response) => {
    const token: unknown = request.cookies[cookie]
    if (typeof token === 'string') await db.refreshSession.deleteMany({ where: { tokenHash: digest(token) } })
    response.clearCookie(cookie, cookieOptions).status(204).end()
  })
  return { router, authenticate, authorize, identity }
}
