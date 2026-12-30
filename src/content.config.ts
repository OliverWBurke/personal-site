import { glob } from 'astro/loaders'
import { z } from 'astro/zod'
import { defineCollection } from 'astro:content'

// strictObject, so a misspelt setting fails the build instead of being ignored.
const page = {
  /** The browser tab, and the main heading unless `heading` is set. */
  title: z.string(),
  heading: z.string().optional(),
  /** Shown in search results and link previews. */
  description: z.string(),
  /** The large text under the main heading. */
  intro: z.string(),
}

const files = (pattern: string | string[]) =>
  glob({ base: './src/content', pattern })

export const collections = {
  pages: defineCollection({
    loader: files(['*.md', '!home.md']),
    schema: z.strictObject(page),
  }),
  home: defineCollection({
    loader: files('home.md'),
    schema: z.strictObject({
      ...page,
      career: z.strictObject({
        heading: z.string(),
        jobs: z.array(
          z.strictObject({
            dates: z.string(),
            role: z.string(),
            company: z.string(),
            summary: z.string(),
            link: z.string().startsWith('/'),
          }),
        ),
      }),
      topics: z.strictObject({
        heading: z.string(),
        items: z.array(z.strictObject({ title: z.string(), text: z.string() })),
      }),
    }),
  }),
  contact: defineCollection({
    loader: files('contact.yaml'),
    schema: z.strictObject({
      name: z.string(),
      location: z.string(),
      email: z.email(),
      linkedin: z.url(),
      github: z.url(),
    }),
  }),
}
