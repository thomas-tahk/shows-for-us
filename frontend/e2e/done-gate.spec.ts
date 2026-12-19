import { mkdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test, expect } from '@playwright/test'
import { load } from 'js-yaml'

// M3 done-gate, unmocked: real vite preview, real public/ data, real content/people yaml, real Commons photo
// (needs internet). No page.route anywhere on this path.
// "I open Hamilton on my phone... tap Lin-Manuel Miranda, see his photo and two true, sourced lines about him,
// open his page, and jump to another show he made."
const QID = 'Q1646482'
const SHOTS = join(import.meta.dirname, '..', 'verify-screenshots')
const curated = load(readFileSync(join(import.meta.dirname, '..', 'content', 'people', `${QID}.yaml`), 'utf8')) as {
  sentences: { text: string; source: string }[]
}

test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 })

test('done-gate: Hamilton, tap Miranda, photo and two sourced lines, full page, jump to In the Heights', async ({ page }) => {
  expect(curated.sentences).toHaveLength(2)
  const [first, second] = curated.sentences
  const source = first.source
  expect(second.source).toBe(source)
  const shoot = (n: string) => page.screenshot({ path: join(SHOTS, `done-gate-${n}.png`) })
  mkdirSync(SHOTS, { recursive: true })

  await page.goto('/show/hamilton')
  await expect(page.getByRole('heading', { level: 1, name: 'Hamilton' })).toBeVisible()
  await expect(page.locator('header[data-hero]').first()).toBeVisible()
  await shoot('1-hero')

  await page.getByRole('button', { name: 'About Lin-Manuel Miranda' }).tap()
  const bubble = page.getByRole('group', { name: 'About Lin-Manuel Miranda' })
  await expect(bubble).toBeVisible()
  const photo = bubble.getByAltText('Photo of Lin-Manuel Miranda')
  await expect(photo).toBeVisible()
  await expect.poll(() => photo.evaluate((el: { complete: boolean; naturalWidth: number }) => (el.complete ? el.naturalWidth : 0)), { timeout: 20_000 }).toBeGreaterThan(0)
  await expect(bubble).toContainText(first.text)
  await expect(bubble).toContainText(second.text)
  await expect(bubble.locator(`a[href="${source}"]`).first()).toBeVisible()
  await shoot('2-bubble')

  await bubble.getByRole('link', { name: 'Full page' }).tap()
  await expect(page).toHaveURL(new RegExp(`/person/${QID}/lin-manuel-miranda$`))
  await expect(page.getByRole('heading', { level: 1, name: 'Lin-Manuel Miranda', exact: true })).toBeVisible()
  await expect(page.locator('main')).toContainText(first.text)
  await expect(page.locator('main')).toContainText(second.text)
  await expect(page.locator(`main a[href="${source}"]`).first()).toBeVisible()
  await shoot('3-person')

  await page.getByRole('link', { name: 'In the Heights', exact: true }).tap()
  await expect(page).toHaveURL(/\/show\/in-the-heights$/)
  const h1 = page.getByRole('heading', { level: 1, name: 'In the Heights' })
  await expect(h1).toBeVisible()
  await expect.poll(async () => (await h1.boundingBox())?.y ?? -1).toBeGreaterThanOrEqual(0)
  const top = (await h1.boundingBox())!.y
  expect(top).toBeLessThan(844)
  await shoot('4-in-the-heights')

  await page.goBack()
  await expect(page).toHaveURL(new RegExp(`/person/${QID}/lin-manuel-miranda$`))
  await expect.poll(() => page.evaluate('window.scrollY')).toBeGreaterThan(300)
  await expect(page.getByRole('link', { name: 'In the Heights', exact: true })).toBeInViewport()
})

test('done-gate: home posters paint real show photos', async ({ page }) => {
  await page.goto('/')
  const imgs = page.getByRole('region', { name: 'Featured shows' }).locator('img')
  await expect(imgs).toHaveCount(11)
  for (const img of await imgs.all()) {
    await img.scrollIntoViewIfNeeded()
    await expect.poll(() => img.evaluate((el: { complete: boolean; naturalWidth: number }) => (el.complete ? el.naturalWidth : 0)), { timeout: 20_000 }).toBeGreaterThan(0)
  }
  await page.screenshot({ path: join(SHOTS, 'done-gate-home-posters.png'), fullPage: true })
})
