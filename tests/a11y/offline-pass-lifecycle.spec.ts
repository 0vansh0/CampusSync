import { expect, test, type Page } from '@playwright/test'
import { PrismaClient } from '@prisma/client'

const password = process.env.DEMO_PASSWORD
const qaBusinessNow = new Date('2026-12-01T12:00:00.000Z')
const phaseId = 'demo-dec-2026-phase-2'

if (process.env.QA_ENVIRONMENT !== 'disposable' || !process.env.QA_TEST_RUN_ID || !password || password.length < 12) {
  throw new Error('Offline pass browser verification is restricted to an authorized disposable QA run.')
}

async function signIn(page: Page, email: string) {
  await page.goto('/login')
  const skip = page.getByRole('button', { name: /CampusSync logo reveal/ })
  if (await skip.isVisible().catch(() => false)) await skip.click()
  await page.locator('#email').fill(email)
  await page.locator('#password').fill(password!)
  const responsePromise = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login' && response.request().method() === 'POST')
  await page.getByRole('button', { name: /^sign in$/i }).click()
  const response = await responsePromise
  expect(response.status()).toBe(200)
  const body = await response.json() as { accessToken?: string }
  expect(body.accessToken).toBeTruthy()
  await expect(page).toHaveURL(/\/(student|admin|staff)(\/|$)/, { timeout: 15_000 })
  return body.accessToken!
}

async function offlinePassMetadata(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open('campussync-offline-passes-v1', 1)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    const rows = await new Promise<Array<{ userId: string; instituteId: string; bookingId: string; passId: string; savedAt: string; expiresAt: string }>>((resolve, reject) => {
      const request = db.transaction('passes').objectStore('passes').getAll()
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error)
    })
    db.close()
    return rows.map(({ userId, instituteId, bookingId, passId, savedAt, expiresAt }) => ({ userId, instituteId, bookingId, passId, savedAt, expiresAt }))
  })
}

async function spaNavigate(page: Page, path: string) {
  await page.evaluate(next => {
    window.history.pushState({}, '', next)
    window.dispatchEvent(new PopStateEvent('popstate'))
  }, path)
}

test('issued pass can be explicitly saved and viewed after offline navigation and refresh', async ({ browser, page, baseURL }) => {
  test.setTimeout(180_000)
  const workerPageResponses: Array<{ status: number; contentType: string }> = []
  const workerRegistrationErrors: string[] = []
  const workerConsoleErrors: string[] = []
  const pageErrors: string[] = []
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/sw.js') workerPageResponses.push({ status: response.status(), contentType: response.headers()['content-type'] ?? '' })
  })
  page.on('console', message => {
    if (message.text().includes('offline shell could not be registered')) workerRegistrationErrors.push(message.text().slice(0, 240))
  })
  page.on('pageerror', error => pageErrors.push(`${error.name}: ${error.message.slice(0, 180)}`))
  page.context().on('serviceworker', worker => worker.on('console', message => {
    if (message.type() === 'error') workerConsoleErrors.push(message.text().slice(0, 240))
  }))
  const adminContext = await browser.newContext()
  const adminPage = await adminContext.newPage()
  const token = await signIn(adminPage, 'admin01@campussync.example')
  const clock = await adminPage.request.put(`${baseURL}/api/immersion/admin/demo-clock`, {
    headers: { authorization: `Bearer ${token}` }, data: { now: qaBusinessNow.toISOString() },
  })
  expect(clock.status()).toBe(200)
  await adminContext.close()

  await signIn(page, 'student0001@campussync.example')
  await page.clock.setFixedTime(qaBusinessNow)
  await spaNavigate(page, '/student/accommodation/demo-raman')
  const bed = page.getByRole('button', { name: /^Bed .*Available$/ }).first()
  await expect(bed).toBeEnabled({ timeout: 20_000 })
  await bed.click()
  await page.getByLabel('I have read and agree to the published campus accommodation instructions.').check()
  const holdPromise = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/phases/${phaseId}/bookings/hold`) && response.request().method() === 'POST')
  await page.getByRole('button', { name: /Hold bed for review/ }).click()
  expect((await holdPromise).status()).toBe(201)
  const confirmPromise = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/phases/${phaseId}/bookings/confirm`) && response.request().method() === 'POST')
  await page.getByRole('button', { name: 'Confirm reservation' }).click()
  const confirmation = await confirmPromise
  expect(confirmation.status()).toBe(200)
  const booking = await confirmation.json() as { bookingId?: string }
  expect(booking.bookingId).toBeTruthy()

  await spaNavigate(page, '/student/stay/pass')
  const issuePromise = page.waitForResponse(response => new URL(response.url()).pathname.endsWith(`/student/bookings/${booking.bookingId}/pass/issue`) && response.request().method() === 'POST')
  await page.getByRole('button', { name: /(?:Get|Refresh) QR pass/ }).click()
  expect([200, 201]).toContain((await issuePromise).status())
  await page.getByRole('button', { name: 'Save for offline use' }).click()
  await expect(page.getByRole('button', { name: 'Remove offline copy' })).toBeVisible()
  await expect.poll(async () => (await offlinePassMetadata(page)).length, { timeout: 5_000 }).toBe(1)
  const saved = await offlinePassMetadata(page)
  expect(saved).toHaveLength(1)
  expect(saved[0].bookingId).toBe(booking.bookingId)

  const workerDiagnostics = await page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration('/')
    return {
      origin: location.origin,
      pathname: location.pathname,
      secureContext: isSecureContext,
      scope: registration?.scope ?? null,
      scriptURL: registration?.active?.scriptURL ?? registration?.waiting?.scriptURL ?? registration?.installing?.scriptURL ?? null,
      installingState: registration?.installing?.state ?? null,
      waitingState: registration?.waiting?.state ?? null,
      activeState: registration?.active?.state ?? null,
      controllerURL: navigator.serviceWorker.controller?.scriptURL ?? null,
    }
  })
  console.log(JSON.stringify({ workerDiagnosticsBeforeRefresh: workerDiagnostics }))
  expect(workerDiagnostics.secureContext).toBe(true)
  expect(workerDiagnostics.scope).toBe(new URL('/', baseURL!).href)
  expect(workerDiagnostics.activeState).toBe('activated')
  const qrImages = page.getByRole('img', { name: /QR code|Saved QR image/i })
  await page.screenshot({ path: `${process.env.QA_ARTIFACT_DIR}/offline-pass-online.png`, fullPage: true, mask: [qrImages] })
  await page.reload()
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller), null, { timeout: 15_000 })
  const controllerAfterRefresh = await page.evaluate(() => navigator.serviceWorker.controller?.scriptURL ?? null)
  expect(controllerAfterRefresh).toBe(new URL('/sw.js', baseURL!).href)
  await expect(page.getByRole('button', { name: 'Remove offline copy' })).toBeVisible()

  await page.context().setOffline(true)
  await page.goto('/student/stay/pass')
  await page.reload()
  await expect(page.getByRole('heading', { name: 'Saved Digital Pass' })).toBeVisible({ timeout: 15_000 })
  await expect(page.getByText(/cannot authorize admission/i)).toBeVisible()
  await expect(page.getByText(/Saved .*expires|expired according to this device clock/i)).toBeVisible()
  await page.screenshot({ path: `${process.env.QA_ARTIFACT_DIR}/offline-pass-offline.png`, fullPage: true, mask: [qrImages] })
  await page.clock.setFixedTime(new Date('2030-01-01T00:00:00.000Z'))
  await page.reload()
  await expect(page.getByText(/expired according to this device clock/i)).toBeVisible()
  await expect(page.locator('#pass-qr')).toBeHidden()
  await page.screenshot({ path: `${process.env.QA_ARTIFACT_DIR}/offline-pass-expired.png`, fullPage: true })
  await page.context().setOffline(false)

  const cacheKeys = await page.evaluate(async () => {
    const names = await caches.keys()
    const entries = await Promise.all(names.map(async name => ({
      name,
      urls: (await (await caches.open(name)).keys()).map(request => new URL(request.url).pathname),
    })))
    return entries
  })
  expect(cacheKeys.every(cache => cache.urls.every(path => !path.startsWith('/api/')))).toBe(true)
  const databaseUrl = new URL(process.env.DATABASE_URL!)
  expect(decodeURIComponent(databaseUrl.pathname.slice(1))).toBe(process.env.QA_DATABASE_NAME)
  expect(databaseUrl.hostname).toBe('127.0.0.1')
  const db = new PrismaClient()
  try {
    expect(await db.studentBooking.count({ where: { id: booking.bookingId, status: 'CONFIRMED' } })).toBe(1)
    expect(await db.digitalAllotmentPass.count({ where: { bookingId: booking.bookingId, status: 'ACTIVE' } })).toBe(1)
  } finally { await db.$disconnect() }
  const workerScriptProbe = await page.request.get(new URL('/sw.js', baseURL!).href)
  expect(workerScriptProbe.status()).toBe(200)
  expect(workerScriptProbe.headers()['content-type']).toContain('javascript')
  expect(workerRegistrationErrors).toHaveLength(0)
  expect(workerConsoleErrors).toHaveLength(0)
  expect(pageErrors).toHaveLength(0)
  console.log(JSON.stringify({ offlinePassEvidence: { runId: process.env.QA_TEST_RUN_ID, bookingCommitted: true, passIssued: true, savedMetadata: saved[0], workerDiagnostics, controllerAfterRefresh, workerScriptProbe: { status: workerScriptProbe.status(), contentType: workerScriptProbe.headers()['content-type'] }, pageWorkerResponses: workerPageResponses, workerRegistrationErrors, workerConsoleErrors, pageErrors, offlineNavigationAndRefresh: true, cacheKeys } }))
})
