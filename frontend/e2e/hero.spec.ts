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
