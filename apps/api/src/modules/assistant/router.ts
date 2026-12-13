import { Router } from 'express'
import { rateLimit } from 'express-rate-limit'
import type { PrismaClient } from '@prisma/client'
import type { createAuth } from '../auth.js'
import { ApiError } from '../../middleware/errors.js'
import { assistantProvider } from './provider.js'
import { assistantInputSchema } from './schemas.js'
import { answerAssistantMessage } from './service.js'
import { availableAssistantTools } from './tools.js'
import { performance } from 'node:perf_hooks'
import { recordAssistant } from '../observability/metrics.js'
import { appendStudentMessage, createStudentConversation, deleteStudentConversation, getLatestStudentConversation } from './conversations.js'
import { assistantConversationIdSchema, assistantCreateConversationSchema, assistantMessageSchema } from './schemas.js'

export function createAssistant(db: PrismaClient, auth: ReturnType<typeof createAuth>) {
  const router = Router()
  router.use(auth.authenticate)
  const limited = rateLimit({ windowMs: 60_000, limit: 20, keyGenerator: req => req.res?.locals.user?.id ?? req.ip, standardHeaders: true, legacyHeaders: false, handler: (_req, _res, next) => {
    recordAssistant('rate_limited', 0)
    next(new ApiError(429, 'ASSISTANT_RATE_LIMITED', 'Please wait a moment before asking another question.'))
  } })

  router.get('/status', (_req, res) => {
    const user = res.locals.user
    res.json({ mode: user.role, provider: assistantProvider.readiness(), tools: availableAssistantTools(user.role), persistence: user.role === 'STUDENT' ? 'DATABASE' : 'NONE' })
  })

  const studentOnly = auth.authorize('STUDENT')
  router.get('/conversations/latest', studentOnly, async (_req, res, next) => {
    try { res.json(await getLatestStudentConversation(db, res.locals.user)) }
    catch (error) { next(error) }
  })

  router.post('/conversations', studentOnly, limited, async (_req, res, next) => {
    const input = assistantCreateConversationSchema.safeParse(_req.body)
    if (!input.success) return next(new ApiError(400, 'INVALID_ASSISTANT_INPUT', 'The conversation request is invalid.'))
    try { res.status(201).json(await createStudentConversation(db, res.locals.user)) }
    catch (error) { next(error) }
  })

  router.post('/conversations/:conversationId/messages', studentOnly, limited, async (req, res, next) => {
    const conversationId = assistantConversationIdSchema.safeParse(req.params.conversationId)
    const input = assistantMessageSchema.safeParse(req.body)
    if (!conversationId.success || !input.success) return next(new ApiError(400, 'INVALID_ASSISTANT_INPUT', 'The conversation message is invalid.'))
    const started = performance.now()
    try {
      const result = await appendStudentMessage(db, res.locals.user, conversationId.data, input.data.message, input.data.locale)
      recordAssistant('success', performance.now() - started)
      res.status(201).json(result)
    } catch (error) {
      recordAssistant('failure', performance.now() - started)
      next(error)
    }
  })

  router.delete('/conversations/:conversationId', studentOnly, limited, async (req, res, next) => {
    const conversationId = assistantConversationIdSchema.safeParse(req.params.conversationId)
    if (!conversationId.success) return next(new ApiError(404, 'ASSISTANT_CONVERSATION_NOT_FOUND', 'The conversation is unavailable.'))
    try { await deleteStudentConversation(db, res.locals.user, conversationId.data); res.status(204).end() }
    catch (error) { next(error) }
  })

  router.post('/respond', limited, async (req, res, next) => {
    const started = performance.now()
    const parsed = assistantInputSchema.safeParse(req.body)
    if (!parsed.success) {
      recordAssistant('failure', performance.now() - started)
      return next(new ApiError(400, 'INVALID_ASSISTANT_INPUT', 'Send one question of up to 1,200 characters.'))
    }
    try {
      const user = res.locals.user
      const result = await answerAssistantMessage(db, user, parsed.data.message, parsed.data.locale)
      recordAssistant('success', performance.now() - started)
      res.json(result)
    } catch (error) {
      recordAssistant('failure', performance.now() - started)
      next(error)
    }
  })
  return router
}
