# personal-site

Code and deployment for my personal website, `https://oliverburke.uk`.

**Status:** structure only. Nothing is built or deployed yet.

- [Design document](docs/personal-site-design.md): what is being built, and the launch plan
- [Decisions](docs/decisions/README.md): choices made along the way, and why

## Structure

```text
docs/
  decisions/           # one file per decision
public/                # served as-is: theme script, favicon, social image
src/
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

Empty folders hold a `.gitkeep`. Delete it when the first real file goes in.
