export interface Section {
  id: string
  heading: string
  /** Lines in italics straight after the heading, such as an employer and dates. */
  details: string[]
  body: string
}

/** A paragraph that is only a link gets a class, so it can be styled as one. */
export function markActions(html: string): string {
  return html.replace(
    /<p>(<a [^>]*>(?:(?!<\/a>).)*<\/a>)<\/p>/gs,
    '<p class="action">$1</p>',
  )
}

/** A list where every item is `**Label:** value` becomes a <dl>. */
function labelledLists(html: string): string {
  return html.replace(/<ul>(.*?)<\/ul>/gs, (list, items: string) => {
    const all = items.match(/<li>.*?<\/li>/gs) ?? []
    const pairs = all.map((item) =>
      item.match(/^<li>\s*<strong>([^<]+):<\/strong>\s*(.+?)\s*<\/li>$/s),
    )
    if (!pairs.length || pairs.includes(null)) return list
    const rows = pairs.map(
      (pair) => `<div><dt>${pair![1]}</dt><dd>${pair![2]}</dd></div>`,
    )
    return `<dl>${rows.join('')}</dl>`
  })
}

/**
 * Splits a page's HTML at each <h2>, so the heading and the text can sit side
 * by side. Anything after a `---` line belongs to the page, not to a section.
 */
export function splitSections(html: string): {
  sections: Section[]
  after: string
} {
  const [main, ...rest] = markActions(html).split(/<hr\s*\/?>/)
  const parts = main.split(/(?=<h2[ >])/).filter((part) => part.trim())
  if (parts.length && !parts[0].startsWith('<h2')) {
    throw new Error(`Text before the first "##" heading: ${parts[0].trim()}`)
  }

  const sections = parts.map((part) => {
    const [, attributes, heading, content] = part.match(
      /^<h2([^>]*)>(.*?)<\/h2>(.*)$/s,
    )!
    const details = content.match(/^\s*<p>((?:\s*<em>[^<]*<\/em>)+)\s*<\/p>/)
    return {
      id: attributes.match(/id="([^"]*)"/)?.[1] ?? '',
      heading,
      details: details
        ? [...details[1].matchAll(/<em>([^<]*)<\/em>/g)].map((line) => line[1])
        : [],
      body: labelledLists(
        details ? content.slice(details[0].length) : content,
      ).trim(),
    }
  })
  return { sections, after: rest.join('').trim() }
}
