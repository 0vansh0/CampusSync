import { expect, test, type Browser, type BrowserContext, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'
import { io } from 'socket.io-client'

const password = process.env.DEMO_PASSWORD
// Phase 2 booking closes when the stay begins; keep QA time inside the
// configured booking window while the accommodation dates remain unchanged.
const qaBusinessNow = new Date('2026-12-01T12:00:00.000Z')
const phaseId = 'demo-dec-2026-phase-2'
const eventId = 'demo-dec-2026-immersion'

if (process.env.QA_ENVIRONMENT !== 'disposable' || !process.env.QA_TEST_RUN_ID || !password || password.length < 12) {
  throw new Error('Realtime browser verification is restricted to an authorized disposable QA run.')
}

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  const splashSkip = page.getByRole('button', { name: /CampusSync logo reveal/ })
  if (await splashSkip.isVisible().catch(() => false)) await splashSkip.click()
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password!)
  const loginResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login' && response.request().method() === 'POST')
  await page.getByRole('button', { name: /^sign in$/i }).click()
  const response = await loginResponse
  expect(response.status()).toBe(200)
  const body = await response.json() as { accessToken?: string }
  expect(body.accessToken).toBeTruthy()
  await expect(page).toHaveURL(/\/(student|admin|staff)(\/|$)/, { timeout: 15_000 })
  return body.accessToken!
}

async function newAuthenticatedPage(browser: Browser, email: string): Promise<{ context: BrowserContext; page: Page; token: string }> {
  const context = await browser.newContext()
  const page = await context.newPage()
  const token = await signIn(page, email)
  // Align browser-only booking-window labels/countdown with the server's QA
  // business clock; fixed time leaves real timers and security checks intact.
  await page.clock.setFixedTime(qaBusinessNow)
  return { context, page, token }
}

async function spaNavigate(page: Page, path: string) {
  await page.evaluate(next => {
    window.history.pushState({}, '', next)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

test('committed synthetic booking propagates to independent authorized portals without refresh', async ({ browser, baseURL }) => {
  test.setTimeout(180_000)
  const contexts: BrowserContext[] = []
  let unauthorizedSocket: ReturnType<typeof io> | null = null
  try {
    const admin = await newAuthenticatedPage(browser, 'admin01@campussync.example')
    contexts.push(admin.context)
    const clockResponse = await admin.page.request.put(`${baseURL}/api/immersion/admin/demo-clock`, {
      headers: { authorization: `Bearer ${admin.token}` }, data: { now: qaBusinessNow.toISOString() },
    })
    expect(clockResponse.status()).toBe(200)

    const adminBookings = admin.page
    await spaNavigate(adminBookings, `/admin/immersions/bookings?eventId=${eventId}`)
    // Keep one browser session per context. Opening a second app tab with the
    // same rotating refresh cookie races the refresh endpoint and may revoke
    // one tab's session; model independent observers as independent logins.
    const adminDashboardAuth = await newAuthenticatedPage(browser, 'admin01@campussync.example')
    contexts.push(adminDashboardAuth.context)
    const adminDashboard = adminDashboardAuth.page

    const staff = await newAuthenticatedPage(browser, 'staff01@campussync.example')
    contexts.push(staff.context)

    const studentA = await newAuthenticatedPage(browser, 'student0001@campussync.example')
    contexts.push(studentA.context)
    const studentB = await newAuthenticatedPage(browser, 'student0002@campussync.example')
    contexts.push(studentB.context)
    const unrelated = await newAuthenticatedPage(browser, 'student0004@campussync.example')
    contexts.push(unrelated.context)
    const unauthorizedEvents: string[] = []
    unauthorizedSocket = io(new URL(baseURL!).origin, { path: '/socket.io', transports: ['websocket'], auth: { token: unrelated.token } })
    unauthorizedSocket.on('domain:event', event => { if (typeof event?.id === 'string') unauthorizedEvents.push(event.id) })
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Unrelated synthetic student Socket.IO subscription was not established.')), 10_000)
      unauthorizedSocket.once('subscriptions:ready', () => { clearTimeout(timer); resolve() })
      unauthorizedSocket.once('connect_error', error => { clearTimeout(timer); reject(error) })
    })

    const inventoryPath = '/student/accommodation/demo-raman'
    await Promise.all([
      spaNavigate(studentA.page, inventoryPath),
      spaNavigate(studentB.page, inventoryPath),
    ])
    for (const [name, observer] of [['administrator reservations', adminBookings], ['administrator dashboard', adminDashboard], ['staff queue', staff.page]] as const) {
      await expect(observer.getByText('Live updates', { exact: true }), `${name} stays authenticated and establishes its authorized live subscription at ${observer.url()}`).toBeVisible({ timeout: 25_000 })
    }
    await expect(adminBookings.getByText('No booking records exist for this immersion yet.')).toBeVisible()
    await expect(adminDashboard.getByText('Confirmed bookings', { exact: true })).toBeVisible()
    await expect(staff.page.getByRole('region', { name: 'Expected arrivals' })).toBeVisible()
    await expect(studentA.page.getByRole('heading', { name: 'Phase 2' })).toBeVisible()

    const bedA = studentA.page.getByRole('button', { name: /^Bed .*Available$/ }).first()
    await expect(bedA).toBeEnabled({ timeout: 20_000 })
    const bedLabel = (await bedA.getAttribute('aria-label'))!.split(':')[0].replace('Bed ', '')
    const roomA = bedA.locator('xpath=ancestor::article')
    const roomName = (await roomA.getByRole('link').textContent())?.trim()
    expect(roomName).toMatch(/^Room /)
    const roomB = studentB.page.getByRole('article').filter({ has: studentB.page.getByRole('link', { name: roomName!, exact: true }) })
    const bedB = roomB.getByRole('button', { name: new RegExp(`^Bed ${bedLabel}:`) })
    await expect(bedB).toBeEnabled({ timeout: 20_000 })

    await bedA.click()
    await studentA.page.getByLabel('I have read and agree to the published campus accommodation instructions.').check()
    const holdResponse = studentA.page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/phases/${phaseId}/bookings/hold`) && response.request().method() === 'POST')
    await studentA.page.getByRole('button', { name: /Hold bed for review/ }).click()
    const hold = await holdResponse
    expect(hold.status()).toBe(201)
    await expect(bedB).toBeDisabled({ timeout: 10_000 })

    // Exercise real browser-network loss for observer tabs. The student who
    // owns the booking remains connected; observers must reconcile from the
    // authoritative API after their sockets and HTTP requests reconnect.
    await Promise.all([admin.context.setOffline(true), adminDashboardAuth.context.setOffline(true), staff.context.setOffline(true), studentB.context.setOffline(true)])
    await expect(adminBookings.getByText('Updates delayed', { exact: true })).toBeVisible({ timeout: 10_000 })

    await expect(studentA.page.getByRole('heading', { name: 'Review your reservation' })).toBeVisible()
    const confirmationResponse = studentA.page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/phases/${phaseId}/bookings/confirm`) && response.request().method() === 'POST')
    await studentA.page.getByRole('button', { name: 'Confirm reservation' }).click()
    const confirmed = await confirmationResponse
    expect(confirmed.status()).toBe(200)
    const confirmationResponseAt = Date.now()
    const result = await confirmed.json() as { bookingId?: string; reference?: string | null }
    expect(result.bookingId).toBeTruthy()

    // Exercise the explicit offline-pass path using the pass issued by this
    // committed booking, then reload the real route with the service worker
    // serving the offline shell. The QR payload itself is never logged.
    await spaNavigate(studentA.page, '/student/stay/pass')
    const issuePass = studentA.page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/student/bookings/${result.bookingId}/pass/issue`) && response.request().method() === 'POST')
    await studentA.page.getByRole('button', { name: 'Get QR pass' }).click()
    expect((await issuePass).status()).toBe(201)
    const saveOffline = studentA.page.getByRole('button', { name: 'Save for offline use' })
    await expect(saveOffline).toBeVisible({ timeout: 10_000 })
    await saveOffline.click()
    await expect(studentA.page.getByRole('button', { name: 'Remove offline copy' })).toBeVisible()
    const storedPass = await studentA.page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const request = indexedDB.open('campussync-offline-passes-v1', 1)
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      const records = await new Promise<Array<{ userId: string; instituteId: string; bookingId: string; passId: string; savedAt: string; expiresAt: string }>>((resolve, reject) => {
        const request = db.transaction('passes').objectStore('passes').getAll()
        request.onsuccess = () => resolve(request.result)
        request.onerror = () => reject(request.error)
      })
      db.close()
      return records.map(({ userId, instituteId, bookingId, passId, savedAt, expiresAt }) => ({ userId, instituteId, bookingId, passId, savedAt, expiresAt }))
    })
    expect(storedPass).toHaveLength(1)
    expect(storedPass[0].bookingId).toBe(result.bookingId)
    await studentA.page.waitForFunction(async () => {
      const registration = await navigator.serviceWorker.getRegistration()
      return registration?.active?.state === 'activated'
    }, null, { timeout: 15_000 })
    await studentA.page.reload()
    await expect(studentA.page.getByRole('button', { name: 'Remove offline copy' })).toBeVisible({ timeout: 15_000 })
    await studentA.page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 10_000 })
    await studentA.context.setOffline(true)
    await studentA.page.reload()
    await expect(studentA.page.getByRole('heading', { name: 'Saved Digital Pass' })).toBeVisible({ timeout: 10_000 })
    await expect(studentA.page.getByText(/cannot authorize admission/i)).toBeVisible()
    await studentA.context.setOffline(false)

    await Promise.all([admin.context.setOffline(false), adminDashboardAuth.context.setOffline(false), staff.context.setOffline(false), studentB.context.setOffline(false)])
    for (const [name, observer] of [['administrator reservations', adminBookings], ['administrator dashboard', adminDashboard], ['staff queue', staff.page]] as const) {
      await expect(observer.getByText('Live updates', { exact: true }), `${name} reauthenticates subscriptions after network recovery`).toBeVisible({ timeout: 25_000 })
    }

    await expect(adminBookings.getByText('Demo Student 0001', { exact: true })).toBeVisible({ timeout: 15_000 })
    await expect(adminBookings.getByRole('term').filter({ hasText: 'Confirmed' })).toBeVisible()
    const dashboardMetric = adminDashboard.getByRole('article').filter({ hasText: 'Confirmed bookings' }).locator('p').nth(1)
    await expect(dashboardMetric).toHaveText('1', { timeout: 15_000 })
    await expect(staff.page.getByText('Demo Student 0001', { exact: false })).toBeVisible({ timeout: 15_000 })
    await expect(staff.page.getByText('Expected arrival', { exact: true })).toBeVisible()
    await expect(bedB).toBeDisabled({ timeout: 15_000 })
    const renderedAt = Date.now()
    const databaseUrl = new URL(process.env.DATABASE_URL!)
    expect(decodeURIComponent(databaseUrl.pathname.slice(1))).toBe(process.env.QA_DATABASE_NAME)
    expect(databaseUrl.hostname).toBe('127.0.0.1')
    const db = new PrismaClient()
    let outbox: { createdAt: Date; publishedAt: Date | null } | null = null
    try {
      const deadline = Date.now() + 8_000
      while (Date.now() < deadline) {
        outbox = await db.realtimeOutbox.findFirst({ where: { aggregateId: result.bookingId, type: 'reservation.confirmed' }, select: { createdAt: true, publishedAt: true } })
        if (outbox?.publishedAt) break
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      expect(outbox?.publishedAt).toBeTruthy()

      // Requeue the same already-published outbox event identities in the
      // isolated QA database. This is controlled at the DB test harness, not
      // exposed through an application endpoint. It exercises at-least-once
      // duplicate delivery and delivery of older hold state after confirmation.
      const events = await db.realtimeOutbox.findMany({
        where: { aggregateId: result.bookingId, type: { in: ['hold.created', 'reservation.confirmed'] }, publishedAt: { not: null } },
        select: { id: true, type: true, createdAt: true }, orderBy: { createdAt: 'asc' },
      })
      expect(events.map(event => event.type)).toEqual(expect.arrayContaining(['hold.created', 'reservation.confirmed']))
      await db.realtimeOutbox.updateMany({ where: { id: { in: events.map(event => event.id) } }, data: { publishedAt: null, lockedUntil: null, availableAt: new Date() } })
      const republishDeadline = Date.now() + 8_000
      while (Date.now() < republishDeadline) {
        const pending = await db.realtimeOutbox.count({ where: { id: { in: events.map(event => event.id) }, publishedAt: null } })
        if (pending === 0) break
        await new Promise(resolve => setTimeout(resolve, 100))
      }
      expect(await db.realtimeOutbox.count({ where: { id: { in: events.map(event => event.id) }, publishedAt: null } })).toBe(0)
    } finally { await db.$disconnect() }
    await expect(adminBookings.getByText('Demo Student 0001', { exact: true })).toHaveCount(1)
    await expect(dashboardMetric).toHaveText('1')
    await expect(bedB).toBeDisabled()
    await new Promise(resolve => setTimeout(resolve, 1500))
    expect(unauthorizedEvents).toHaveLength(0)

    await expect(unrelated.page.getByText('Demo Student 0001', { exact: true })).toHaveCount(0)
    await expect(unrelated.page).toHaveURL(/\/student\/overview$/)
    console.log(JSON.stringify({
      realtimeEvidence: {
        runId: process.env.QA_TEST_RUN_ID,
        event: 'reservation.confirmed',
        bookingId: result.bookingId,
        reference: result.reference ?? null,
        outboxCreatedAt: outbox?.createdAt.toISOString(),
        confirmationResponseAt: new Date(confirmationResponseAt).toISOString(),
        renderedAt: new Date(renderedAt).toISOString(),
        outboxPersistedToRenderMs: outbox ? renderedAt - outbox.createdAt.getTime() : null,
        adminReservationVisible: true,
        adminConfirmedMetricUpdated: true,
        assignedStaffExpectedArrivalVisible: true,
        secondStudentBedUnavailable: true,
        unrelatedStudentPrivateRecordVisible: false,
        unrelatedStudentEventCount: unauthorizedEvents.length,
      },
    }))
  } finally {
    unauthorizedSocket?.disconnect()
    await Promise.all(contexts.map(context => context.close()))
  }
})
