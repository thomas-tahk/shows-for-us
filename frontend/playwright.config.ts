import { createHash } from 'node:crypto'
import { defineConfig, devices } from '@playwright/test'

// One preview port per checkout: worktrees running e2e at once must not reuse each other's server
// (reuseExistingServer would silently test another branch's build). E2E_PORT overrides.
const PORT = Number(process.env.E2E_PORT) || 4200 + (createHash('sha1').update(import.meta.dirname).digest().readUInt16BE(0) % 700)

export default defineConfig({
  testDir: './e2e',
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    // Existing mocked-catalogue specs.
    { name: 'chromium', testIgnore: '**/verify/**', use: { ...devices['Desktop Chrome'] } },
    // Verify journeys: real public/ data, see .claude/skills/verify/SKILL.md.
    {
      name: 'verify-touch-390',
      testMatch: '**/verify/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
    },
    {
      name: 'verify-desktop-1280',
      testMatch: '**/verify/**/*.spec.ts',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
