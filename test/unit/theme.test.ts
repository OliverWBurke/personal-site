import { readFileSync } from 'node:fs'
import { JSDOM } from 'jsdom'
import { expect, it } from 'vitest'

const source = readFileSync(
  new URL('../../public/theme.js', import.meta.url),
  'utf8',
)

/** A fresh page that runs theme.js as the site does. */
function load({ stored = '', systemDark = false, blocked = false } = {}) {
  const { window: win } = new JSDOM(
    '<button data-theme-toggle><span>Dark theme</span></button>',
    { url: 'https://site.test/', runScripts: 'outside-only' },
  )
  win.matchMedia = (() => ({
    matches: systemDark,
  })) as unknown as typeof win.matchMedia
  if (stored) win.localStorage.setItem('theme', stored)
  if (blocked) {
    Object.defineProperty(win, 'localStorage', {
      get() {
        throw new Error('Blocked')
      },
    })
  }
  win.eval(source)
  const button = win.document.querySelector('button')!
  return {
    theme: () => win.document.documentElement.getAttribute('data-theme'),
    stored: () => win.localStorage.getItem('theme'),
    click: () =>
      button.firstElementChild!.dispatchEvent(
        new win.MouseEvent('click', { bubbles: true }),
      ),
  }
}

it('follows the system setting without a stored choice', () => {
  expect(load().theme()).toBeNull()
  expect(load({ systemDark: true }).theme()).toBeNull()
})

it('applies a stored choice and ignores an invalid one', () => {
  expect(load({ stored: 'dark' }).theme()).toBe('dark')
  expect(load({ stored: 'sepia' }).theme()).toBeNull()
})

it('switches to the opposite theme and stores it', () => {
  const page = load({ systemDark: true })
  page.click()
  expect(page.theme()).toBe('light')
  expect(page.stored()).toBe('light')
})

it('still switches when storage is blocked', () => {
  const page = load({ blocked: true })
  page.click()
  expect(page.theme()).toBe('dark')
})
