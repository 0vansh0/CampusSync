import { test, expect } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'
import { mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'

const evidenceDir = resolve(process.env.QA_ARTIFACT_DIR ?? 'test-results')
await mkdir(evidenceDir, { recursive: true })

for (const path of ['/', '/login']) {
  test(`axe WCAG 2.2 AA scan: ${path}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await page.goto(path)
    await expect(page.locator('main').first()).toBeVisible({ timeout: 20_000 })
    await page.locator('.campussync-intro').waitFor({ state: 'detached', timeout: 6_000 }).catch(() => undefined)
    const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
    expect(results.violations, JSON.stringify(results.violations.map(({ id, impact, description, nodes }) => ({ id, impact, description, count: nodes.length })), null, 2)).toEqual([])
  })
}

test('service worker cache contains no authenticated API responses', async ({ page }) => {
  await page.goto('/login')
  const audit = await page.evaluate(async () => {
    if (!('serviceWorker' in navigator)) return { supported: false, caches: [] as string[] }
    const cacheNames = await caches.keys()
    const urls: string[] = []
    for (const name of cacheNames) {
      for (const request of await (await caches.open(name)).keys()) urls.push(request.url)
    }
    return { supported: true, caches: urls }
  })
  expect(audit.supported).toBe(true)
  expect(audit.caches.every(url => !new URL(url).pathname.startsWith('/api/'))).toBe(true)
})

test('login controls are reachable by keyboard with visible focus', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/login')
  await page.locator('.campussync-intro').waitFor({ state: 'detached', timeout: 6_000 }).catch(() => undefined)
  await page.keyboard.press('Tab')
  await expect(page.locator(':focus')).toBeVisible()
  const outlineStyle = await page.locator(':focus').evaluate(element => getComputedStyle(element).outlineStyle)
  expect(['solid', 'auto', 'dashed', 'dotted', 'double']).toContain(outlineStyle)
})

test('login page reflows without horizontal overflow at 320 CSS pixels', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  await page.goto('/login')
  await expect(page.getByRole('heading', { name: /welcome back/i })).toBeVisible()
  const widths = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }))
  expect(widths.document).toBeLessThanOrEqual(widths.viewport)
})

test('language switch updates the login page and persists the guest preference after refresh', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  await page.locator('.campussync-intro').waitFor({ state: 'detached', timeout: 6_000 }).catch(() => undefined)
  await page.screenshot({ path: resolve(evidenceDir, 'campussync-login-en.png'), fullPage: true })
  await page.getByRole('button', { name: 'हिन्दी' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await expect(page.getByRole('heading', { name: 'वापस स्वागत है' })).toBeVisible()
  await page.screenshot({ path: resolve(evidenceDir, 'campussync-login-hi.png'), fullPage: true })
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('lang', 'hi-IN')
  await expect(page.getByRole('heading', { name: 'वापस स्वागत है' })).toBeVisible()
  await page.getByRole('button', { name: 'English' }).click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('reduced motion skips the intro splash', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto('/login')
  await expect(page.locator('.campussync-intro')).toHaveCount(0)
})
