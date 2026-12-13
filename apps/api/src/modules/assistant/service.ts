import { randomUUID } from 'node:crypto'
import type { PrismaClient } from '@prisma/client'
import type { Identity } from '@campussync/shared'
import { assistantProvider } from './provider.js'
import { assistantReplySchema } from './schemas.js'
import { availableAssistantTools, executeAssistantTool, resolveAssistantTool, type AssistantLocale, type AssistantToolId, type AssistantToolResult } from './tools.js'
import { recordAssistantUsage } from './usage.js'
import { studentToolInvocationSchema } from './schemas.js'

const modeFor = (role: Identity['role']) => role === 'STUDENT' ? 'STUDENT_ASSISTANT' : role === 'ADMIN' ? 'ADMIN_COPILOT' : 'STAFF_ASSISTANT'

export type AssistantRequest = { db: PrismaClient; user: Identity; message: string; locale: AssistantLocale }
export type AssistantAdapterResult = { tool: string | null; result: AssistantToolResult }
export interface AssistantAdapter { answer(request: AssistantRequest): Promise<AssistantAdapterResult> }

/** Deterministic local adapter: routes to authorized canonical read services; it does not generate with an LLM. */
export const deterministicAssistantAdapter: AssistantAdapter = {
  async answer({ db, user, message, locale }) {
    const selectedTool = resolveAssistantTool(user.role, message)
    const allowed = availableAssistantTools(user.role)
    const invocation = user.role === 'STUDENT' && selectedTool
      ? studentToolInvocationSchema.safeParse({ tool: selectedTool, arguments: {} })
      : null
    const tool: AssistantToolId | null = user.role === 'STUDENT' ? (invocation?.success ? invocation.data.tool : null) : selectedTool
    const result = tool && allowed.includes(tool)
      ? await executeAssistantTool(db, user, tool, locale, message)
      : {
        title: 'CampusSync guide',
        text: locale === 'hi' ? 'मैं इस प्रश्न का सुरक्षित उत्तर अभी नहीं दे सकता। पोर्टल में संबंधित कार्यप्रवाह खोलें।' : locale === 'hinglish' ? 'Main is sawal ka safe answer abhi nahi de sakta. Portal mein related workflow kholen.' : 'I cannot answer that safely right now. Open the relevant portal workflow for authoritative information.',
        source: 'CampusSync live-data guide', observedAt: new Date().toISOString(),
      }
    return { tool, result }
  },
}

export async function answerAssistantMessage(db: PrismaClient, user: Identity, message: string, locale: AssistantLocale) {
  const { tool: safeToolId, result } = await deterministicAssistantAdapter.answer({ db, user, message, locale })
  recordAssistantUsage(user.role)
  return assistantReplySchema.parse({
    responseId: randomUUID(),
    mode: modeFor(user.role),
    provider: assistantProvider.readiness(),
    tool: safeToolId,
    title: result.title,
    message: result.text,
    source: { label: result.source, observedAt: result.observedAt },
    action: result.action ?? null,
    readOnly: true as const,
    conversationPersistence: 'NONE' as const,
  })
}
