import type { Page } from '@playwright/test'
import { test, expect } from './catalogFixture'

const ev = (slug: string, id: string, date: string, extra = {}) => ({
  slug, id, name: slug, date, time: '19:30:00', url: 'https://tm.example/' + id,
  venue: 'Some Theatre', city: 'Chicago', state: 'IL', ...extra,
})

async function noHScroll(page: Page) {
  expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
}

for (const width of [390, 1280]) {
  test.describe(`home wall (${width}px)`, () => {
    test.use({ viewport: { width, height: 900 } })

    test('poster wall shows 15 flagships; search sits above', async ({ page }) => {
      await page.route('**/api/events?slugs=*', r => r.fulfill({ json: { events: [], failed: [] } }))
      await page.goto('/')
      const wall = page.getByRole('region', { name: 'Featured shows' })
      await expect(wall.getByRole('link')).toHaveCount(15)
      await expect(wall.getByRole('link', { name: 'Hamilton' })).toHaveAttribute('href', '/show/hamilton')
      await noHScroll(page)
      await page.screenshot({ path: test.info().outputPath(`home-${width}.png`), fullPage: true })
    })

    test('marquee: one card per show, soonest first', async ({ page }) => {
      await page.route('**/api/events?slugs=*', r =>
        r.fulfill({
          json: {
            events: [ev('les-miserables', 'a', '2026-12-20'), ev('hamilton', 'b', '2026-12-21'), ev('les-miserables', 'c', '2026-12-22', { time: null })],
            failed: [],
          },
        }),
      )
      await page.goto('/')
      const m = page.getByRole('region', { name: 'Playing next' })
      const cards = m.getByRole('link')
      await expect(cards).toHaveCount(2)
      await expect(cards.nth(0)).toContainText('Les Misérables')
      await expect(cards.nth(0)).toContainText('Sun, Dec 20, 2026 · 7:30 PM')
      await expect(cards.nth(1)).toContainText('Hamilton')
      await noHScroll(page)
      await page.screenshot({ path: test.info().outputPath(`home-marquee-${width}.png`), fullPage: true })
    })

    test('poster badge: only shows with dates', async ({ page }) => {
      await page.route('**/api/events?slugs=*', r =>
        r.fulfill({ json: { events: [ev('hamilton', 'b', '2026-12-21')], failed: [] } }),
      )
      await page.goto('/')
      const wall = page.getByRole('region', { name: 'Featured shows' })
      await expect(wall.locator('[data-badge="playing-now"]')).toHaveCount(1)
      await expect(wall.getByRole('link', { name: 'Hamilton, playing now' }).getByText('Playing now')).toBeVisible()
      await expect(wall.getByRole('link', { name: 'Les Misérables', exact: true })).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`home-badge-${width}.png`) })
    })

    test('no marquee when empty', async ({ page }) => {
      await page.route('**/api/events?slugs=*', r => r.fulfill({ json: { events: [], failed: [] } }))
      await page.goto('/')
      await expect(page.getByRole('region', { name: 'Featured shows' })).toBeVisible()
      await expect(page.getByText('Playing next')).toHaveCount(0)
    })

    test('no marquee when the API fails', async ({ page }) => {
      await page.route('**/api/events?slugs=*', r => r.fulfill({ status: 502, json: { error: 'x' } }))
      await page.goto('/')
      await expect(page.getByRole('region', { name: 'Featured shows' })).toBeVisible()
      await expect(page.getByText('Playing next')).toHaveCount(0)
    })

    test('typing swaps the wall for results', async ({ page }) => {
      await page.route('**/api/events?slugs=*', r => r.fulfill({ json: { events: [], failed: [] } }))
      await page.goto('/')
      await page.getByLabel('Search shows').fill('hamil')
      await expect(page.getByRole('region', { name: 'Featured shows' })).toHaveCount(0)
      await expect(page.locator('main a[href^="/show/"]').first()).toContainText('Hamilton')
    })
  })
}

test('light theme: poster titles stay cream on the dark gradient', async ({ page }) => {
  await page.addInitScript(`localStorage.setItem('theme', 'light')`)
  await page.route('**/api/events?slugs=*', r => r.fulfill({ json: { events: [], failed: [] } }))
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  const title = page.getByRole('region', { name: 'Featured shows' }).getByRole('link', { name: 'Hamilton' }).locator('span')
  await expect(title).toHaveCSS('color', 'rgb(251, 247, 234)')
  await page.screenshot({ path: test.info().outputPath('home-light.png'), fullPage: true })
})

test('posters show the show photo when there is one, the green card when not', async ({ page }) => {
  await page.route('**/api/events?slugs=*', r => r.fulfill({ json: { events: [], failed: [] } }))
  await page.goto('/')
  const wall = page.getByRole('region', { name: 'Featured shows' })
  await expect(wall.getByRole('link', { name: 'Hamilton' }).locator('img')).toHaveAttribute('src', /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/thumb\/.+\/960px-/)
  await expect(wall.getByRole('link', { name: 'A Strange Loop' }).locator('img')).toHaveCount(0)
})
