import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

const source = readFileSync(
  new URL('../../infra/site/rewrite.js', import.meta.url),
  'utf8',
)
const handler = new Function(`${source}; return handler`)()

const run = (uri: string, host = 'oliverburke.uk') =>
  handler({ request: { uri, headers: { host: { value: host } } } })

it.each([
  ['/', '/index.html'],
  ['/cv', '/cv/index.html'],
  ['/cv/', '/cv/index.html'],
  ['/theme.js', '/theme.js'],
  ['/_astro/a.b1c2.css', '/_astro/a.b1c2.css'],
])('maps %s to %s', (uri, expected) => {
  expect(run(uri).uri).toBe(expected)
})

it('redirects www to the apex and keeps the path', () => {
  const response = run('/cv', 'www.oliverburke.uk')
  expect(response.statusCode).toBe(301)
  expect(response.headers.location.value).toBe('https://oliverburke.uk/cv')
})
