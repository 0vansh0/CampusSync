import type { Server as HttpServer } from 'node:http'
import { Server } from 'socket.io'
import { createAdapter } from '@socket.io/redis-adapter'
import { createClient } from 'redis'
import jwt from 'jsonwebtoken'
import type { PrismaClient, Role } from '@prisma/client'
import type { RealtimeEvent, RealtimeEventType } from '@campussync/shared'
import type { Config } from '../../config/env.js'
import { claimOutboxBatch } from './outbox.js'
import { recordRealtimeConnection, recordRealtimePublish } from '../observability/metrics.js'
import { log } from '../observability/logger.js'

const issuer = 'campussync'
const eventName = 'domain:event'
const userRoom = (id: string) => `user:${id}`
const instituteRoom = (id: string) => `admin:institute:${id}`
const phaseCategoryRoom = (phaseId: string, category: string) => `inventory:phase:${phaseId}:category:${category}`
const staffHostelRoom = (id: string) => `staff:hostel:${id}`

type AuthenticatedSocket = { id: string; join: (room: string) => Promise<void>; emit: (event: string, payload?: unknown) => void }

export function createRealtimeServer(httpServer: HttpServer, db: PrismaClient, config: Config) {
  const io = new Server(httpServer, {
    path: '/socket.io',
    serveClient: false,
    transports: ['websocket', 'polling'],
    cors: { origin: (origin, callback) => {
      if (!origin || origin === config.APP_ORIGIN) return callback(null, true)
      if (config.NODE_ENV === 'development') {
        try { const url = new URL(origin); if (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)) return callback(null, true) } catch { /* reject below */ }
      }
      callback(new Error('Origin not allowed.'))
    }, credentials: true },
    maxHttpBufferSize: 16_384,
    connectTimeout: 10_000,
  })

  let redisPub: ReturnType<typeof createClient> | undefined
  let redisSub: ReturnType<typeof createClient> | undefined
  const ready = (async () => {
    if (!config.REALTIME_REDIS_URL) return
    redisPub = createClient({ url: config.REALTIME_REDIS_URL })
    redisSub = redisPub.duplicate()
    await Promise.all([redisPub.connect(), redisSub.connect()])
    io.adapter(createAdapter(redisPub, redisSub))
  })()

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token
      if (typeof token !== 'string' || token.length > 4096) { recordRealtimeConnection('failed'); return next(new Error('Authentication required.')) }
      const payload = jwt.verify(token, config.ACCESS_TOKEN_SECRET, { algorithms: ['HS256'], issuer, audience: 'campussync-api' })
      if (typeof payload === 'string' || typeof payload.sid !== 'string' || typeof payload.sub !== 'string') return next(new Error('Authentication required.'))
      const session = await db.refreshSession.findFirst({
        where: { id: payload.sid, userId: payload.sub, expiresAt: { gt: new Date() } },
        select: { user: { select: { id: true, role: true, isDemo: true } } },
      })
      if (!session || (config.NODE_ENV === 'production' && session.user.isDemo)) { recordRealtimeConnection('failed'); return next(new Error('Authentication required.')) }
      if (typeof payload.exp !== 'number') { recordRealtimeConnection('failed'); return next(new Error('Authentication required.')) }
      socket.data.user = { id: session.user.id, role: session.user.role as Role }
      socket.data.sessionId = payload.sid
      socket.data.accessExpiresAt = payload.exp * 1000
      next()
    } catch { recordRealtimeConnection('failed'); next(new Error('Authentication required.')) }
  })

  io.on('connection', async socket => {
    recordRealtimeConnection('connected')
    const client = socket as unknown as AuthenticatedSocket & { data: { user: { id: string; role: Role } } }
    const { id: userId, role } = client.data.user
    const sessionId = String(socket.data.sessionId)
    const expiresIn = Math.max(0, Number(socket.data.accessExpiresAt) - Date.now())
    const expiryTimer = setTimeout(() => socket.disconnect(true), expiresIn)
    const sessionTimer = setInterval(() => {
      void db.refreshSession.findFirst({ where: { id: sessionId, userId, expiresAt: { gt: new Date() } }, select: { id: true } })
        .then(session => { if (!session) socket.disconnect(true) })
        .catch(() => socket.disconnect(true))
    }, 30_000)
    socket.once('disconnect', () => { clearTimeout(expiryTimer); clearInterval(sessionTimer); recordRealtimeConnection('disconnected') })
    try {
      await client.join(userRoom(userId))
      if (role === 'ADMIN') {
        // Admin APIs are institute-wide in this application; derive those scopes here,
        // never from client-supplied room or role names.
        const institutes = await db.institute.findMany({ select: { id: true } })
        await Promise.all(institutes.map(institute => client.join(instituteRoom(institute.id))))
      } else if (role === 'STUDENT') {
        const student = await db.studentProfile.findUnique({ where: { userId }, select: { accommodationCategory: true } })
        if (student && student.accommodationCategory !== 'UNSPECIFIED') {
          const eligibilities = await db.phaseEligibility.findMany({
            where: { student: { userId }, state: { in: ['ELIGIBLE', 'MANUALLY_APPROVED'] }, phase: { status: { notIn: ['DRAFT', 'CANCELLED', 'ARCHIVED'] } } },
            select: { phaseId: true }, take: 100,
          })
          await Promise.all(eligibilities.map(item => client.join(phaseCategoryRoom(item.phaseId, student.accommodationCategory))))
        }
      } else if (role === 'STAFF') {
        const staff = await db.staffProfile.findUnique({ where: { userId }, select: { hostelId: true, counterAssignments: { select: { counter: { select: { hostelId: true } } } } } })
        const hostels = new Set<string>()
        if (staff?.hostelId) hostels.add(staff.hostelId)
        for (const item of staff?.counterAssignments ?? []) if (item.counter.hostelId) hostels.add(item.counter.hostelId)
        await Promise.all([...hostels].map(hostelId => client.join(staffHostelRoom(hostelId))))
      }
      client.emit('subscriptions:ready')
    } catch {
      socket.disconnect(true)
    }
  })

  async function dispatchOutbox() {
    const now = new Date()
    const claimed = await db.$transaction(tx => claimOutboxBatch(tx, now))
    for (const item of claimed) {
      const rooms = [instituteRoom(item.instituteId)]
      if (item.userId) rooms.push(userRoom(item.userId))
      if (item.phaseId && item.category) rooms.push(phaseCategoryRoom(item.phaseId, item.category))
      if (item.hostelId) rooms.push(staffHostelRoom(item.hostelId))
      const message: RealtimeEvent = {
        id: item.id,
        type: item.type as RealtimeEventType,
        eventId: item.eventId,
        phaseId: item.phaseId,
        hostelId: item.hostelId,
        occurredAt: item.createdAt.toISOString(),
      }
      try {
        io.to(rooms).emit(eventName, message)
        await db.realtimeOutbox.update({ where: { id: item.id }, data: { publishedAt: new Date(), lockedUntil: null, lastError: null } })
        recordRealtimePublish('published', Date.now() - item.createdAt.getTime())
      } catch (error) {
        recordRealtimePublish('failed')
        const delay = Math.min(60_000, 1000 * 2 ** Math.min(item.attempts, 6))
        await db.realtimeOutbox.update({ where: { id: item.id }, data: {
          availableAt: new Date(Date.now() + delay), lockedUntil: null,
          lastError: error instanceof Error ? error.name.slice(0, 80) : 'UnknownError',
        } }).catch(() => undefined)
        log('error', 'realtime.outbox.publish_failed', { errorCategory: error instanceof Error ? error.name : 'UnknownError' })
      }
    }
  }

  return { io, ready, eventName, dispatchOutbox, close: async () => {
    await new Promise<void>(resolve => io.close(() => resolve()))
    const closers: Promise<unknown>[] = []
    if (redisPub) closers.push(redisPub.quit())
    if (redisSub) closers.push(redisSub.quit())
    await Promise.all(closers)
  } }
}
