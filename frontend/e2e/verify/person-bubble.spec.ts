import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import type { Page } from '@playwright/test'
import { test, expect } from '@playwright/test'
import { IMAGE_STUB } from '../catalogFixture'

// P3 bubble journeys against the REAL public/ and content/people data. Wikimedia images and the
// Wikidata/Wikipedia extract APIs are stubbed (no internet). Screenshots: verify-screenshots/bubble-*.
const SHOTS = join(import.meta.dirname, '..', '..', 'verify-screenshots')
const touch = () => test.info().project.use.hasTouch

test.beforeEach(async ({ page }) => {
  for (const host of ['upload', 'thumb']) await page.route(`https://${host}.wikimedia.org/**`, r => r.fulfill(IMAGE_STUB))
  await page.route('https://www.wikidata.org/**', r =>
    r.fulfill({ json: { entities: { Q943914: { sitelinks: { enwiki: { title: 'Howard Goodall' } }, descriptions: { en: { value: 'British composer' } } } } } }))
  await page.route('https://en.wikipedia.org/api/**', r =>
    r.fulfill({ json: { title: 'Howard Goodall', extract: 'Howard Goodall is a British composer. He wrote Love Story.', content_urls: { desktop: { page: 'https://en.wikipedia.org/wiki/Howard_Goodall' } } } }))
})

async function shoot(page: Page, name: string) {
  mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: join(SHOTS, `${name}-${test.info().project.name}.png`) })
}

const creatorLink = (page: Page, name: string) =>
  page.locator('section[aria-labelledby="creators-h"]').getByRole('link', { name, exact: true })

async function openBubble(page: Page, slug: string, name: string) {
  await page.goto(`/show/${slug}`)
  const link = creatorLink(page, name)
  await link.scrollIntoViewIfNeeded()
  await page.evaluate(`window.scrollBy(0, ${(await link.boundingBox())!.y - 120})`)
  if (touch()) await page.getByRole('button', { name: `About ${name}` }).tap()
  else await link.hover()
  const bubble = page.getByRole('group', { name: `About ${name}` })
  await expect(bubble).toBeVisible()
  return bubble
}

test('bubble: tap/hover Miranda shows photo, curated sentence, its source link, Full page; link lands on person page', async ({ page }) => {
  const bubble = await openBubble(page, 'hamilton', 'Lin-Manuel Miranda')
  await expect(bubble.getByAltText('Photo of Lin-Manuel Miranda')).toBeVisible()
  await expect(bubble.getByText(/Photo by Gage Skidmore/)).toBeVisible()
  await expect(bubble.getByText(/He wrote the book, music and lyrics of Hamilton/)).toBeVisible()
  await expect(bubble.getByRole('link', { name: 'Wikipedia: Lin-Manuel Miranda' }).first()).toHaveAttribute('href', 'https://en.wikipedia.org/wiki/Lin-Manuel_Miranda')
  await expect(bubble.getByText('From Wikipedia')).toHaveCount(0)
  expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
  await shoot(page, 'bubble-miranda')
  const full = bubble.getByRole('link', { name: 'Full page' })
  if (touch()) await full.tap()
  else await full.click()
  await expect(page).toHaveURL(/\/person\/Q1646482\/lin-manuel-miranda$/)
})

test('bubble: person without a curated file shows "From Wikipedia"', async ({ page }) => {
  const bubble = await openBubble(page, 'love-story', 'Howard Goodall')
  await expect(bubble.getByText('From Wikipedia')).toBeVisible()
  await expect(bubble.getByText(/He wrote Love Story\./)).toBeVisible()
  await expect(bubble.getByRole('link', { name: 'Full page' })).toBeVisible()
  expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
  await shoot(page, 'bubble-fallback')
})

test('bubble: loading shows skeleton bars and a skeleton photo, then the extract', async ({ page }) => {
  let release = () => {}
  const gate = new Promise<void>(r => (release = r))
  await page.route('https://www.wikidata.org/**', async r => {
    await gate
    await r.fallback()
  })
  const bubble = await openBubble(page, 'love-story', 'Howard Goodall')
  await expect(bubble.getByTestId('bubble-extract-skeleton')).toBeVisible()
  await shoot(page, 'bubble-loading')
  release()
  await expect(bubble.getByText('From Wikipedia')).toBeVisible()
  await expect(bubble.getByTestId('bubble-extract-skeleton')).toHaveCount(0)
})

test('bubble: failed summary shows "Summary unavailable" and still offers Full page', async ({ page }) => {
  await page.route('https://www.wikidata.org/**', r => r.fulfill({ status: 500, body: 'x' }))
  const bubble = await openBubble(page, 'love-story', 'Howard Goodall')
  await expect(bubble.getByText('Summary unavailable. See the full page.')).toBeVisible()
  await expect(bubble.getByRole('link', { name: 'Full page' })).toBeVisible()
  await shoot(page, 'bubble-error')
})

test('bubble: Esc closes it', async ({ page }) => {
  const bubble = await openBubble(page, 'hamilton', 'Lin-Manuel Miranda')
  await page.keyboard.press('Escape')
  await expect(bubble).toBeHidden()
})

test('bubble: keyboard focus opens it', async ({ page }) => {
  test.skip(!!touch(), 'keyboard path')
  await page.goto('/show/hamilton')
  await page.keyboard.press('Tab')
  await creatorLink(page, 'Lin-Manuel Miranda').focus()
  await page.keyboard.press('Shift+Tab')
  await page.keyboard.press('Tab')
  await expect(page.getByRole('group', { name: 'About Lin-Manuel Miranda' })).toBeVisible()
})

test('bubble: a photo that fails to load hides the photo and its credit', async ({ page }) => {
  await page.unroute('https://upload.wikimedia.org/**')
  await page.unroute('https://thumb.wikimedia.org/**')
  await page.route('https://upload.wikimedia.org/**', r => r.abort())
  const bubble = await openBubble(page, 'hamilton', 'Lin-Manuel Miranda')
  await expect(bubble.getByText(/He wrote the book/)).toBeVisible()
  await expect(bubble.getByAltText('Photo of Lin-Manuel Miranda')).toHaveCount(0)
  await expect(bubble.getByText(/Photo by/)).toHaveCount(0)
})

test('bubble: person fetch and summary both fail -> initials, no role line, Summary unavailable', async ({ page }) => {
  await page.route('https://www.wikidata.org/**', r => r.fulfill({ status: 500, body: 'x' }))
  await page.route(/\/people\/\d{3}\.json$/, r => r.fulfill({ status: 500, body: 'x' }))
  const bubble = await openBubble(page, 'love-story', 'Howard Goodall')
  await expect(bubble.getByText('Summary unavailable. See the full page.')).toBeVisible()
  await expect(bubble.getByText('HG')).toBeVisible()
  await expect(bubble.getByAltText('Photo of Howard Goodall')).toHaveCount(0)
  await expect(bubble.getByText('Composer')).toHaveCount(0)
  await shoot(page, 'bubble-fullfail')
})
