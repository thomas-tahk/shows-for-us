import { readFileSync } from 'node:fs'
import type { Page } from '@playwright/test'
import { load } from 'js-yaml'
import { test, expect } from './catalogFixture'

const { history } = load(readFileSync('content/shows/hamilton.yaml', 'utf8')) as { history: { chapter: string; years?: string }[] }

async function setTheme(page: Page, theme: 'light' | 'dark') {
  await page.evaluate(`localStorage.setItem('theme', '${theme}')`)
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme)
}

const viewports = [
  { name: 'touch-390', width: 390, height: 844 },
  { name: 'desktop-1280', width: 1280, height: 900 },
]
for (const vp of viewports) {
  for (const theme of ['light', 'dark'] as const) {
    test(`Hamilton story chapters (${vp.name}, ${theme})`, async ({ page }) => {
      const errors: string[] = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      await page.setViewportSize({ width: vp.width, height: vp.height })
      await page.goto('/show/hamilton')
      await setTheme(page, theme)

      const story = page.getByRole('region', { name: 'History' })
      await expect(story).toBeVisible()
      const chapters = story.getByRole('article')
      await expect(chapters).toHaveCount(history.length)

      const firstYears = await story.getByTestId('chapter-years').allTextContents()
      expect(firstYears).toHaveLength(history.filter((h) => h.years).length)
      const firsts = firstYears.map((y) => Number(y.slice(0, 4)))
      expect(firsts).toEqual([...firsts].sort((a, b) => a - b))
      expect(new Set(firsts).size).toBeGreaterThan(1)

      for (let i = 0; i < history.length; i++) {
        await expect(chapters.nth(i).getByRole('heading', { level: 3, name: history[i].chapter })).toBeVisible()
        await expect(chapters.nth(i).getByRole('link', { name: /Wikipedia/ })).toHaveAttribute('href', /en\.wikipedia\.org/)
      }
      expect(await story.innerText()).not.toMatch(/\b(Act|Prologue|Chapter)\b/i)

      expect(await page.evaluate(`document.scrollingElement.scrollWidth <= window.innerWidth`)).toBe(true)
      await story.scrollIntoViewIfNeeded()
      await story.screenshot({ path: test.info().outputPath(`story-${vp.name}-${theme}.png`) })
      await page.screenshot({ path: `/tmp/m3-7/story-${vp.name}-${theme}.png`, fullPage: true })
      expect(errors).toEqual([])
    })
  }
}
