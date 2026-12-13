import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '@playwright/test'

// Named journeys against the REAL public/ catalogue and data/ (no catalogue fixture).
// Only upload.wikimedia.org is stubbed, so runs need no internet.
// Screenshots: frontend/verify-screenshots/<journey>-<project>.png
const SHOTS = join(import.meta.dirname, '..', '..', 'verify-screenshots')
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')

test.beforeEach(async ({ page }) => {
  await page.route('https://upload.wikimedia.org/**', route =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }),
  )
})

async function shoot(page: Page, journey: string) {
  mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: join(SHOTS, `${journey}-${test.info().project.name}.png`), fullPage: true })
}

// String form: the e2e tsconfig has no DOM lib.
async function expectNoHScroll(page: Page) {
  expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
}

test('journey: open Hamilton (Home, search, show page)', async ({ page }) => {
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e)))

  await page.goto('/')
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible()
  await shoot(page, 'home')

  await page.getByLabel('Search shows').fill('hamilton')
  const hit = page.locator('main a[href="/show/hamilton"]')
  await expect(hit).toBeVisible()
  if (test.info().project.use.hasTouch) await hit.tap()
  else await hit.click()
  await expect(page).toHaveURL(/\/show\/hamilton$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Hamilton' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Original cast' })).toBeVisible()
  await expectNoHScroll(page)
  await shoot(page, 'open-hamilton')
  expect(errors).toEqual([])
})

test('journey: theme toggle sticks across reload', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: 'Light mode' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await shoot(page, 'theme-light')
})
