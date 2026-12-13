import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { test as base, expect } from '@playwright/test'

// The e2e specs never read public/catalog/: the weekly refresh replaces it with ~5,900 real shows.
// Every test serves e2e/fixtures/catalog/ instead (a copy of the sample catalogue),
// and gets a stub for Wikimedia images.
const FIXTURE_DIR = join(import.meta.dirname, 'fixtures', 'catalog')
// Opaque, clearly visible stand-in for Wikimedia images (a real run must not depend on upload.wikimedia.org).
export const IMAGE_STUB = {
  status: 200,
  contentType: 'image/svg+xml',
  body: '<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="900"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a560a"/><stop offset="1" stop-color="#1d4a3c"/></linearGradient></defs><rect width="1600" height="900" fill="url(#g)"/><circle cx="800" cy="450" r="260" fill="#c9d6cf"/></svg>',
}
const SPA_FALLBACK = '<!doctype html><html><head><title>Shows For Us</title></head><body><div id="root"></div></body></html>'

export function readFixture(path: string): string | null {
  // Only the shapes the app requests; anything else is "missing".
  if (!/^(index|shows\/\d{3})\.json$/.test(path)) return null
  try {
    return readFileSync(join(FIXTURE_DIR, path), 'utf8')
  } catch {
    return null
  }
}

export const test = base.extend<{ catalogFixture: void }>({
  catalogFixture: [
    async ({ page }, use) => {
      await page.route('**/catalog/**', route => {
        const path = new URL(route.request().url()).pathname.replace(/^.*\/catalog\//, '')
        const body = readFixture(path)
        // Missing files are answered like vite preview / Vercel: index.html, 200, text/html.
        if (body === null) return route.fulfill({ status: 200, contentType: 'text/html', body: SPA_FALLBACK })
        return route.fulfill({ status: 200, contentType: 'application/json', body })
      })
      await page.route('https://upload.wikimedia.org/**', route =>
        route.fulfill(IMAGE_STUB),
      )
      await use()
    },
    { auto: true },
  ],
})

export { expect }
