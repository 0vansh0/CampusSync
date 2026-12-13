import type { PrismaClient } from '@prisma/client'
import type { Identity } from '@campussync/shared'
import { ApiError } from '../../middleware/errors.js'
import { answerAssistantMessage } from './service.js'
import type { AssistantLocale } from './tools.js'

const forbidden = () => new ApiError(404, 'ASSISTANT_CONVERSATION_NOT_FOUND', 'The conversation is unavailable.')
const requireStudent = (user: Identity) => { if (user.role !== 'STUDENT') throw forbidden() }

async function instituteFor(db: PrismaClient, userId: string) {
  const profile = await db.studentProfile.findUnique({
    where: { userId },
    select: { batch: { select: { programme: { select: { instituteId: true } } } } },
  })
  return profile?.batch.programme.instituteId ?? null
}

function safeStoredText(value: string) {
  return value
    .replace(/Bearer\s+[A-Za-z0-9._~-]+/gi, '[redacted credential]')
    .replace(/(password|token|secret|qr(?:credential)?)\s*[:=]\s*\S+/gi, '$1=[redacted]')
}

export async function createStudentConversation(db: PrismaClient, user: Identity) {
  requireStudent(user)
  const instituteId = await instituteFor(db, user.id)
  if (!instituteId) throw new ApiError(403, 'STUDENT_PROFILE_REQUIRED', 'A linked student profile is required to use this assistant.')
  const count = await db.assistantConversation.count({ where: { userId: user.id, instituteId } })
  if (count >= 10) throw new ApiError(409, 'ASSISTANT_CONVERSATION_LIMIT', 'Delete an older assistant conversation before starting another.')
  const conversation = await db.assistantConversation.create({ data: { userId: user.id, instituteId }, select: { id: true, createdAt: true, updatedAt: true } })
  return conversation
}

export async function getLatestStudentConversation(db: PrismaClient, user: Identity) {
  requireStudent(user)
  const instituteId = await instituteFor(db, user.id)
  if (!instituteId) throw new ApiError(403, 'STUDENT_PROFILE_REQUIRED', 'A linked student profile is required to use this assistant.')
  const conversation = await db.assistantConversation.findFirst({
    where: { userId: user.id, instituteId }, orderBy: { updatedAt: 'desc' },
    select: { id: true, updatedAt: true, messages: { orderBy: { createdAt: 'asc' }, take: 40, select: { id: true, role: true, content: true, reply: true, createdAt: true } } },
  })
  return conversation
}

async function ownedConversation(db: PrismaClient, user: Identity, conversationId: string) {
  requireStudent(user)
  const instituteId = await instituteFor(db, user.id)
  if (!instituteId) throw forbidden()
  const conversation = await db.assistantConversation.findFirst({ where: { id: conversationId, userId: user.id, instituteId }, select: { id: true } })
  if (!conversation) throw forbidden()
  return conversation
}

export async function appendStudentMessage(db: PrismaClient, user: Identity, conversationId: string, message: string, locale: AssistantLocale) {
  await ownedConversation(db, user, conversationId)
  const reply = await answerAssistantMessage(db, user, message, locale)
  // Persist only the bounded user message and validated, read-only assistant response.
  const savedReply = { ...reply, conversationPersistence: 'DATABASE' as const }
  const [, assistantMessage] = await db.$transaction([
    db.assistantMessage.create({ data: { conversationId, role: 'USER', content: safeStoredText(message) } }),
    db.assistantMessage.create({ data: { conversationId, role: 'ASSISTANT', content: safeStoredText(reply.message), reply: savedReply } }),
    db.assistantConversation.update({ where: { id: conversationId }, data: { updatedAt: new Date() } }),
  ])
  return { id: assistantMessage.id, reply: savedReply, createdAt: assistantMessage.createdAt }
}

export async function deleteStudentConversation(db: PrismaClient, user: Identity, conversationId: string) {
  await ownedConversation(db, user, conversationId)
  await db.assistantConversation.delete({ where: { id: conversationId } })
}
