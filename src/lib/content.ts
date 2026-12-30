import { getEntry } from 'astro:content'

/** A page's settings, and its Markdown body as HTML. */
export async function getPage(id: string) {
  const entry = await getEntry('pages', id)
  if (!entry) throw new Error(`src/content/${id}.md is missing`)
  return { ...entry.data, html: entry.rendered?.html ?? '' }
}

export async function getHome() {
  const entry = await getEntry('home', 'home')
  if (!entry) throw new Error('src/content/home.md is missing')
  return { ...entry.data, html: entry.rendered?.html ?? '' }
}

export async function getContact() {
  const entry = await getEntry('contact', 'contact')
  if (!entry) throw new Error('src/content/contact.yaml is missing')
  return entry.data
}
