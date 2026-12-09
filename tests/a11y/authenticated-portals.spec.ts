import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const password = process.env.DEMO_PASSWORD
if (process.env.QA_ENVIRONMENT === 'isolated' && (!password || password.length < 12)) throw new Error('Authenticated QA browser tests require the local QA DEMO_PASSWORD.')

for (const account of [
  { label: 'student', email: 'student0001@campussync.example', route: '/student/overview' },
  { label: 'administrator', email: 'admin01@campussync.example', route: '/admin' },
  { label: 'staff', email: 'staff01@campussync.example', route: '/staff' },
]) {
  test(`authenticated ${account.label} portal loads and is axe-scanned`, async ({ page }) => {
    await page.goto('/login')
    await page.locator('#email').fill(account.email)
    await page.locator('#password').fill(password!)
    await page.getByRole('button', { name: /^sign in$/i }).click()
    await expect(page).toHaveURL(new RegExp(account.route.replaceAll('/', '\\/')),{ timeout: 20_000 })
    await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
    const result = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(result.violations, JSON.stringify(result.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.length })), null, 2)).toEqual([])
  })
}
