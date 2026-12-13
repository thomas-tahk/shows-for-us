import { test, expect } from './catalogFixture'

test('the people fixture route serves Lin-Manuel Miranda from the shard and the SPA fallback for the rest', async ({ page }) => {
  await page.goto('/')
  const got = await page.evaluate(async () => {
    const shard = (await (await fetch('/people/109.json')).json()) as { people: Record<string, { name: string }> }
    const gone = await fetch('/people/031.json')
    return { name: shard.people.Q1646482?.name, goneType: gone.headers.get('content-type') }
  })
  expect(got.name).toBe('Lin-Manuel Miranda')
  expect(got.goneType).toContain('text/html')
})
