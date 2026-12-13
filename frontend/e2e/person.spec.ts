import type { Page } from '@playwright/test'
import { test, expect } from './catalogFixture'

async function expectNoHScroll(page: Page) {
  expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
}

for (const width of [390, 1280]) test(`Hamilton creator -> person page -> In the Heights (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  await page.goto('/show/hamilton')
  await page.locator('#creators-h').scrollIntoViewIfNeeded()
  await page.getByRole('link', { name: 'Lin-Manuel Miranda' }).first().click()
  await expect(page).toHaveURL(/\/person\/Q1646482\/lin-manuel-miranda$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda' })).toBeVisible()
  await expect(page.getByAltText('Photo of Lin-Manuel Miranda')).toBeVisible()
  await expect(page.getByText(/Photo by Gage Skidmore/)).toBeVisible()
  await expect(page.getByRole('link', { name: 'Wikipedia' })).toBeVisible()
  await expectNoHScroll(page)
  await page.screenshot({ path: `verify-screenshots/person-${width}.png`, fullPage: true })
  await expect(page.getByRole('link', { name: 'Hamilton' })).toBeVisible()
  await page.getByRole('link', { name: 'In the Heights' }).click()
  await expect(page).toHaveURL(/\/show\/in-the-heights$/)
  await expect(page.getByRole('heading', { level: 1, name: 'In the Heights' })).toBeVisible()
  expect(errors).toEqual([])
})

test('unknown person shows not found', async ({ page }) => {
  await page.goto('/person/Q999999999/nobody')
  await expect(page.getByRole('heading', { name: 'Person not found' })).toBeVisible()
})
