# 0002: Pages, content and visual design

- **Status:** Accepted
- **Date:** 2026-12-30

## Context

The [design document](../personal-site-design.md) left the pages, the downloadable CV, the contact links and the visual design open. A finished design now covers all of them. It has a lot of writing, which needs to be easy to change.

## Decision

- **Pages:** Home, Career, one page each for Reward Gateway Edenred and PredictX, About, and a CV.
- **Content:** one Markdown file per page in `src/content/`, separate from the layout.
- **CV download:** a print stylesheet on `/cv`, so there is only one version to maintain.
- **Contact:** links to email, LinkedIn and GitHub in the footer.
- **Look:** Schibsted Grotesk, and a green palette built from a few brand values, in light and dark.

## Alternatives

- **A content management system.** Far more than one person's site needs.
- **Writing inside the page files.** Fewer files, but every wording change would mean editing layout code.
- **Storing each job once and reusing it everywhere.** Nothing would repeat, but the pages describe each job differently, and a page would no longer read as one piece of text.
- **A separate PDF of the CV.** It would drift from the web page.

## Consequences

- Changing the wording needs no knowledge of the site's code.
- A new job means editing up to four content files. The README lists them.
- A new job page also needs its name added to `src/pages/career/[job].astro`.
