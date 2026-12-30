import { defineConfig, devices } from '@playwright/test'

// Runs against the built site: `npm run build` first.
// The port is not Astro's default, so the tests never pick up another site.
const url = 'http://localhost:4330'

export default defineConfig({
  testDir: 'test/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: url },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    // --ignore-lock keeps Astro from moving the server to the background when an
    // AI agent runs the tests.
    command: 'npm run preview -- --port 4330 --ignore-lock',
    url,
  },
})
