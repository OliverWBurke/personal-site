import { expect, it } from 'vitest'
import { markActions, splitSections } from '../../src/lib/sections'

it('splits at each h2 and lifts out the italic lines under it', () => {
  const { sections } = splitSections(
    '<h2 id="a">A &amp; B</h2>\n<p><em>Employer</em>\n<em>2020 to now</em></p>\n<p>One.</p>\n<h2 id="c">C</h2>\n<p>Two <em>really</em>.</p>',
  )
  expect(sections).toEqual([
    {
      id: 'a',
      heading: 'A &amp; B',
      details: ['Employer', '2020 to now'],
      body: '<p>One.</p>',
    },
    { id: 'c', heading: 'C', details: [], body: '<p>Two <em>really</em>.</p>' },
  ])
})

it('keeps what follows a rule out of the last section', () => {
  const { sections, after } = splitSections(
    '<h2 id="a">A</h2><p>One.</p><hr><p><a href="/cv">CV</a></p>',
  )
  expect(sections[0].body).toBe('<p>One.</p>')
  expect(after).toBe('<p class="action"><a href="/cv">CV</a></p>')
})

it('refuses text that would otherwise be lost', () => {
  expect(() => splitSections('<p>Lost.</p><h2>A</h2>')).toThrow('Lost.')
})

it('makes a <dl> only when every item has a label', () => {
  const body = (items: string) =>
    splitSections(`<h2>A</h2><ul>${items}</ul>`).sections[0].body
  const labelled = '<li><strong>Cloud:</strong> AWS</li>'
  expect(body(labelled)).toBe('<dl><div><dt>Cloud</dt><dd>AWS</dd></div></dl>')
  expect(body(`${labelled}<li>Other</li>`)).toContain('<ul>')
})

it('marks only links that are alone in their paragraph', () => {
  const inline = '<p>See <a href="/cv">the CV</a>.</p>'
  expect(markActions(inline)).toBe(inline)
})
