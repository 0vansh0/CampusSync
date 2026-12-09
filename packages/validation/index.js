import { z } from 'zod'

export const loginSchema = z.object({
  // Accept either an institute email address or a student registration ID.
  // Normalize both to avoid case-sensitive demo and institutional lookups.
  email: z.string().trim().toLowerCase().min(1).max(254),
  password: z.string().min(1).max(128),
}).strict()
