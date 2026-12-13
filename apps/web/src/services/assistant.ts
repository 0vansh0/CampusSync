import { authorized } from './api'

export type AssistantLocale = 'en' | 'hi' | 'hinglish'
export type AssistantMode = 'STUDENT_ASSISTANT' | 'ADMIN_COPILOT' | 'STAFF_ASSISTANT'
export type AssistantReply = {
  responseId: string
  mode: AssistantMode
  provider: { configured: false; provider: null; status: 'NOT_CONFIGURED'; message: string }
  tool: string | null
  title: string
  message: string
  source: { label: string; observedAt: string }
  action: { label: string; to: string } | null
  readOnly: true
  conversationPersistence: 'NONE' | 'DATABASE'
}

export type AssistantConversation = {
  id: string
  updatedAt: string
  messages: { id: string; role: 'USER' | 'ASSISTANT'; content: string; reply: AssistantReply | null; createdAt: string }[]
} | null

export function getLatestAssistantConversation(signal?: AbortSignal) {
  return authorized<AssistantConversation>('/assistant/conversations/latest', { signal })
}

export function createAssistantConversation(signal?: AbortSignal) {
  return authorized<{ id: string }>('/assistant/conversations', { method: 'POST', body: '{}', signal })
}

export function removeAssistantConversation(id: string) {
  return authorized<void>(`/assistant/conversations/${encodeURIComponent(id)}`, { method: 'DELETE' })
}

export function askAssistant(message: string, locale: AssistantLocale, signal: AbortSignal) {
  return authorized<AssistantReply>('/assistant/respond', { method: 'POST', body: JSON.stringify({ message, locale }), signal })
}

export function sendAssistantConversationMessage(conversationId: string, message: string, locale: AssistantLocale, signal: AbortSignal) {
  return authorized<{ id: string; reply: AssistantReply; createdAt: string }>(`/assistant/conversations/${encodeURIComponent(conversationId)}/messages`, { method: 'POST', body: JSON.stringify({ message, locale }), signal })
}
