import { expect, test, type Page, type TestInfo } from '@playwright/test'

const password = process.env.DEMO_PASSWORD
const appOrigin = process.env.QA_APP_ORIGIN ?? 'http://127.0.0.1:5175'
if (process.env.QA_ENVIRONMENT !== 'disposable' || !process.env.QA_TEST_RUN_ID) {
  throw new Error('Student assistant browser coverage must run through the disposable QA runner.')
}
if (!password || password.length < 12) throw new Error('Disposable browser tests require the synthetic DEMO_PASSWORD.')

type Login = { accessToken: string }
type Booking = { id: string; reference: string }
type Phase = { phase: { id: string; name: string } }

async function signIn(page: Page, account: string): Promise<string> {
  await page.goto('/login')
  await page.locator('#email').fill(`${account}@campussync.example`)
  await page.locator('#password').fill(password!)
  const loginResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/auth/login')
  await page.getByRole('button', { name: /^sign in$/i }).click()
  const response = await loginResponse
  expect(response.status()).toBe(200)
  const session = await response.json() as Login
  expect(session.accessToken).toBeTruthy()
  await expect(page).toHaveURL(/\/student\/overview|\/admin|\/staff/, { timeout: 20_000 })
  return `Bearer ${session.accessToken}`
}

async function authorizedGet<T>(page: Page, token: string, path: string): Promise<T> {
  const response = await page.request.get(new URL(path, appOrigin).toString(), { headers: { Authorization: token } })
  expect(response.status()).toBe(200)
  return await response.json() as T
}

async function openStudentAssistant(page: Page) {
  await page.getByRole('button', { name: 'CampusSync Assistant' }).click()
  await expect(page.getByRole('heading', { name: 'CampusSync Assistant' })).toBeVisible()
}

async function sendQuestion(page: Page, question: string) {
  const textbox = page.getByRole('textbox', { name: 'Ask a question…' })
  await textbox.fill(question)
  const responsePromise = page.waitForResponse(response => /\/api\/assistant\/conversations\/[^/]+\/messages$/.test(new URL(response.url()).pathname))
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  const response = await responsePromise
  expect(response.status()).toBe(201)
  const result = await response.json() as { reply: { message: string; tool: string | null; source: { label: string; observedAt: string }; action: { to: string } | null } }
  return { result, article: page.getByRole('log').locator('article').last() }
}

test.afterEach(async ({ page }, testInfo: TestInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return
  try {
    await testInfo.attach('student-assistant-failure-screenshot', {
      body: await page.screenshot({ fullPage: true }), contentType: 'image/png',
    })
  } catch { /* the page may have closed before the failure attachment */ }
})

test('student assistant uses owned booking, phase, pass and availability and restores history without cross-account data', async ({ page, browser }) => {
  const tokenA = await signIn(page, 'student0001')
  const bookingResponse = await authorizedGet<{ items: Booking[] }>(page, tokenA, '/api/immersion/student/bookings')
  const bookingA = bookingResponse.items[0]
  expect(bookingA?.reference).toBeTruthy()

  const phases = await authorizedGet<{ items: Phase[] }>(page, tokenA, '/api/immersion/student/phases')
  expect(phases.items.length).toBeGreaterThan(0)
  const availability = await Promise.all(phases.items.slice(0, 3).map(phase =>
    authorizedGet<{ hostels: Array<{ availableBeds: number }> }>(page, tokenA, `/api/immersion/student/phases/${phase.phase.id}/availability?limit=100`)))
  const expectedAvailable = availability.map(item => item.hostels.reduce((total, hostel) => total + hostel.availableBeds, 0))

  await openStudentAssistant(page)
  await expect(page.getByRole('log')).toContainText('Ask a question or choose a suggestion.')

  const bookingReply = await sendQuestion(page, 'Show my booking')
  expect(bookingReply.result.tool).toBe('getMyBooking')
  expect(bookingReply.result.message).toContain(bookingA.reference)
  await expect(bookingReply.article).toContainText(bookingA.reference)
  await expect(bookingReply.article).toContainText('Source:')
  await expect(bookingReply.article).toContainText('Updated')
  expect(bookingReply.result.source.observedAt).toMatch(/^\d{4}-\d\d-\d\dT/)
  expect(bookingReply.result.action?.to).toBe('/student/bookings')
  await expect(bookingReply.article.getByRole('link')).toHaveAttribute('href', '/student/bookings')
  const conversationA = await authorizedGet<{ id: string }>(page, tokenA, '/api/assistant/conversations/latest')
  expect(conversationA.id).toBeTruthy()

  const phaseReply = await sendQuestion(page, 'Show my phase schedule')
  expect(phaseReply.result.tool).toBe('getMyPhase')
  expect(phases.items.some(phase => phaseReply.result.message.includes(phase.phase.name))).toBe(true)

  const passReply = await sendQuestion(page, 'Check my Digital Pass status')
  expect(passReply.result.tool).toBe('getMyDigitalPassStatus')
  expect(passReply.result.message).toMatch(/pass status|credential|admission/i)
  expect(JSON.stringify(passReply.result)).not.toMatch(/"(?:qrToken|qrCredential|qrDataUrl|token|credential|secret)"\s*:/i)

  const delayedMessages = async (route: import('@playwright/test').Route) => {
    await new Promise(resolve => setTimeout(resolve, 300))
    await route.continue()
  }
  await page.route('**/api/assistant/conversations/*/messages', delayedMessages)
  const availabilityQuestion = page.getByRole('textbox', { name: 'Ask a question…' }).fill('Find eligible accommodation')
  await availabilityQuestion
  const availabilityResponse = page.waitForResponse(response => /\/api\/assistant\/conversations\/[^/]+\/messages$/.test(new URL(response.url()).pathname))
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Checking current information')
  const response = await availabilityResponse
  expect(response.status()).toBe(201)
  const availabilityReply = await response.json() as { reply: { tool: string; message: string } }
  expect(availabilityReply.reply.tool).toBe('getEligibleAccommodation')
  for (const available of expectedAvailable) {
    expect(availabilityReply.reply.message).toContain(`${available} currently available compatible bed(s)`)
  }
  await page.unroute('**/api/assistant/conversations/*/messages', delayedMessages)

  await page.reload()
  await openStudentAssistant(page)
  await expect(page.getByRole('log')).toContainText(bookingA.reference)
  await expect(page.getByRole('log')).toContainText('Show my booking')

  const contextB = await browser.newContext({ baseURL: appOrigin, viewport: { width: 390, height: 844 } })
  try {
    const pageB = await contextB.newPage()
    const tokenB = await signIn(pageB, 'student0002')
    const bookingsB = await authorizedGet<{ items: Booking[] }>(pageB, tokenB, '/api/immersion/student/bookings')
    const bookingB = bookingsB.items[0]
    expect(bookingB?.reference).toBeTruthy()
    expect(bookingB.reference).not.toBe(bookingA.reference)
    const foreignConversationPost = await pageB.request.post(new URL(`/api/assistant/conversations/${conversationA.id}/messages`, appOrigin).toString(), {
      headers: { Authorization: tokenB }, data: { message: 'Show my booking', locale: 'en' },
    })
    expect(foreignConversationPost.status()).toBe(404)
    const foreignConversationDelete = await pageB.request.delete(new URL(`/api/assistant/conversations/${conversationA.id}`, appOrigin).toString(), {
      headers: { Authorization: tokenB },
    })
    expect(foreignConversationDelete.status()).toBe(404)
    await openStudentAssistant(pageB)
    await expect(pageB.getByRole('log')).toContainText(bookingB.reference)
    await expect(pageB.getByRole('log')).not.toContainText(bookingA.reference)

    const box = await pageB.getByRole('region', { name: 'CampusSync Assistant' }).boundingBox()
    expect(box).not.toBeNull()
    expect(box!.x).toBe(0)
    expect(box!.y).toBe(0)
    expect(box!.width).toBe(390)
    expect(box!.height).toBe(844)
  } finally { await contextB.close() }

  const contextC = await browser.newContext({ baseURL: appOrigin, viewport: { width: 390, height: 844 } })
  try {
    const pageC = await contextC.newPage()
    const tokenC = await signIn(pageC, 'studentc')
    const bookingsC = await authorizedGet<{ items: Booking[] }>(pageC, tokenC, '/api/immersion/student/bookings')
    const bookingC = bookingsC.items.find(item => item.reference === 'QA-INSTITUTE-B-BOOKING-C')
    expect(bookingC).toBeTruthy()
    expect(bookingC!.reference).not.toBe(bookingA.reference)
    const crossInstitutePost = await pageC.request.post(new URL(`/api/assistant/conversations/${conversationA.id}/messages`, appOrigin).toString(), {
      headers: { Authorization: tokenC }, data: { message: 'Show my booking', locale: 'en' },
    })
    expect(crossInstitutePost.status()).toBe(404)
    const crossInstituteDelete = await pageC.request.delete(new URL(`/api/assistant/conversations/${conversationA.id}`, appOrigin).toString(), {
      headers: { Authorization: tokenC },
    })
    expect(crossInstituteDelete.status()).toBe(404)
    await openStudentAssistant(pageC)
    const ownReply = await sendQuestion(pageC, 'Show my booking')
    expect(ownReply.result.message).toContain(bookingC!.reference)
    expect(ownReply.result.message).not.toContain(bookingA.reference)
  } finally { await contextC.close() }
})

test('student without eligible inventory sees unavailable data and API failures are announced', async ({ page }) => {
  await signIn(page, 'student0007')
  await openStudentAssistant(page)
  await expect(page.getByRole('log')).toContainText('Ask a question or choose a suggestion.')

  const delayedMessages = async (route: import('@playwright/test').Route) => {
    await new Promise(resolve => setTimeout(resolve, 300))
    await route.continue()
  }
  await page.route('**/api/assistant/conversations/*/messages', delayedMessages)
  await page.getByRole('textbox', { name: 'Ask a question…' }).fill('Find eligible accommodation')
  const unavailableResponse = page.waitForResponse(response => /\/api\/assistant\/conversations\/[^/]+\/messages$/.test(new URL(response.url()).pathname))
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('status')).toContainText('Checking current information')
  const unavailableHttp = await unavailableResponse
  expect(unavailableHttp.status()).toBe(201)
  const unavailable = await unavailableHttp.json() as { reply: { tool: string; message: string } }
  expect(unavailable.reply.tool).toBe('getEligibleAccommodation')
  expect(unavailable.reply.message).toMatch(/no eligible published accommodation/i)
  await page.unroute('**/api/assistant/conversations/*/messages', delayedMessages)

  await page.route('**/api/assistant/conversations/*/messages', route => route.fulfill({
    status: 503, contentType: 'application/json', body: JSON.stringify({ error: { code: 'QA_TEMPORARY_FAILURE', message: 'Unavailable' } }),
  }))
  await page.getByRole('textbox', { name: 'Ask a question…' }).fill('Show my booking')
  await page.getByRole('button', { name: 'Send', exact: true }).click()
  await expect(page.getByRole('alert')).toContainText('Could not retrieve live information')
  await page.unroute('**/api/assistant/conversations/*/messages')
})

test('administrator and staff retain their existing assistant response flows', async ({ browser }) => {
  const adminContext = await browser.newContext({ baseURL: appOrigin })
  try {
    const page = await adminContext.newPage()
    await signIn(page, 'admin01')
    await page.getByRole('button', { name: 'Administrator Copilot' }).click()
    await expect(page.getByRole('heading', { name: 'Administrator Copilot' })).toBeVisible()
    await page.getByRole('button', { name: 'Show inventory' }).click()
    await expect(page.getByRole('log')).toContainText(/institute scope/i)
  } finally { await adminContext.close() }

  const staffContext = await browser.newContext({ baseURL: appOrigin })
  try {
    const page = await staffContext.newPage()
    await signIn(page, 'staff01')
    await page.getByRole('button', { name: 'CampusSync Assistant' }).click()
    await expect(page.getByRole('heading', { name: 'CampusSync Assistant' })).toBeVisible()
    await page.getByRole('button', { name: 'Show expected arrivals' }).click()
    await expect(page.getByRole('log').locator('article').last()).toBeVisible()
    await expect(page.getByRole('alert')).toHaveCount(0)
  } finally { await staffContext.close() }
})
