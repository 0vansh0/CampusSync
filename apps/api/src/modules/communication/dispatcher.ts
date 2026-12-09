import type { CommunicationChannel, PrismaClient } from '@prisma/client'

export type ProviderMessage = {
  /** Stable for the lifetime of one delivery; adapters should use it for provider idempotency when available. */
  deliveryId: string
  recipient: string
  title: string
  body: string
}

export type ProviderResult = { provider: string; messageId: string }

export interface CommunicationProvider {
  readonly name: string
  send(message: ProviderMessage): Promise<ProviderResult>
}

export type CommunicationProviders = Partial<Record<Exclude<CommunicationChannel, 'IN_APP'>, CommunicationProvider>>

type ClaimedDelivery = {
  id: string
  channel: Exclude<CommunicationChannel, 'IN_APP'>
  attempts: number
  email: string
  phone: string | null
  title: string
  body: string
}

const maximumAttempts = 5

/** Claims in PostgreSQL, sends outside the transaction, and records bounded retries. */
export async function dispatchCommunicationBatch(db: PrismaClient, providers: CommunicationProviders = {}, now = new Date()) {
  const claimed = await db.$transaction(async tx => {
    const expiredLease = new Date(now.getTime() - 2 * 60_000)
    await tx.notificationDelivery.updateMany({
      where: { status: 'PROCESSING', attempts: { gte: maximumAttempts }, claimedAt: { lt: expiredLease } },
      data: { status: 'FAILED', claimedAt: null, lastErrorCode: 'CLAIM_LEASE_EXPIRED_RETRY_LIMIT' },
    })
    await tx.notificationDelivery.updateMany({
      where: { status: 'PROCESSING', attempts: { lt: maximumAttempts }, claimedAt: { lt: expiredLease } },
      data: { status: 'PENDING', claimedAt: null, lastErrorCode: 'CLAIM_LEASE_EXPIRED' },
    })
    const rows = await tx.$queryRaw<ClaimedDelivery[]>`
      SELECT d."id", d."channel", d."attempts", u."email", u."deskPhone" AS "phone", n."title", n."body"
      FROM "NotificationDelivery" d
      JOIN "Notification" n ON n."id" = d."notificationId"
      JOIN "User" u ON u."id" = n."userId"
      JOIN "CommunicationPreference" p ON p."userId" = u."id"
      WHERE d."status" = 'PENDING'::"CommunicationDeliveryStatus"
        AND d."channel" <> 'IN_APP'::"CommunicationChannel"
        AND d."availableAt" <= ${now}
        AND d."attempts" < ${maximumAttempts}
        AND ((d."channel" = 'EMAIL'::"CommunicationChannel" AND p."emailEnabled" AND p."emailConsentAt" IS NOT NULL AND p."emailVerifiedAt" IS NOT NULL)
          OR (d."channel" = 'SMS'::"CommunicationChannel" AND p."smsEnabled" AND p."smsConsentAt" IS NOT NULL AND p."phoneVerifiedAt" IS NOT NULL AND u."deskPhone" IS NOT NULL)
          OR (d."channel" = 'WHATSAPP'::"CommunicationChannel" AND p."whatsappEnabled" AND p."whatsappConsentAt" IS NOT NULL AND p."phoneVerifiedAt" IS NOT NULL AND u."deskPhone" IS NOT NULL))
      ORDER BY d."availableAt", d."id"
      FOR UPDATE OF d SKIP LOCKED
      LIMIT 25
    `
    if (rows.length) await tx.notificationDelivery.updateMany({ where: { id: { in: rows.map(row => row.id) }, status: 'PENDING' }, data: { status: 'PROCESSING', claimedAt: now, attempts: { increment: 1 } } })
    return rows.map(row => ({ ...row, attempts: row.attempts + 1 }))
  })

  for (const delivery of claimed) {
    const provider = providers[delivery.channel]
    if (!provider) {
      await db.notificationDelivery.update({ where: { id: delivery.id }, data: { status: 'SUPPRESSED', claimedAt: null, lastErrorCode: 'PROVIDER_NOT_CONFIGURED' } })
      continue
    }
    const preference = await db.communicationPreference.findFirst({ where: {
      user: { notifications: { some: { deliveries: { some: { id: delivery.id } } } } },
      ...(delivery.channel === 'EMAIL' ? { emailEnabled: true, emailVerifiedAt: { not: null }, emailConsentAt: { not: null } }
        : delivery.channel === 'SMS' ? { smsEnabled: true, phoneVerifiedAt: { not: null }, smsConsentAt: { not: null } }
          : { whatsappEnabled: true, phoneVerifiedAt: { not: null }, whatsappConsentAt: { not: null } }),
    } })
    const recipient = delivery.channel === 'EMAIL' ? delivery.email : delivery.phone
    if (!preference || !recipient) {
      await db.notificationDelivery.update({ where: { id: delivery.id }, data: { status: 'SUPPRESSED', claimedAt: null, lastErrorCode: 'CONTACT_OR_CONSENT_UNAVAILABLE' } })
      continue
    }
    try {
      const sent = await provider.send({ deliveryId: delivery.id, recipient, title: delivery.title, body: delivery.body })
      await db.notificationDelivery.update({ where: { id: delivery.id }, data: { status: 'SENT', provider: sent.provider, providerMessageId: sent.messageId, sentAt: new Date(), claimedAt: null, lastErrorCode: null } })
    } catch {
      const terminal = delivery.attempts >= maximumAttempts
      const backoffMs = Math.min(6 * 60 * 60_000, 30_000 * (2 ** (delivery.attempts - 1)))
      await db.notificationDelivery.update({ where: { id: delivery.id }, data: {
        status: terminal ? 'FAILED' : 'PENDING', availableAt: new Date(Date.now() + backoffMs), claimedAt: null,
        lastErrorCode: terminal ? 'PROVIDER_RETRY_LIMIT' : 'PROVIDER_TEMPORARY_FAILURE',
      } })
    }
  }
  return claimed.length
}
