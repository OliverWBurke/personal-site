# personal-site

Code and deployment for my personal website, `https://oliverburke.uk`.

**Status:** the site is built, with placeholder text. Nothing is deployed yet.

- [Design document](docs/personal-site-design.md): what is being built, and the launch plan
- [Decisions](docs/decisions/README.md): choices made along the way, and why

## Running it

You need Docker and `make`, and nothing else.

```bash
make dev       # http://localhost:4400, updates as you edit. Ctrl+C stops it
make check     # every check, before a pull request
```

CI runs the same checks on every pull request. To lint before each commit too, install [pre-commit](https://pre-commit.com) and run `make hooks` once.

The first run downloads what it needs, so it takes longer. `make` on its own lists the other commands.

## Editing the content

All the writing is in `src/content/`, with one file per page. You never need to touch the layout to change the wording.

The text is lorem ipsum for now. Git ignores the `drafts/` folder, so unfinished writing can sit there without being published.

- **Sections:** each `##` heading starts a new one.
- **Dates and employers:** put them in `*italics*` on the lines straight after the heading.
- **Labelled lists:** if every item starts like `- **Cloud:** AWS`, the list is shown in two columns.
- **Links:** a link on a line of its own is shown in bold, as a next step. After a `---` line, it sits below the sections.
- **Settings:** the block at the top of each file has the title, the search description and the intro. Put quotes around any value that contains a colon followed by a space.
- **Contact details:** these are in `contact.yaml`. The About page adds the email and LinkedIn links to its last section, so keep Contact last.
- **Photo:** replace `src/assets/headshot.jpg` with another 4:5 portrait.

If a job title or date changes, check `home.md`, `career.md`, `cv.md` and the job's own file.

## Structure

```text
docs/
  decisions/           # one file per decision
public/                # served as-is: scripts, favicon, social image
src/
  content/             # the writing, one file per page
  assets/              # photo and font
  layouts/             # page shells
  components/          # page sections, header, footer, theme toggle
  pages/               # each file becomes a page
  styles/              # design tokens and global CSS
test/
  unit/                # Vitest
  e2e/                 # Playwright, against the built site
infra/
  bootstrap/           # state bucket, DNS zone, GitHub roles, budget. Applied by hand
  site/                # DNS records, certificate, bucket, CloudFront. Applied by CI
.github/workflows/     # CI, deploy and infrastructure workflows
```
