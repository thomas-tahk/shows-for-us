import { expect, test } from '@playwright/test'

test('theme toggle switches to light and remembers the choice', async ({ page }) => {
  await page.goto('/')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page.getByRole('button', { name: 'Light mode' }).click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')
  await expect(page.getByRole('button', { name: 'Dark mode' })).toBeVisible()
})

test('light theme keeps the emerald identity: dark-green bar, search card and footer on a pale-green page', async ({ page }) => {
  await page.addInitScript(`localStorage.setItem('theme', 'light')`)
  await page.goto('/')
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(211, 227, 216)')
  await expect(page.getByTestId('site-nav')).toHaveCSS('background-color', 'rgb(14, 47, 38)')
  await expect(page.getByTestId('site-footer')).toHaveCSS('background-color', 'rgb(14, 47, 38)')
  await expect(page.getByLabel('Search shows')).toHaveCSS('background-color', 'rgb(7, 31, 25)')
})
