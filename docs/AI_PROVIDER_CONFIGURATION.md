# Assistant Provider Configuration

## Current state

Provider readiness is `NOT_CONFIGURED`. The backend provider abstraction in `apps/api/src/modules/assistant/provider.ts` always reports disabled and performs no network requests. There are no provider API keys, model IDs, endpoint URLs, or billing settings in environment configuration. The UI explicitly says “AI unavailable · live data only”; it does not present deterministic answers as generated AI.

## Enabling a provider later

Provider activation is intentionally out of scope for AI.1. Before implementation, approve a provider and data-handling policy that defines permitted fields, retention, region, subprocessors, training use, deletion, incident handling, and spending caps. Then add a provider adapter with bounded timeouts, cancellation, output validation, usage accounting, retry limits, and a disabled-by-default configuration. Never send authentication tokens, raw QR credentials, unrelated student data, or whole institute datasets.

No provider was configured, contacted, or tested in this milestone. No paid infrastructure was provisioned.
