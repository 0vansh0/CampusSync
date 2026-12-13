export type ProviderReadiness = {
  configured: false
  provider: null
  status: 'NOT_CONFIGURED'
  message: string
}

export interface AssistantProvider {
  readiness(): ProviderReadiness
}

/** External calls stay disabled until a provider and data policy are approved. */
export const assistantProvider: AssistantProvider = {
  readiness: () => ({
    configured: false,
    provider: null,
    status: 'NOT_CONFIGURED',
    message: 'AI generation is not configured. The live-data guide can still answer supported read-only questions.',
  }),
}
