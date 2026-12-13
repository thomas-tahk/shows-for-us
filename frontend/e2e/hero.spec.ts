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

    for (const theme of ['dark', 'light']) {
      test(`hero text keeps AA contrast over the bright stub photo (${theme} theme)`, async ({ page }) => {
        await page.addInitScript(`localStorage.setItem('theme', '${theme}')`)
        await page.goto('/show/hamilton')
        const hero = page.locator('header[data-hero="photo"]')
        await expect(hero.getByRole('img')).toBeVisible()
        await page.evaluate('window.scrollTo(0, 0)')
        // Hide glyphs and borders so a screenshot of each element's box is pure background (photo + scrim).
        await page.addStyleTag({ content: 'header[data-hero] * { color: transparent !important; border-color: transparent !important; text-decoration-color: transparent !important }' })
        const lum = (c: readonly number[]) => {
          const [r, g, b] = c.map(v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 })
          return 0.2126 * r + 0.7152 * g + 0.0722 * b
        }
        for (const [label, locator, ink] of [
          ['eyebrow', hero.getByText('Featured musical'), [240, 205, 110]],
          ['title', hero.getByRole('heading', { level: 1 }), [251, 247, 234]],
          ['byline', hero.getByText(/by Lin-Manuel Miranda/), [227, 236, 230]],
          ['chip', hero.getByRole('listitem').first(), [240, 205, 110]],
          ['draft note', hero.getByRole('note'), [227, 236, 230]],
          ['credit', hero.getByText(/Image by/), [227, 236, 230]],
        ] as const) {
          const box = (await locator.boundingBox())!
          const shot = await page.screenshot({ clip: { x: box.x, y: box.y, width: box.width, height: box.height } })
          // Brightest-5% pixel luminance: the worst spot under the text.
          const worst = (await page.evaluate(
            `(async b64 => { const i = new Image(); i.src = 'data:image/png;base64,' + b64; await i.decode();
              const c = document.createElement('canvas'); c.width = i.width; c.height = i.height;
              const x = c.getContext('2d'); x.drawImage(i, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data;
              const ls = []; for (let k = 0; k < d.length; k += 4) ls.push([d[k], d[k+1], d[k+2]]);
              return ls })('${shot.toString('base64')}')`,
          )) as number[][]
          const lums = worst.map(lum).sort((a, b) => a - b)
          const bright = lums[Math.floor(lums.length * 0.95)]
          const ratio = (lum(ink) + 0.05) / (bright + 0.05)
          console.log(`contrast ${theme} ${width}px ${label}: ${ratio.toFixed(2)}`)
          expect(ratio, `${label} ${theme} ${width}px`).toBeGreaterThanOrEqual(4.5)
        }
      })
    }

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
