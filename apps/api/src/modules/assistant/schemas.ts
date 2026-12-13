import { z } from 'zod'

export const assistantInputSchema = z.object({
  message: z.string().trim().min(1).max(1200),
  locale: z.enum(['en', 'hi', 'hinglish']).default('en'),
}).strict()

export const assistantMessageSchema = assistantInputSchema
export const assistantCreateConversationSchema = z.object({}).strict()
export const assistantConversationIdSchema = z.string().cuid().max(32)
const emptyToolArguments = z.object({}).strict()
export const studentToolInvocationSchema = z.discriminatedUnion('tool', [
  z.object({ tool: z.literal('getMyBooking'), arguments: emptyToolArguments }).strict(),
  z.object({ tool: z.literal('getMyProfile'), arguments: emptyToolArguments }).strict(),
  z.object({ tool: z.literal('getMyPhase'), arguments: emptyToolArguments }).strict(),
  z.object({ tool: z.literal('getMyDigitalPassStatus'), arguments: emptyToolArguments }).strict(),
  z.object({ tool: z.literal('getEligibleAccommodation'), arguments: emptyToolArguments }).strict(),
  z.object({ tool: z.literal('searchApprovedPolicies'), arguments: emptyToolArguments }).strict(),
])

export const assistantReplySchema = z.object({
  responseId: z.string().uuid(),
  mode: z.enum(['STUDENT_ASSISTANT', 'ADMIN_COPILOT', 'STAFF_ASSISTANT']),
  provider: z.object({ configured: z.literal(false), provider: z.null(), status: z.literal('NOT_CONFIGURED'), message: z.string().max(240) }).strict(),
  tool: z.string().max(60).nullable(),
  title: z.string().min(1).max(120),
  message: z.string().max(6000),
  source: z.object({ label: z.string().max(160), observedAt: z.string().datetime() }).strict(),
  action: z.object({ label: z.string().max(100), to: z.enum(['/admin/immersions', '/staff/check-in', '/staff/check-out', '/staff/hostel', '/student/accommodation', '/student/bookings', '/student/profile', '/student/stay/pass']) }).strict().nullable(),
  readOnly: z.literal(true),
  conversationPersistence: z.enum(['NONE', 'DATABASE']),
}).strict()

export type AssistantInput = z.output<typeof assistantInputSchema>
