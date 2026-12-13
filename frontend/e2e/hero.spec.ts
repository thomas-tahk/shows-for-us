import { test, expect } from './catalogFixture'

// String form: the e2e tsconfig has no DOM lib.
const layerTransform = (page: import('@playwright/test').Page) =>
  page.evaluate(`getComputedStyle(document.querySelector('[data-parallax]')).transform`)

for (const [width, height] of [[390, 844], [1280, 800]]) {
  test.describe(`show hero (${width}px)`, () => {
    test.use({ viewport: { width, height } })

    test('Hamilton: photo, credit, title, byline', async ({ page }) => {
      await page.goto('/show/hamilton')
      const hero = page.locator('header[data-hero]')
      await expect(hero).toHaveAttribute('data-hero', 'photo')
      await expect(hero.getByRole('heading', { level: 1, name: 'Hamilton' })).toBeVisible()
      await expect(hero.getByRole('img', { name: /Hamilton, promotional image/ })).toBeVisible()
      await expect(hero.getByText(/Image by .*Jurvetson/)).toBeVisible()
      await expect(hero.getByRole('link', { name: 'source' })).toBeVisible()
      await expect(hero.getByText(/by Lin-Manuel Miranda/)).toBeVisible()
      await page.screenshot({ path: test.info().outputPath(`hero-hamilton-${width}.png`) })
    })

    test('hero text keeps contrast over a bright photo', async ({ page }) => {
      await page.goto('/show/hamilton')
      const hero = page.locator('header[data-hero="photo"]')
      await expect(hero.getByRole('img')).toBeVisible()
      await page.evaluate('window.scrollTo(0, 0)')
      for (const [label, locator, ink] of [
        ['eyebrow', hero.getByText('Featured musical'), [240, 205, 110]],
        ['title', hero.getByRole('heading', { level: 1 }), [251, 247, 234]],
        ['byline', hero.getByText(/by Lin-Manuel Miranda/), [227, 236, 230]],
      ] as const) {
        const box = (await locator.boundingBox())!
        // Strip of pure background just left of the text column (the page padding), at the text's height.
        const strip = await page.screenshot({ clip: { x: Math.max(box.x - 14, 0), y: box.y, width: 10, height: box.height } })
        const bg = (await page.evaluate(
          `(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
            const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
            const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
            let r = 0, g = 0, bl = 0, n = d.length / 4; for (let k = 0; k < d.length; k += 4) { r += d[k]; g += d[k+1]; bl += d[k+2] }
            return [r / n, g / n, bl / n] })('${strip.toString('base64')}')`,
        )) as number[]
        const lum = (c: readonly number[]) => {
          const [r, g, b] = c.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        const [hi, lo] = [lum(ink), lum(bg)].sort((a, b) => b - a)
        expect((hi + 0.05) / (lo + 0.05), label).toBeGreaterThanOrEqual(4.5)
      }
    })

    test('a photo that fails to load hides the photo and its credit', async ({ page }) => {
      await page.route('https://upload.wikimedia.org/**', route => route.abort())
      await page.goto('/show/hamilton')
      const hero = page.locator('header[data-hero]')
      await expect(hero).toHaveAttribute('data-hero', 'placeholder')
      await expect(hero.getByText(/Image by/)).toHaveCount(0)
      await expect(hero.getByRole('heading', { level: 1, name: 'Hamilton' })).toBeVisible()
    })

    test('catalogue show gets the styled placeholder, no photo or credit', async ({ page }) => {
      await page.goto('/show/show-boat')
      const hero = page.locator('header[data-hero]')
      await expect(hero).toHaveAttribute('data-hero', 'placeholder')
      await expect(hero.getByRole('heading', { level: 1, name: 'Show Boat' })).toBeVisible()
      await expect(hero.getByRole('img')).toHaveCount(0)
      await expect(hero.getByText(/Image by/)).toHaveCount(0)
      await page.screenshot({ path: test.info().outputPath(`hero-placeholder-${width}.png`) })
    })

    test('Hamilton: hero button jumps to the tickets block with a ticket link', async ({ page }) => {
      await page.route('**/api/events?show=hamilton*', route =>
        route.fulfill({ json: { events: [{ id: 'tm1', name: 'Hamilton', date: '2026-12-30', time: '19:30:00', url: 'https://tm.example/tm1', venue: 'Hobby Center', city: 'Houston', state: 'TX' }] } }),
      )
      await page.goto('/show/hamilton')
      const button = page.locator('header[data-hero]').getByRole('link', { name: 'Tickets / playing near you' })
      await expect(button).toBeVisible()
      await button.click()
      const block = page.locator('#tickets')
      await expect(block).toBeInViewport()
      await expect(block).toBeFocused()
      await expect(block.getByText('Houston, TX', { exact: false })).toBeVisible()
      await expect(block.getByRole('link', { name: /Tickets for/ })).toHaveAttribute('href', 'https://tm.example/tm1')
      await page.screenshot({ path: test.info().outputPath(`tickets-${width}.png`) })
    })

    test('hero layer moves on scroll', async ({ page }) => {
      await page.goto('/show/hamilton')
      const before = await layerTransform(page)
      await page.mouse.wheel(0, 200)
      await expect.poll(() => layerTransform(page)).not.toBe(before)
    })

    test.describe('reduced motion', () => {
      test.use({ reducedMotion: 'reduce' })
      test('hero layer stays put on scroll', async ({ page }) => {
        await page.goto('/show/hamilton')
        await expect(page.locator('header[data-hero]')).toBeVisible()
        await page.mouse.wheel(0, 200)
        await expect.poll(() => page.evaluate('window.scrollY')).toBeGreaterThan(100)
        expect(await layerTransform(page)).toBe('none')
      })
    })
  })
}
