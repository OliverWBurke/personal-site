import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { expect, test } from '@playwright/test'

// The header production sends. Terraform reads the same file.
const csp = readFileSync('infra/site/csp.txt', 'utf8').trim()

// Every page in the built sitemap, so a new page is covered automatically.
const sitemap = readFileSync('dist/sitemap-0.xml', 'utf8')
const pages = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map(
  ([, url]) => new URL(url).pathname,
)

for (const path of pages) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test(`${path} is accessible and meets the CSP (${colorScheme})`, async ({
      page,
    }) => {
      const errors: string[] = []
      page.on('console', (m) => m.type() === 'error' && errors.push(m.text()))
      page.on('pageerror', (error) => errors.push(error.message))
      await page.route('**/*', async (route) => {
        const response = await route.fetch()
        const headers = {
          ...response.headers(),
          'content-security-policy': csp,
        }
        await route.fulfill({ response, headers })
      })

      await page.emulateMedia({ colorScheme })
      const response = await page.goto(path)

      expect(response?.status()).toBe(200)
      await expect(page.locator('h1')).toHaveCount(1)
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      expect(errors).toEqual([])
    })
  }

  test(`${path} has no broken internal links`, async ({ page, request }) => {
    await page.goto(path)
    const links = await page
      .locator('a[href^="/"]')
      .evaluateAll((all) => all.map((a) => a.getAttribute('href')!))
    for (const link of new Set(links)) {
      expect((await request.get(link)).status(), link).toBe(200)
    }
  })
}

test('a missing page is a 404', async ({ page }) => {
  const response = await page.goto('/missing')
  expect(response?.status()).toBe(404)
  await expect(page.locator('h1')).toHaveText('Page not found')
})

test('a chosen theme survives a reload', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await page.getByRole('button', { name: 'Dark theme' }).click()
  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible()
})

test('the theme button follows the system setting', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await expect(page.getByRole('button', { name: 'Light theme' })).toBeVisible()
})

test('no page has placeholder text', async ({ page }) => {
  for (const path of pages) {
    await page.goto(path)
    const html = await page.content()
    expect(/lorem ipsum|dolor sit amet/i.test(html), path).toBe(false)
  }
})

test('no page scrolls sideways', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 })
  for (const path of pages) {
    await page.goto(path)
    const width = await page.evaluate(
      () => document.documentElement.scrollWidth,
    )
    expect(width, path).toBeLessThanOrEqual(320)
  }
})

test('every page title starts in the same place', async ({ page }) => {
  const positions = new Set<string>()
  for (const path of pages) {
    await page.goto(path)
    const box = await page.locator('h1').boundingBox()
    positions.add(`${box?.x}, ${box?.y}`)
  }
  expect([...positions]).toHaveLength(1)
})

test('the CV button opens the print dialog', async ({ page }) => {
  await page.addInitScript(() => {
    window.print = () => document.body.setAttribute('data-printed', '')
  })
  await page.goto('/cv')
  await page.getByRole('button', { name: 'Print or save as PDF' }).click()
  await expect(page.locator('body')).toHaveAttribute('data-printed')
})

test('the CV prints light, and without the page furniture', async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/cv')
  await page.getByRole('button', { name: 'Light theme' }).click()
  await page.getByRole('button', { name: 'Dark theme' }).click()
  await page.emulateMedia({ media: 'print', colorScheme: 'dark' })
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(page.locator('header')).toBeHidden()
  await expect(page.locator('footer')).toBeHidden()
  await expect(page.locator('[data-print]')).toBeHidden()
  await expect(page.locator('h1')).toBeVisible()

  const pdf = await page.pdf({ preferCSSPageSize: true })
  const sheets = pdf.toString('latin1').match(/\/Type\s*\/Page\b/g)
  expect(sheets?.length).toBeLessThanOrEqual(2)
})
