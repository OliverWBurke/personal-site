import { defineConfig } from 'vitest/config'

export default defineConfig({
  // Leaves test/e2e to Playwright.
  test: { include: ['test/unit/**/*.test.ts'] },
})
