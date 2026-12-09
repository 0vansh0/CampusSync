import cookieParser from 'cookie-parser'
import express from 'express'
import helmet from 'helmet'
import type { PrismaClient } from '@prisma/client'
import type { Config } from './config/env.js'
import { ApiError, handleError } from './middleware/errors.js'
import { createAuth } from './modules/auth.js'
import { createWorkspace } from './modules/workspace.js'
import { createInventory } from './modules/inventory/router.js'
import { createImmersions } from './modules/immersion/router.js'
import { createSupport } from './modules/support.js'

export function createApp(db: PrismaClient, config: Config) {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(cookieParser())
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store')
    next()
  })
  app.get('/api/health', async (_request, response) => {
    try {
      await db.$queryRaw`SELECT 1`
      response.json({ status: 'ok' })
    } catch {
      throw new ApiError(503, 'DATABASE_UNAVAILABLE', 'The database is unavailable.')
    }
  })
  app.get('/api/public/schedule', async (_request, response) => {
    const events = await db.immersionEvent.findMany({
      where: { managed: true, releasedAt: { not: null }, status: { notIn: ['DRAFT', 'ARCHIVED'] }, NOT: { name: { startsWith: 'Synthetic ' } } },
      orderBy: [{ startsAt: 'asc' }, { id: 'asc' }], take: 100,
      select: { id: true, name: true, description: true, location: true, status: true, timezone: true, startsAt: true, endsAt: true,
        phases: { where: { status: { notIn: ['DRAFT', 'ARCHIVED'] } }, orderBy: [{ number: 'asc' }, { id: 'asc' }],
          select: { id: true, name: true, number: true, status: true, accommodationStart: true, accommodationEnd: true,
            checkInOpen: true, checkInClose: true, checkoutDeadline: true, turnoverBufferMinutes: true, rules: true } },
      },
    })
    response.json({ items: events.map(event => ({ ...event, phases: event.phases.map(phase => ({ ...phase,
      rules: Array.isArray(phase.rules) ? phase.rules.map((raw: unknown) => {
        if (!raw || typeof raw !== 'object') return null
        const rule = raw as Record<string, unknown>
        return { programmeCode: rule.programmeCode, specializationMode: rule.specializationMode,
          specializationCodes: rule.specializationCodes, semesterOrdinals: rule.semesterOrdinals }
      }).filter(Boolean) : [],
    })) })) })
  })
  const auth = createAuth(db, config)
  app.use('/api/inventory', createInventory(db, auth))
  app.use('/api/immersion', createImmersions(db, auth, config.NODE_ENV === 'test', config.NODE_ENV === 'development'))
  app.use('/api/support', createSupport(db, auth))
  app.use(express.json({ limit: '12kb' }))
  app.use('/api/auth', auth.router)
  app.use('/api', createWorkspace(db, auth))
  app.use((_request, _response, next) => next(new ApiError(404, 'NOT_FOUND', 'This endpoint does not exist.')))
  app.use(handleError)
  return app
}
