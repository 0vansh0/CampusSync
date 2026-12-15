import type { ErrorRequestHandler } from 'express'
import { Prisma } from '@prisma/client'
import { errorCategory, log } from '../modules/observability/logger.js'

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message)
  }
}

export const handleError: ErrorRequestHandler = (error, _request, response, next) => {
  if (response.headersSent) return next(error)
  if (error instanceof ApiError) {
    if (error.status >= 500) log('error', 'http.request.failed', { status: error.status, errorCategory: 'ApiError' })
    response.status(error.status).json({ error: { code: error.code, message: error.message } })
    return
  }
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    log('error', 'http.request.failed', { status: 500, errorCategory: 'PrismaClientKnownRequestError', prismaCode: error.code,
      databaseCode: typeof error.meta?.code === 'string' ? error.meta.code : undefined })
    if (error.code === 'P2010' && error.meta?.code === '23P01') {
      response.status(409).json({ error: { code: 'STAY_OVERLAP', message: 'A bed is already released for an overlapping stay.' } })
      return
    }
    if (error.code === 'P2002' || error.code === 'P2003') {
      response.status(409).json({ error: { code: 'RECORD_CONFLICT', message: 'A code, label, number or related record conflicts with this change.' } })
      return
    }
    if (error.code === 'P2025') {
      response.status(404).json({ error: { code: 'NOT_FOUND', message: 'The requested record no longer exists.' } })
      return
    }
  }
  if (error?.type === 'encoding.unsupported') {
    response.status(415).json({ error: { code: 'UNSUPPORTED_ENCODING', message: 'Send the uncompressed request body.' } })
    return
  }
  if (error?.type === 'entity.parse.failed' || error?.type === 'entity.too.large') {
    const status = error.type === 'entity.too.large' ? 413 : 400
    response.status(status).json({ error: { code: 'INVALID_BODY', message: 'Invalid request body.' } })
    return
  }
  log('error', 'http.request.failed', { status: 500, errorCategory: errorCategory(error) })
  response.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'The service could not complete the request.' } })
}
