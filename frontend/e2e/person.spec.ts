import type { Page } from '@playwright/test'
import { test, expect } from './catalogFixture'

async function expectNoHScroll(page: Page) {
  expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
}

for (const width of [390, 1280]) {
  test(`Hamilton creator -> person page -> In the Heights (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 })
    const errors: string[] = []
    page.on('console', m => m.type() === 'error' && errors.push(m.text()))
    await page.goto('/show/hamilton')
    await page.locator('#creators-h').scrollIntoViewIfNeeded()
    await page.locator('#creators-h').locator('xpath=..').getByRole('link', { name: 'Lin-Manuel Miranda', exact: true }).first().click()
    await expect(page).toHaveURL(/\/person\/Q1646482\/lin-manuel-miranda$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda', exact: true })).toBeVisible()
    await expect(page.getByText('Composer · Lyricist · Librettist · Performer')).toBeVisible()
    await expect(page.getByAltText('Photo of Lin-Manuel Miranda')).toHaveAttribute('src', /\/thumb\/.*\/500px-/)
    await expect(page.getByText(/Photo by Gage Skidmore/)).toBeVisible()
    await expect(page.getByRole('link', { name: 'Hamilton', exact: true })).toHaveAttribute('href', '/show/hamilton')
    await expect(page.getByText('Composer, lyricist, librettist · played Alexander Hamilton')).toBeVisible()
    await expectNoHScroll(page)
    await page.screenshot({ path: `verify-screenshots/person-${width}.png`, fullPage: true })
    await page.getByRole('link', { name: 'In the Heights', exact: true }).click()
    await expect(page).toHaveURL(/\/show\/in-the-heights$/)
    await expect(page.getByRole('heading', { level: 1, name: 'In the Heights', exact: true })).toBeVisible()
    expect(errors).toEqual([])
  })
}

test('cast row on Hamilton links to the person page', async ({ page }) => {
  await page.goto('/show/hamilton')
  const row = page.getByTestId('cast-row').filter({ hasText: 'Lin-Manuel Miranda' })
  await row.getByRole('link', { name: 'Lin-Manuel Miranda', exact: true }).click()
  await expect(page).toHaveURL(/\/person\/Q1646482\//)
})

test.describe('a slow real tap', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true })

  test('a 120ms touch on a creator name near the bottom of the screen still navigates', async ({ page }) => {
    await page.goto('/show/hamilton')
    const name = page.locator('#creators-h').locator('xpath=..').getByRole('link', { name: 'Lin-Manuel Miranda', exact: true }).first()
    await name.scrollIntoViewIfNeeded()
    const top = (await name.boundingBox())!.y
    await page.evaluate(`window.scrollBy(0, ${top - 760})`)
    const box = (await name.boundingBox())!
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] })
    await page.waitForTimeout(120)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
    await expect(page).toHaveURL(/\/person\/Q1646482\/lin-manuel-miranda$/)
  })
})

test('unknown person shows not found', async ({ page }) => {
  await page.goto('/person/Q999999999/nobody')
  await expect(page.getByRole('heading', { name: 'No page for this person yet' })).toBeVisible()
  await expect(page.getByText('We only have pages for people credited on shows here.')).toBeVisible()
  await page.screenshot({ path: 'verify-screenshots/person-notfound.png' })
})

for (const width of [390, 1280]) test(`a failed load shows an error and Try again recovers (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  let fail = true
  await page.route('**/people/109.json', route => (fail ? route.fulfill({ status: 500, body: 'x' }) : route.fallback()))
  await page.goto('/person/Q1646482/lin-manuel-miranda')
  await expect(page.getByRole('heading', { name: "Couldn't load this page" })).toBeVisible()
  await expect(page.getByRole('alert')).toHaveText('Check your connection and try again.')
  await page.screenshot({ path: `verify-screenshots/person-error-${width}.png` })
  fail = false
  await page.getByRole('button', { name: 'Try again' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda' })).toBeVisible()
})

for (const width of [390, 1280]) test(`loading state shows while the shard is in flight (${width}px)`, async ({ page }) => {
  await page.setViewportSize({ width, height: 844 })
  let release = () => {}
  const gate = new Promise<void>(r => (release = r))
  await page.route('**/people/109.json', async route => {
    await gate
    await route.fallback()
  })
  await page.goto('/person/Q1646482/lin-manuel-miranda')
  await expect(page.getByRole('status')).toHaveText('Loading…')
  await page.screenshot({ path: `verify-screenshots/person-loading-${width}.png` })
  release()
  await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda' })).toBeVisible()
})

test('the loading skeleton and the loaded hero share one backdrop', async ({ page }) => {
  let release = () => {}
  const gate = new Promise<void>(r => (release = r))
  await page.route('**/people/109.json', async route => {
    await gate
    await route.fallback()
  })
  await page.setViewportSize({ width: 1280, height: 800 })
  await page.goto('/person/Q1646482/lin-manuel-miranda')
  const backdrop = `(() => { const el = document.querySelector('header[data-hero] .hero-scrim').previousElementSibling.firstElementChild; return getComputedStyle(el).backgroundImage })()`
  await expect(page.locator('header[data-hero="skeleton"]')).toBeVisible()
  const loading = await page.evaluate(backdrop)
  release()
  await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda' })).toBeVisible()
  expect(await page.evaluate(backdrop)).toBe(loading)
})

test('a 404 thumbnail falls back to the original image', async ({ page }) => {
  await page.route('https://upload.wikimedia.org/**/thumb/**', route => route.fulfill({ status: 404, body: '' }))
  await page.goto('/person/Q1646482/lin-manuel-miranda')
  const img = page.getByAltText('Photo of Lin-Manuel Miranda')
  await expect(img).toHaveAttribute('src', /\/commons\/a\/a7\/Lin-Manuel_Miranda.*\.jpg/)
  await expect(img).not.toHaveAttribute('src', /\/thumb\//)
})
