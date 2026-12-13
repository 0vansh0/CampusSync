import { expect, test } from '@playwright/test'
import AxeBuilder from '@axe-core/playwright'

const password = process.env.DEMO_PASSWORD
if (['isolated', 'disposable'].includes(process.env.QA_ENVIRONMENT ?? '') && (!password || password.length < 12)) throw new Error('Authenticated QA browser tests require the isolated synthetic DEMO_PASSWORD.')

test('student mobile navigation remains readable, operable and unobscured at representative widths', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/login')
  await page.locator('#email').fill('student0001@campussync.example')
  await page.locator('#password').fill(password!)
  await page.getByRole('button', { name: /^sign in$/i }).click()
  await expect(page).toHaveURL(/\/student\/overview/, { timeout: 20_000 })

  const navigation = page.getByRole('navigation', { name: 'Student Portal' })
  await expect(navigation).toBeVisible()
  const labels = ['Overview', 'Book accommodation', 'Manage campus stay', 'Help and support']
  for (const label of labels) await expect(navigation.getByRole('link', { name: label })).toBeVisible()

  for (const width of [320, 360, 390, 412]) {
    await page.setViewportSize({ width, height: 844 })
    await expect(navigation).toBeVisible()
    const bounds = await navigation.boundingBox()
    expect(bounds?.x).toBeGreaterThanOrEqual(0)
    expect((bounds?.x ?? 0) + (bounds?.width ?? width)).toBeLessThanOrEqual(width)
    const navLinks = await navigation.getByRole('link').all()
    for (const link of navLinks) {
      const box = await link.boundingBox()
      expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
      expect(box?.width ?? 0).toBeGreaterThanOrEqual(44)
    }
  }

  await navigation.getByRole('link', { name: 'Book accommodation' }).click()
  await expect(page).toHaveURL(/\/student\/accommodation/)
  await expect(navigation.getByRole('link', { name: 'Book accommodation' })).toHaveAttribute('aria-current', 'page')
  const violations = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).analyze()
  expect(violations.violations, JSON.stringify(violations.violations.map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) })), null, 2)).toEqual([])

  for (const width of [768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await expect(navigation).toBeHidden()
  }
})
