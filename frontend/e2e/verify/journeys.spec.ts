import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '@playwright/test'
import { load } from 'js-yaml'
import { IMAGE_STUB } from '../catalogFixture'

// Named journeys against the REAL public/ catalogue and data/ (no catalogue fixture).
// Commons image hosts are stubbed, so runs need no internet. VERIFY_REAL_IMAGES=1 lets the real images
// through in the hero photo journey only (to look at them); CI never sets it.
// Screenshots: frontend/verify-screenshots/<journey>-<project>.png
const SHOTS = join(import.meta.dirname, '..', '..', 'verify-screenshots')

test.beforeEach(async ({ page }) => {
  for (const host of ['upload', 'thumb']) {
    await page.route(`https://${host}.wikimedia.org/**`, route => route.fulfill(IMAGE_STUB))
  }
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

test('journey: open a person (Hamilton creator, person page, In the Heights)', async ({ page }) => {
  const errors: string[] = []
  page.on('console', m => m.type() === 'error' && errors.push(m.text()))
  page.on('pageerror', e => errors.push(String(e)))
  await page.goto('/show/hamilton')
  const miranda = page.locator('section[aria-labelledby="creators-h"]').getByRole('link', { name: 'Lin-Manuel Miranda', exact: true })
  if (test.info().project.use.hasTouch) await miranda.tap()
  else await miranda.click()
  await expect(page).toHaveURL(/\/person\/Q1646482\/lin-manuel-miranda$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda', exact: true })).toBeVisible()
  await expect(page.getByAltText('Photo of Lin-Manuel Miranda')).toBeVisible()
  await expect(page.getByText(/^Photo by /)).toBeVisible()
  await expectNoHScroll(page)
  await shoot(page, 'open-person')
  const heights = page.getByRole('link', { name: 'In the Heights', exact: true })
  if (test.info().project.use.hasTouch) await heights.tap()
  else await heights.click()
  await expect(page).toHaveURL(/\/show\/in-the-heights$/)
  await expect(page.getByRole('heading', { level: 1, name: 'In the Heights' })).toBeVisible()
  expect(errors).toEqual([])
})

// Every show with a curated `hero_file` must serve that file (not the pulled Wikidata image), plus Hamilton,
// which deliberately keeps its pulled photo. js-yaml's types are not in the e2e tsconfig, hence the casts.
const CONTENT = join(import.meta.dirname, '..', '..', 'content', 'shows')
const curated = readdirSync(CONTENT)
  .filter(f => f.endsWith('.yaml'))
  .map(f => load(readFileSync(join(CONTENT, f), 'utf8')) as { slug: string; hero_file?: string })
  .filter(y => y.hero_file)
const heroShows = [{ slug: 'hamilton', hero_file: undefined as string | undefined }, ...curated]
const realImages = process.env.VERIFY_REAL_IMAGES === '1'

for (const { slug, hero_file } of heroShows) {
  test(`journey: show hero photo (${slug})`, async ({ page }) => {
    if (realImages) for (const host of ['upload', 'thumb']) await page.unroute(`https://${host}.wikimedia.org/**`)
    await page.goto(`/show/${slug}`)
    const hero = page.locator('header[data-hero]').first()
    const src = await hero.locator('img').getAttribute('src')
    expect(src).toMatch(/^https:\/\/(upload|thumb)\.wikimedia\.org\//)
    if (hero_file) expect(decodeURIComponent(src ?? '').replace(/_/g, ' ')).toContain(hero_file)
    await expect(hero.getByRole('link', { name: 'source' })).toHaveAttribute('href', /^https:\/\/commons\.wikimedia\.org\/wiki\/File:/)
    if (realImages) await page.waitForFunction(`[...document.images].every(i => i.complete)`, undefined, { timeout: 15_000 }).catch(() => {})
    await expectNoHScroll(page)
    await shoot(page, `hero-${slug}`)
  })
}
