import { expect, test } from '@playwright/test'

const password = process.env.DEMO_PASSWORD
if (['isolated', 'disposable'].includes(process.env.QA_ENVIRONMENT ?? '') && (!password || password.length < 12)) {
  throw new Error('Authenticated QA browser smoke requires the isolated synthetic DEMO_PASSWORD.')
}

test('synthetic student can sign in and load the authoritative profile in a disposable browser run', async ({ page }) => {
  await page.goto('/login')
  await page.locator('#email').fill('student0001@campussync.example')
  await page.locator('#password').fill(password!)
  const profileResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/profile' && response.request().method() === 'GET')
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL(/\/student\/overview/, { timeout: 20_000 })
  await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
  const response = await profileResponse
  expect(response.status()).toBe(200)
  const profile = await response.json() as { name?: string; email?: string; student?: { registrationNo?: string } | null }
  expect(profile.name).toBe('Demo Student 0001')
  expect(profile.email).toBe('student0001@campussync.example')
  expect(profile.student?.registrationNo).toBe('DEMO-0001')
})
