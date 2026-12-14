import { sendNotification, setVapidDetails } from 'web-push'
import type { CommunicationChannel } from '@prisma/client'
import type { CommunicationProvider, CommunicationProviders, ProviderMessage } from './dispatcher.js'

function required(...values: Array<string | undefined>): boolean {
  return values.every(value => !!value?.trim())
}

function providerError() { throw new Error('ProviderRequestFailed') }

class DryRunProvider implements CommunicationProvider {
  readonly name = 'dry-run-sandbox'
  constructor(private readonly channel: string) {}
  async send(message: ProviderMessage) {
    return { provider: `${this.name}-${this.channel.toLowerCase()}`, messageId: message.deliveryId, simulated: true }
  }
}

class ResendProvider implements CommunicationProvider {
  readonly name = 'resend'
  constructor(private readonly apiKey: string, private readonly from: string) {}
  async send(message: ProviderMessage) {
    const response = await fetch('https://api.resend.com/emails', { method: 'POST', signal: AbortSignal.timeout(8_000),
      headers: { authorization: `Bearer ${this.apiKey}`, 'content-type': 'application/json', 'idempotency-key': message.deliveryId },
      body: JSON.stringify({ from: this.from, to: [message.recipient], subject: message.title, text: message.body }) })
    if (!response.ok) providerError()
    const result = await response.json() as { id?: string }
    return { provider: this.name, messageId: result.id ?? message.deliveryId }
  }
}

class TwilioProvider implements CommunicationProvider {
  readonly name: string
  constructor(private readonly channel: 'SMS' | 'WHATSAPP', private readonly sid: string, private readonly token: string, private readonly from: string) {
    this.name = channel === 'SMS' ? 'twilio-sms' : 'twilio-whatsapp'
  }
  async send(message: ProviderMessage) {
    const url = `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(this.sid)}/Messages.json`
    const form = new URLSearchParams({ To: this.channel === 'WHATSAPP' ? `whatsapp:${message.recipient}` : message.recipient,
      From: this.channel === 'WHATSAPP' ? `whatsapp:${this.from}` : this.from, Body: `${message.title}\n${message.body}`.slice(0, 1500) })
    const response = await fetch(url, { method: 'POST', signal: AbortSignal.timeout(8_000),
      headers: { authorization: `Basic ${Buffer.from(`${this.sid}:${this.token}`).toString('base64')}`, 'content-type': 'application/x-www-form-urlencoded' }, body: form })
    if (!response.ok) providerError()
    const result = await response.json() as { sid?: string }
    return { provider: this.name, messageId: result.sid ?? message.deliveryId }
  }
}

class WebPushProvider implements CommunicationProvider {
  readonly name = 'web-push-vapid'
  constructor(private readonly publicKey: string, private readonly privateKey: string, private readonly subject: string) {
    setVapidDetails(subject, publicKey, privateKey)
  }
  async send(message: ProviderMessage) {
    const subscriptions = message.pushSubscriptions ?? []
    if (!subscriptions.length) providerError()
    const payload = JSON.stringify({ title: message.title.slice(0, 100), body: message.body.slice(0, 240), path: '/student/notifications' })
    const settled = await Promise.allSettled(subscriptions.map(subscription => sendNotification(subscription, payload, { TTL: 3600 })))
    if (!settled.some(result => result.status === 'fulfilled')) providerError()
    return { provider: this.name, messageId: message.deliveryId }
  }
}

/** Providers remain absent unless complete configuration is present. Never logs credentials or payloads. */
export function configuredCommunicationProviders(env: NodeJS.ProcessEnv = process.env): CommunicationProviders {
  const providers: CommunicationProviders = {}
  if (required(env.RESEND_API_KEY, env.NOTIFICATION_FROM_EMAIL)) providers.EMAIL = new ResendProvider(env.RESEND_API_KEY!, env.NOTIFICATION_FROM_EMAIL!)
  if (required(env.TWILIO_ACCOUNT_SID, env.TWILIO_AUTH_TOKEN, env.TWILIO_FROM_NUMBER)) {
    providers.SMS = new TwilioProvider('SMS', env.TWILIO_ACCOUNT_SID!, env.TWILIO_AUTH_TOKEN!, env.TWILIO_FROM_NUMBER!)
    if (env.TWILIO_WHATSAPP_FROM?.trim()) providers.WHATSAPP = new TwilioProvider('WHATSAPP', env.TWILIO_ACCOUNT_SID!, env.TWILIO_AUTH_TOKEN!, env.TWILIO_WHATSAPP_FROM)
  }
  if (required(env.VAPID_PUBLIC_KEY, env.VAPID_PRIVATE_KEY, env.VAPID_SUBJECT)) providers.PUSH = new WebPushProvider(env.VAPID_PUBLIC_KEY!, env.VAPID_PRIVATE_KEY!, env.VAPID_SUBJECT!)
  if (env.NODE_ENV !== 'production' && env.NOTIFICATION_DRY_RUN !== 'false') {
    for (const channel of ['EMAIL', 'SMS', 'WHATSAPP', 'PUSH'] as const) if (!providers[channel]) providers[channel] = new DryRunProvider(channel)
  }
  return providers
}

export function providerAvailable(channel: CommunicationChannel, providers = configuredCommunicationProviders()) {
  return channel !== 'IN_APP' && !!providers[channel] && !providers[channel]?.name.startsWith('dry-run-sandbox')
}
