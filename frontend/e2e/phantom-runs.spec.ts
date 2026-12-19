import { test, expect } from '@playwright/test'

// Real public/ data + content/shows yaml: Phantom has ~19 upcoming runs.
test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

test('Phantom: Playing next shows 3 runs, toggle expands, History is within two screens', async ({ page }) => {
  await page.goto('/show/the-phantom-of-the-opera')
  const section = page.getByRole('region', { name: 'Playing next' })
  await expect(section).toBeVisible()
  const items = section.locator('h3:has-text("Runs we know about") + ul > li')
  await expect(items).toHaveCount(3)
  const toggle = section.getByRole('button')
  expect((await toggle.boundingBox())!.height).toBeGreaterThanOrEqual(44)
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await section.screenshot({ path: 'verify-screenshots/phantom-collapsed.png' })

  const heading = section.getByRole('heading', { name: 'Playing next' })
  const history = page.getByRole('heading', { name: /history/i }).first()
  const gap = (await history.boundingBox())!.y - (await heading.boundingBox())!.y
  expect(gap).toBeLessThan(844 * 2)

  await toggle.focus()
  await page.keyboard.press('Enter')
  await expect(toggle).toHaveAttribute('aria-expanded', 'true')
  expect(await items.count()).toBeGreaterThan(3)
  await expect(toggle).toHaveText('Show fewer runs')
  await section.screenshot({ path: 'verify-screenshots/phantom-expanded.png' })
})
