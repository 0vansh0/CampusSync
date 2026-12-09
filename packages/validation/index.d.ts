import type { z } from 'zod'

export declare const loginSchema: z.ZodType<{ email: string; password: string }>;
