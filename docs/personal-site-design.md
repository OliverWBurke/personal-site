# oliverburke.uk: design document

- **Status:** draft
- **Date:** 2026-12-30
- **Owner:** Oliver Burke

## Summary

A personal bio and CV site at `https://oliverburke.uk`. It is a static [Astro](https://astro.build) site, stored in a private S3 bucket and served by CloudFront. Terraform defines the infrastructure, in the AWS account that also runs Cooklog. GitHub Actions checks every pull request, and deploys on merge to `main` without any stored AWS keys. The repo is public.

Most of the design is settled. [Open decisions](#open-decisions) lists what isn't, and [Launch plan](#launch-plan) gives the order of work. The [appendix](#appendix-starting-files) has the key config and code to start from.

## Goals

- Plain HTML that loads fast, is easy to find and is accessible.
- A content change is a pull request, and merging it publishes it.
- Very low cost and almost no upkeep: no servers and no database.
- Everything except the one-time admin user setup is in code.

## What it leaves out

- **Forms, sign-in and any backend.** Contact is a link.
- **Analytics scripts and cookies.** CloudFront's console reports give rough traffic numbers without a script, so there is no consent banner.
- **A blog or CMS.** Astro's content collections can add a blog later without changing anything else here.
- **A client-side framework.** The only JavaScript is a small theme script.

## Architecture

```text
Pull request ──▶ CI: lint, type-check, unit tests, build, browser tests
                      │
Merge to main ──▶ the same checks ──▶ upload the tested build to S3 ──▶ invalidate CloudFront

Visitor ──▶ Route 53 ──▶ CloudFront ──▶ private S3 bucket
                          ├─ function: www redirect, /cv to /cv/index.html
                          └─ security headers, HTTPS, real 404 page
```

## What already exists

| Thing | State | What this project does |
|---|---|---|
| `oliverburke.uk` | Registered at GoDaddy, which also hosts its DNS | Moves DNS to Route 53. The registration stays at GoDaddy |
| `cooklog.oliverburke.uk` | Delegated by NS records in GoDaddy to its own Route 53 zone | Copies those NS records to the new zone. The Cooklog zone doesn't change |
| AWS account | Runs Cooklog, and has GitHub's OIDC provider | Shares the account and reuses the provider. Cooklog's resources don't change |
| Email on `oliverburke.uk` | At least one address is in use | Copies every mail record before the switch |
| `oliver-personal-site` folder | An untouched Vite starter with no commits | Replaced by the new repo |

## The site

### Framework

Astro in static output mode. Each file in `src/pages` becomes an HTML page at build time, so there is nothing to run in production. Components are `.astro` files, which send no JavaScript to the browser.

- **Why not a React app?** A bio and CV have no interactivity to justify one. It would send a JavaScript runtime to show text, and need extra work to be indexed well.
- **Why not plain HTML files?** Astro adds shared layouts, Markdown pages, scoped CSS, hashed assets and a sitemap for very little configuration.

### Structure

```text
astro.config.mjs
public/                # served as-is: theme.js, favicon, social image
src/
  layouts/             # BaseLayout (head, header, footer), TextLayout (Markdown pages)
  components/          # page sections, header, footer, theme toggle
  pages/               # index.astro, cv.md, 404.astro, robots.txt.ts
  styles/              # tokens.css, global.css
test/
  unit/                # Vitest: theme script, CloudFront function
  e2e/                 # Playwright: the built site
infra/
  bootstrap/           # state bucket, DNS zone, GitHub roles, budget. Applied by hand
  site/                # DNS records, certificate, bucket, CloudFront. Applied by CI
.github/workflows/     # ci.yml, deploy.yml, infra.yml
```

One npm package at the root. There is no need for workspaces or Docker: `npm run dev` is the whole development environment.

### Content

- Mostly text pages, such as the CV, are Markdown. Pages with more layout are `.astro`.
- Content lives in the repo and changes through pull requests.
- The repo and its history are public. Keep a phone number, home address and date of birth out of the CV from the first commit, because deleting them later doesn't remove them from history. Oliver's personal email address is fine to include, both in commits and on the site.

### Styling

- **Tokens.** `tokens.css` holds every colour, size and space as a CSS custom property. Components use the tokens and never hard-code a value, so a redesign is mostly one file.
- **Scoped CSS.** Each component styles itself in its own `<style>` block. No CSS framework.
- **Fluid headings.** Large text scales with `clamp()`, so it needs no breakpoints.
- **Fonts.** Any web fonts are self-hosted `.woff2` files, with their licences beside them. The security policy blocks font services.

### Light and dark themes

- Each colour token has both values, as `light-dark(<light>, <dark>)`. The page follows the visitor's system setting with no JavaScript.
- A header button switches to the other theme and remembers the choice in `localStorage`.
- `theme.js` loads as a blocking script in `<head>`, so a remembered theme applies before the page is drawn and nothing flashes.
- Without JavaScript the button is hidden, and the system setting still applies.

### Search and sharing

- `BaseLayout.astro` sets the title, description, canonical URL and Open Graph tags on every page.
- The build generates `sitemap-index.xml` and `robots.txt`.
- The 404 page is marked `noindex`.
- `public/social-image.png` (1200 x 630) is the link preview image.

## Hosting

### AWS account

The site shares the AWS account that runs Cooklog. [Decision 0001](decisions/0001-share-the-cooklog-aws-account.md) explains why. Nothing separates the two projects by default, so this one keeps to itself:

- **Admin user.** A separate `personal-site-admin` IAM user applies the bootstrap. This separates credentials and the audit trail, not access: an admin can still change anything in the account.
- **GitHub roles.** They are limited to this site's resources, and denied access to Cooklog's certificates and CloudFront resources. See [GitHub roles](#github-roles).
- **Names.** Roles, the budget and CloudFront resources start with `personal-site`, and buckets with `oliverburke-uk`.
- **Tags.** Everything that can be tagged has `Project = personal-site`, which the budget uses to count only this site's costs.
- **OIDC provider.** An account can have only one for GitHub. It belongs to Cooklog's Terraform, and this project only looks it up. Removing it there would stop deploys here.

### DNS

The whole `oliverburke.uk` zone moves to Route 53. The bare domain has to point at CloudFront, and DNS doesn't allow a CNAME there. Route 53 solves this with alias records, which [GoDaddy doesn't offer](https://docs.aws.amazon.com/amplify/latest/userguide/to-add-a-custom-domain-managed-by-godaddy.html).

This is the riskiest step in the project, because it also carries email and Cooklog. The [launch plan](#2-move-dns) keeps it separate from everything else.

From then on, a DNS change for any purpose is a pull request to `infra/site/dns.tf`. All records are public in the repo, though anyone can already look most of them up.

### CloudFront and S3

- **Private bucket.** Only this CloudFront distribution can read it, through Origin Access Control.
- **One distribution, two names.** The certificate covers `oliverburke.uk` and `www.oliverburke.uk`. CloudFront needs it in `us-east-1`; everything else regional is in `eu-west-2`.
- **One CloudFront Function** (`rewrite.js`) does two jobs:
  - redirects `www` to the bare domain with a 301, keeping the path but dropping any query string, which the site doesn't use;
  - maps `/cv` to `/cv/index.html`, where Astro puts the page.
- **Real 404s.** A missing page returns `404.html` with a 404 status.
- **Caching.** Files in `_astro/` have a hash in their name and are cached for a year. Browsers revalidate everything else, so a deploy shows up straight away.

### Security

- **Content Security Policy.** Scripts, styles, fonts and images load only from the site itself, and nothing runs inline. The policy is one file, `infra/site/csp.txt`, which both Terraform and the browser tests read.
- **What the policy rules out.** Inline `<script>` and `style="..."` don't work. `astro.config.mjs` stops Astro inlining small files. It also turns off syntax highlighting, which writes inline styles.
- **HSTS.** Browsers remember to use HTTPS for two years. `include_subdomains` starts as `false`: on the bare domain it would force HTTPS on every subdomain, including any used by an email provider. Turn it on only after checking that they all support it.
- **Other headers.** No framing, no content-type sniffing, and a short referrer.

### Cost

Expect about $0.50 a month for the Route 53 zone. At this scale S3 costs pennies, and CloudFront should stay within its free allowance, which it shares with Cooklog. A budget alert emails if this site's costs for the month are heading past $4.

## Infrastructure as code

Two small Terraform stacks, with no modules, because nothing is reused.

| Stack | Contains | Applied by |
|---|---|---|
| `infra/bootstrap` | State bucket, DNS zone, three IAM roles, budget | You, locally, rarely |
| `infra/site` | DNS records, certificate, bucket, CloudFront | CI, on merge to `main` |

The split is a security boundary. CI can change the site but has no IAM permissions, so a compromised workflow can't give itself more access. The DNS zone is in the bootstrap for the same reason: its ID is then known when the roles are created, so CI can be limited to that one zone and can't delete it.

State for both stacks lives in the private S3 bucket. **State is never committed**, and neither is `terraform.tfvars`.

### GitHub roles

Workflows get short-lived AWS credentials through OIDC. Each role trusts exactly one kind of job in this repo.

| Role | Trusted job | Can do |
|---|---|---|
| `personal-site-infra-plan` | Pull requests | Read this site's DNS zone, bucket settings and Terraform state, and all certificate and CloudFront settings |
| `personal-site-infra-apply` | Jobs in the `prod-infra` environment | Change this site's DNS records and bucket, and any certificate or CloudFront resource except Cooklog's |
| `personal-site-deploy` | Jobs in the `prod-site` environment | Write to the site bucket and invalidate any CloudFront distribution except Cooklog's |

Both environments allow only the `main` branch, so a pull request can't use the two roles that change things.

**Keep the Cooklog list up to date.** Certificates and CloudFront resources get their IDs when they are created, so the roles can't be limited to this site's in advance. Instead, `cooklog_arns` in `terraform.tfvars` lists Cooklog's, and the two roles that change things are denied all access to them. When Cooklog gains a certificate or CloudFront resource, add it and apply the bootstrap again.

**Use the new subject format.** GitHub repos created after 15 July 2026 identify themselves to AWS [with numeric IDs](https://github.blog/changelog/2026-04-23-immutable-subject-claims-for-github-actions-oidc-tokens/), as `repo:<owner>@<owner-id>/<repo>@<repo-id>:...`. Most examples online show the older form without IDs, which would be refused. The subject includes the repo name, so settle the name before the bootstrap.

## Checks and deployment

### Tests

Enough to catch what would actually break a small static site.

| Check | Catches |
|---|---|
| ESLint and Prettier | Mistakes and inconsistent formatting |
| `astro check` | Type errors, including missing page titles and descriptions |
| Vitest | Faults in the theme script and the CloudFront function, the only two pieces of logic |
| Playwright on the built site | See below |
| `terraform validate` | Broken infrastructure code |

The Playwright tests run at desktop and phone sizes. They check that:

- every page in the sitemap loads, has one `<h1>`, passes the [axe](https://github.com/dequelabs/axe-core) accessibility checks in both themes, and works under the production security policy;
- internal links work;
- a missing page is a 404;
- a chosen theme survives a reload.

New pages are covered automatically, because the list comes from the sitemap. There is no coverage target and no visual regression testing. Run Lighthouse by hand at launch and after a redesign.

### Workflows

| Workflow | Runs on | Does |
|---|---|---|
| `ci.yml` | Pull requests, and as part of a deploy | All the checks above |
| `deploy.yml` | Push to `main`, or by hand | Runs `ci.yml`, then uploads that exact build |
| `infra.yml` | Changes to `infra/site` | Plan on a pull request, apply on merge |

- **Nothing deploys unless the checks pass**, and what ships is the build that was tested. The job holding AWS credentials never runs npm code.
- **Upload order matters.** New hashed assets go first, then pages, then old assets are removed, so no page ever refers to a missing file.
- **To roll back**, revert the commit and merge. This takes a normal deploy.
- **Read the plan before merging an infra change**, because merging applies it. If a change needs both infrastructure and content, merge the infrastructure first.

### Working in a public repo

- Protect `main`: require a pull request and passing checks.
- Turn on secret scanning with push protection.
- Require approval before workflows run for outside contributors.
- Plans appear only in the workflow log, with the AWS account ID masked. They aren't posted as comments.
- Role ARNs are stored as secrets, to keep the account ID out of logs. They aren't credentials.
- Actions are pinned to commit SHAs. Dependabot updates them, npm packages and Terraform providers weekly, after a 7-day wait.
- Dependabot pull requests that touch Terraform are validated but not planned. Run the plan locally before merging them.

## Launch plan

### 1. Admin user, repo and bootstrap

1. Create a `personal-site-admin` IAM user in the existing AWS account, and a local CLI profile with the same name.
2. Create the public GitHub repo with its protection rules, and add the [starting files](#appendix-starting-files) and a minimal page. Hold back two parts until step 3: `deploy.yml`, which has nowhere to deploy yet, and all of `infra/site` except `main.tf` and the zone lookup and copied records in `dns.tf`. Merging the certificate before DNS moves would leave the apply waiting for a validation that can't happen.
3. Get the repo's OIDC subject and put it in `infra/bootstrap/terraform.tfvars`, along with `alert_email`:

   ```bash
   gh api repos/<owner>/<repo> \
     --jq '"github_subject = \"repo:\(.owner.login)@\(.owner.id)/\(.name)@\(.id)\""'
   ```

4. List Cooklog's certificates and CloudFront resources, and add their ARNs to `terraform.tfvars` as `cooklog_arns`. Nothing for this site exists yet, so everything these print is Cooklog's:

   ```bash
   export AWS_PROFILE=personal-site-admin
   account=$(aws sts get-caller-identity --query Account --output text)
   for region in us-east-1 eu-west-2; do
     aws acm list-certificates --region "$region" --output text \
       --query 'CertificateSummaryList[].[CertificateArn]'
   done
   aws cloudfront list-distributions --output text \
     --query 'DistributionList.Items[].[ARN]'
   aws cloudfront list-functions --output text \
     --query 'FunctionList.Items[].[FunctionMetadata.FunctionARN]'
   aws cloudfront list-origin-access-controls --output text \
     --query 'OriginAccessControlList.Items[].[Id]' |
     sed "s|^|arn:aws:cloudfront::$account:origin-access-control/|"
   aws cloudfront list-response-headers-policies --type custom --output text \
     --query 'ResponseHeadersPolicyList.Items[].[ResponseHeadersPolicy.Id]' |
     sed "s|^|arn:aws:cloudfront::$account:response-headers-policy/|"
   ```

5. Apply `infra/bootstrap` locally. Check that the plan only adds resources. Then uncomment its `backend` block and run `terraform init -migrate-state`.
6. In the Billing console, activate `Project` as a cost allocation tag. It can take a day to appear, and the budget counts nothing until it is active.
7. Create the `prod-infra` and `prod-site` environments, limited to `main`. Add the secrets: `PLAN_ROLE_ARN` on the repo, `APPLY_ROLE_ARN` on `prod-infra` and `DEPLOY_ROLE_ARN` on `prod-site`.

**Done when** a pull request that touches `infra/site` gets as far as printing a plan. If AWS refuses the role, compare the subject in CloudTrail's `AssumeRoleWithWebIdentity` event with the one in the role.

### 2. Move DNS

Nothing visible should change in this step.

1. **List every record at GoDaddy.** Export the zone file, and check it against the DNS page by hand. Look for MX, SPF, DKIM, DMARC, domain verification, and the `cooklog` NS records.
2. **Check for GoDaddy features that depend on its DNS**, such as domain or email forwarding. These need a replacement first.
3. **If DNSSEC is on, turn it off** and wait for the DS record to expire. Leaving it on takes the domain offline after the switch.
4. **Lower the TTLs at GoDaddy**, then wait for the old ones to run out. AWS suggests two days for NS records.
5. **Create the copied records.** Fill in `existing_records` in `dns.tf` and merge it. CI adds them to the zone from the bootstrap, but nothing uses it yet.
6. **Compare old and new.** For each record, ask both sets of name servers and check the answers match:

   ```bash
   dig +short MX oliverburke.uk @<godaddy-name-server>
   dig +short MX oliverburke.uk @<route-53-name-server>
   ```

7. **Switch the name servers** at GoDaddy to the four from `terraform output name_servers` in `infra/bootstrap`.

**Done when** email sends and receives, and `cooklog.oliverburke.uk` still loads. **To undo it**, put GoDaddy's name servers back. Leave the GoDaddy records in place for a week in case.

### 3. Hosting

1. If the copied records include an old A or CNAME record for the bare domain or `www`, remove them first. They clash with the new ones.
2. Merge the rest of `infra/site`. CI creates the certificate, bucket and distribution.
3. Set `DISTRIBUTION_ID` as a variable on `prod-site`, from `terraform output distribution_id`.
4. Merge `deploy.yml`, which runs the first deploy.

**Done when** these all give the expected answer:

```bash
curl -sI https://oliverburke.uk/          # 200, with the security headers
curl -sI https://oliverburke.uk/cv        # 200
curl -sI https://oliverburke.uk/missing   # 404
curl -sI https://www.oliverburke.uk/cv    # 301 to https://oliverburke.uk/cv
```

### 4. Design, content and launch

This can happen alongside steps 1 to 3. Hold back `cv.md` and any real content until it is ready to be public, or add a `noindex` placeholder first.

**Done when** the real content is live, Lighthouse shows no accessibility or SEO failures, and a shared link shows the right preview.

## Open decisions

| Decision | Suggestion |
|---|---|
| Pages | `/` for the bio and `/cv` for the CV |
| Downloadable CV | A print stylesheet on `/cv`, so the browser can save a clean PDF and there is only one version to maintain |
| Contact | Links to LinkedIn and GitHub, plus Oliver's personal email address. Including the email is settled, accepting that it will be scraped |
| Visual design: fonts, palette, social image | Decide before building pages. The appendix uses placeholders |
| Repo name | Decide first, since the AWS roles depend on it |
| Licence | MIT for the code, with the written content and images excluded |

## Appendix: starting files

The files that took some working out. They come from a working skeleton with placeholder content: it built and passed every check here, the workflows passed `actionlint`, and both Terraform stacks validated. The Terraform has since changed to share Cooklog's AWS account, and both stacks validate again. **Nothing has been applied to AWS yet**, so the role permissions in particular are untested.

Left out because they are routine:

- the pages, header, footer, `TextLayout.astro` and `global.css`;
- `favicon.svg`, `social-image.png` and the README;
- `robots.txt.ts`, which prints the sitemap URL from Astro's `site` setting;
- `tsconfig.json`, which extends `astro/tsconfigs/strict`, and the Prettier config, which needs `prettier-plugin-astro`;
- `vitest.config.ts`, which must limit Vitest to `test/unit/**/*.test.ts` so it ignores the Playwright tests;
- `.gitignore`, which must cover `*.tfstate`, `*.tfstate.*`, `*.tfvars` and `.terraform/`. Do commit the `.terraform.lock.hcl` files.

### Install

Needs Node 24.16 or later. TypeScript stays on 6.0 until `astro check` and `typescript-eslint` support 7.

```bash
npm install astro@^7 @astrojs/sitemap@^3
npm install -D @astrojs/check typescript@~6.0 @types/node@^24 \
  eslint @eslint/js eslint-plugin-astro typescript-eslint @typescript-eslint/parser globals \
  prettier prettier-plugin-astro vitest jsdom @types/jsdom \
  @playwright/test @axe-core/playwright
```

### Project config

`package.json`

```json
{
  "name": "personal-site",
  "private": true,
  "type": "module",
  "engines": {
    "node": ">=24.16.0"
  },
  "scripts": {
    "dev": "astro dev",
    "build": "astro build",
    "preview": "astro preview",
    "check": "astro check",
    "lint": "eslint . && prettier --check .",
    "format": "prettier --write .",
    "test:unit": "vitest run",
    "test:e2e": "playwright test"
  }
}
```

`astro.config.mjs`

```js
import sitemap from '@astrojs/sitemap'
import { defineConfig } from 'astro/config'

export default defineConfig({
  site: 'https://oliverburke.uk',
  output: 'static',
  // /cv, not /cv/. Pages still build to cv/index.html, which the CloudFront
  // Function serves for /cv.
  trailingSlash: 'never',
  build: {
    format: 'directory',
    // The CSP allows stylesheets from 'self' only, so never inline them.
    inlineStylesheets: 'never',
  },
  // Shiki writes inline style attributes, which the CSP blocks.
  markdown: { syntaxHighlight: false },
  integrations: [sitemap()],
  // Keep every asset a file, so nothing needs data: in the CSP.
  vite: { build: { assetsInlineLimit: 0 } },
})
```

`eslint.config.js`

```js
import js from '@eslint/js'
import astro from 'eslint-plugin-astro'
import { defineConfig } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  { ignores: ['dist', '.astro', '**/.terraform'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  astro.configs.recommended,
  {
    // Served as-is to the browser as classic scripts.
    files: ['public/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.browser },
  },
  {
    // The CloudFront Function. CloudFront calls handler() by name.
    files: ['infra/site/rewrite.js'],
    languageOptions: { sourceType: 'script' },
    rules: { '@typescript-eslint/no-unused-vars': 'off' },
  },
)
```

`playwright.config.ts`

```ts
import { defineConfig, devices } from '@playwright/test'

// Runs against the built site: `npm run build` first.
export default defineConfig({
  testDir: 'test/e2e',
  forbidOnly: !!process.env.CI,
  use: { baseURL: 'http://localhost:4321' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run preview',
    url: 'http://localhost:4321',
    reuseExistingServer: !process.env.CI,
  },
})
```

### Site

`src/layouts/BaseLayout.astro`

```astro
---
import SiteFooter from '../components/SiteFooter.astro'
import SiteHeader from '../components/SiteHeader.astro'
import '../styles/tokens.css'
import '../styles/global.css'

interface Props {
  title: string
  description: string
  /** Keep the page out of search results, such as the 404 page. */
  noindex?: boolean
}

const { title, description, noindex = false } = Astro.props
const canonical = new URL(Astro.url.pathname, Astro.site)
const socialImage = new URL('/social-image.png', Astro.site)
---

<!doctype html>
<html lang="en-GB">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>{title}</title>
    <meta name="description" content={description} />
    {noindex ? (
      <meta name="robots" content="noindex" />
    ) : (
      <link rel="canonical" href={canonical} />
    )}

    <link rel="icon" href="/favicon.svg" type="image/svg+xml" />
    <link rel="sitemap" href="/sitemap-index.xml" />

    <meta property="og:type" content="website" />
    <meta property="og:locale" content="en_GB" />
    <meta property="og:title" content={title} />
    <meta property="og:description" content={description} />
    <meta property="og:url" content={canonical} />
    <meta property="og:image" content={socialImage} />
    <meta name="twitter:card" content="summary_large_image" />

    <!-- Blocking on purpose: it applies a stored theme before first paint. -->
    <script is:inline src="/theme.js"></script>
  </head>
  <body>
    <SiteHeader />
    <main id="main" class="container">
      <slot />
    </main>
    <SiteFooter />
  </body>
</html>
```

`src/components/ThemeToggle.astro`

```astro
---
// public/theme.js does the work. Without JavaScript the button stays hidden.
---

<button type="button" data-theme-toggle aria-pressed="false">
  Dark theme
</button>

<style>
  button {
    display: none;
    padding: var(--spacing-2) var(--spacing-4);
    font: inherit;
    color: var(--color-fg);
    background: transparent;
    border: 1px solid var(--color-muted);
    border-radius: var(--radius-md);
    cursor: pointer;
  }

  :global(html.js) button {
    display: inline-block;
  }
</style>
```

`src/styles/tokens.css`

```css
/* Design tokens. Components use these and never hard-code a value. */
:root {
  /* Follows the system; [data-theme] below overrides it. */
  color-scheme: light dark;

  /* Placeholder palette: light value, dark value. */
  --color-bg: light-dark(#ffffff, #16181d);
  --color-fg: light-dark(#16181d, #f4f5f7);
  --color-muted: light-dark(#5a606b, #a4abb8);
  --color-border: light-dark(#dfe2e7, #333842);
  --color-accent: light-dark(#1f5fbf, #8ab6ff);

  --font-family-base: system-ui, sans-serif;
  --text-body-size: 1rem;
  --text-heading-1-size: clamp(2rem, 1.519rem + 1.975vw, 3rem);
  --text-heading-2-size: 1.5rem;

  --spacing-2: 0.5rem;
  --spacing-4: 1rem;
  --spacing-6: 1.5rem;
  --spacing-12: 3rem;

  --width-page: 60rem;
  --width-measure: 36rem;
  --radius-md: 0.5rem;
}

[data-theme='light'] {
  color-scheme: light;
}

[data-theme='dark'] {
  color-scheme: dark;
}
```

`public/theme.js`

```js
/*
 * The visitor's theme choice. Loaded as a blocking script in <head>, so a
 * stored choice is on <html> before first paint. With no stored choice nothing
 * is set and the page follows the system setting.
 *
 * A click on any <button data-theme-toggle> switches to the opposite of the
 * theme shown and stores it. aria-pressed is "true" while dark is shown.
 */
;(function () {
  'use strict'

  var KEY = 'theme'
  var root = document.documentElement
  var systemDark = window.matchMedia('(prefers-color-scheme: dark)')

  function readStored() {
    try {
      var value = localStorage.getItem(KEY)
      return value === 'light' || value === 'dark' ? value : null
    } catch {
      return null // Storage is blocked.
    }
  }

  function shown() {
    var system = systemDark.matches ? 'dark' : 'light'
    return root.getAttribute('data-theme') || system
  }

  function syncToggles() {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (el) {
      el.setAttribute('aria-pressed', String(shown() === 'dark'))
    })
  }

  var stored = readStored()
  if (stored) root.setAttribute('data-theme', stored)
  // Toggles stay hidden until this class is set, so without JavaScript there
  // is no button that does nothing.
  root.classList.add('js')

  document.addEventListener('DOMContentLoaded', syncToggles)
  systemDark.addEventListener('change', syncToggles)
  document.addEventListener('click', function (event) {
    if (!event.target.closest('[data-theme-toggle]')) return
    var next = shown() === 'dark' ? 'light' : 'dark'
    root.setAttribute('data-theme', next)
    try {
      localStorage.setItem(KEY, next)
    } catch {
      // Storage is blocked: the choice lasts for this page only.
    }
    syncToggles()
  })
})()
```

### Tests

`test/unit/theme.test.ts`

```ts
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
    addEventListener: () => {},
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
  win.document.dispatchEvent(new win.Event('DOMContentLoaded'))
  const button = win.document.querySelector('button')!
  return {
    theme: () => win.document.documentElement.getAttribute('data-theme'),
    pressed: () => button.getAttribute('aria-pressed'),
    stored: () => win.localStorage.getItem('theme'),
    click: () =>
      button.firstElementChild!.dispatchEvent(
        new win.MouseEvent('click', { bubbles: true }),
      ),
  }
}

it('follows the system setting without a stored choice', () => {
  expect(load().theme()).toBeNull()
  expect(load({ systemDark: true }).pressed()).toBe('true')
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
  expect(page.pressed()).toBe('false')
})

it('still switches when storage is blocked', () => {
  const page = load({ blocked: true })
  page.click()
  expect(page.theme()).toBe('dark')
})
```

`test/unit/rewrite.test.ts`

```ts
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
```

`test/e2e/site.spec.ts`

```ts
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
})
```

### Terraform

`infra/bootstrap/main.tf`

```hcl
terraform {
  required_version = ">= 1.14"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  # Uncomment after the first apply, then run `terraform init -migrate-state`.
  # backend "s3" {
  #   bucket       = "oliverburke-uk-tfstate"
  #   key          = "bootstrap/terraform.tfstate"
  #   region       = "eu-west-2"
  #   use_lockfile = true
  # }
}

provider "aws" {
  region  = "eu-west-2"
  profile = "personal-site-admin"

  default_tags {
    tags = { Project = "personal-site" }
  }
}

# All set in terraform.tfvars, which is not committed.
variable "github_subject" {
  description = "Start of the repo's OIDC subject: repo:<owner>@<owner-id>/<repo>@<repo-id>"
  type        = string
}

variable "alert_email" {
  description = "Address for the budget alert"
  type        = string
}

variable "cooklog_arns" {
  description = "Cooklog's certificates and CloudFront resources, which CI must not touch"
  type        = list(string)

  validation {
    condition     = length(var.cooklog_arns) > 0
    error_message = "List Cooklog's ARNs, or CI could change them."
  }
}

data "aws_caller_identity" "current" {}

locals {
  site_bucket_arn = "arn:aws:s3:::oliverburke-uk-site"

  # Role name => the only OIDC subject that may assume it.
  roles = {
    personal-site-infra-plan  = "${var.github_subject}:pull_request"
    personal-site-infra-apply = "${var.github_subject}:environment:prod-infra"
    personal-site-deploy      = "${var.github_subject}:environment:prod-site"
  }
}

# --- Terraform state ---------------------------------------------------------

resource "aws_s3_bucket" "tf_state" {
  bucket = "oliverburke-uk-tfstate"

  lifecycle {
    prevent_destroy = true
  }
}

resource "aws_s3_bucket_versioning" "tf_state" {
  bucket = aws_s3_bucket.tf_state.id
  versioning_configuration {
    status = "Enabled"
  }
}

resource "aws_s3_bucket_public_access_block" "tf_state" {
  bucket                  = aws_s3_bucket.tf_state.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# --- DNS zone ----------------------------------------------------------------

# Here rather than in infra/site, so the roles below can be limited to it.
resource "aws_route53_zone" "main" {
  name = "oliverburke.uk"

  # Recreating the zone changes its name servers and takes the domain down.
  lifecycle {
    prevent_destroy = true
  }
}

output "name_servers" {
  value = aws_route53_zone.main.name_servers
}

# --- GitHub Actions roles ----------------------------------------------------

# One per account, and Cooklog's Terraform owns it.
data "aws_iam_openid_connect_provider" "github" {
  url = "https://token.actions.githubusercontent.com"
}

data "aws_iam_policy_document" "assume" {
  for_each = local.roles

  statement {
    actions = ["sts:AssumeRoleWithWebIdentity"]
    principals {
      type        = "Federated"
      identifiers = [data.aws_iam_openid_connect_provider.github.arn]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:aud"
      values   = ["sts.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "token.actions.githubusercontent.com:sub"
      values   = [each.value]
    }
  }
}

resource "aws_iam_role" "github" {
  for_each = local.roles

  name               = each.key
  assume_role_policy = data.aws_iam_policy_document.assume[each.key].json
}

# Reads that both infra roles need.
data "aws_iam_policy_document" "read" {
  statement {
    actions = [
      "acm:Describe*", "acm:Get*", "acm:List*",
      "cloudfront:Describe*", "cloudfront:Get*", "cloudfront:List*",
      "route53:GetChange", "route53:ListHostedZones", "route53:ListHostedZonesByName",
    ]
    resources = ["*"]
  }
  statement {
    actions   = ["route53:GetHostedZone", "route53:List*"]
    resources = [aws_route53_zone.main.arn]
  }
  statement {
    actions   = ["s3:Get*", "s3:List*"]
    resources = [local.site_bucket_arn]
  }
  statement {
    actions   = ["s3:ListBucket"]
    resources = [aws_s3_bucket.tf_state.arn]
  }
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.tf_state.arn}/site/*"]
  }
}

# A deny always wins, so this holds whatever else a role is allowed.
data "aws_iam_policy_document" "protect_cooklog" {
  statement {
    effect    = "Deny"
    actions   = ["*"]
    resources = var.cooklog_arns
  }
}

# Plan runs with -lock=false, so read access is all it needs.
resource "aws_iam_role_policy" "plan" {
  role   = aws_iam_role.github["personal-site-infra-plan"].id
  policy = data.aws_iam_policy_document.read.json
}

# No IAM permissions: roles change only in this stack, which is applied locally.
data "aws_iam_policy_document" "apply" {
  source_policy_documents = [
    data.aws_iam_policy_document.read.json,
    data.aws_iam_policy_document.protect_cooklog.json,
  ]

  statement {
    actions   = ["acm:*", "cloudfront:*"]
    resources = ["*"]
  }
  statement {
    actions   = ["route53:ChangeResourceRecordSets"]
    resources = [aws_route53_zone.main.arn]
  }
  statement {
    actions   = ["s3:*"]
    resources = [local.site_bucket_arn]
  }
  statement {
    actions   = ["s3:PutObject", "s3:DeleteObject"]
    resources = ["${aws_s3_bucket.tf_state.arn}/site/*"]
  }
}

resource "aws_iam_role_policy" "apply" {
  role   = aws_iam_role.github["personal-site-infra-apply"].id
  policy = data.aws_iam_policy_document.apply.json
}

data "aws_iam_policy_document" "deploy" {
  source_policy_documents = [data.aws_iam_policy_document.protect_cooklog.json]

  statement {
    actions   = ["s3:ListBucket"]
    resources = [local.site_bucket_arn]
  }
  statement {
    actions   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
    resources = ["${local.site_bucket_arn}/*"]
  }
  statement {
    actions   = ["cloudfront:CreateInvalidation"]
    resources = ["arn:aws:cloudfront::${data.aws_caller_identity.current.account_id}:distribution/*"]
  }
}

resource "aws_iam_role_policy" "deploy" {
  role   = aws_iam_role.github["personal-site-deploy"].id
  policy = data.aws_iam_policy_document.deploy.json
}

output "role_arns" {
  value = { for name, role in aws_iam_role.github : name => role.arn }
}

# --- Cost alert --------------------------------------------------------------

resource "aws_budgets_budget" "monthly" {
  name         = "personal-site-monthly"
  budget_type  = "COST"
  limit_amount = "5"
  limit_unit   = "USD"
  time_unit    = "MONTHLY"

  # Counts nothing until Project is activated as a cost allocation tag.
  cost_filter {
    name   = "TagKeyValue"
    values = ["user:Project$personal-site"]
  }

  notification {
    comparison_operator        = "GREATER_THAN"
    threshold                  = 80
    threshold_type             = "PERCENTAGE"
    notification_type          = "FORECASTED"
    subscriber_email_addresses = [var.alert_email]
  }
}
```

`infra/site/main.tf`

```hcl
terraform {
  required_version = ">= 1.14"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 6.0"
    }
  }

  backend "s3" {
    bucket       = "oliverburke-uk-tfstate"
    key          = "site/terraform.tfstate"
    region       = "eu-west-2"
    use_lockfile = true
  }
}

provider "aws" {
  region = "eu-west-2"

  default_tags {
    tags = { Project = "personal-site" }
  }
}

# CloudFront only accepts certificates from us-east-1.
provider "aws" {
  alias  = "us_east_1"
  region = "us-east-1"

  default_tags {
    tags = { Project = "personal-site" }
  }
}

locals {
  domain  = "oliverburke.uk"
  aliases = [local.domain, "www.${local.domain}"]
}
```

`infra/site/dns.tf`

```hcl
# Created in infra/bootstrap.
data "aws_route53_zone" "main" {
  name = local.domain
}

# Records that are nothing to do with this site, copied from GoDaddy.
locals {
  existing_records = {
    # Delegates cooklog.oliverburke.uk to Cooklog's own zone.
    cooklog = {
      name = "cooklog", type = "NS", ttl = 3600
      records = [
        "ns-0000.awsdns-00.com.", # the four values GoDaddy has today
      ]
    }
    # mx, spf, dkim, dmarc, domain verification, ... from the inventory.
  }
}

resource "aws_route53_record" "existing" {
  for_each = local.existing_records

  zone_id = data.aws_route53_zone.main.zone_id
  name    = trimprefix("${each.value.name}.${local.domain}", ".")
  type    = each.value.type
  ttl     = each.value.ttl
  records = each.value.records
}

resource "aws_acm_certificate" "site" {
  provider = aws.us_east_1

  domain_name               = local.domain
  subject_alternative_names = ["www.${local.domain}"]
  validation_method         = "DNS"

  lifecycle {
    create_before_destroy = true
  }
}

resource "aws_route53_record" "validation" {
  for_each = {
    for option in aws_acm_certificate.site.domain_validation_options :
    option.domain_name => option
  }

  zone_id = data.aws_route53_zone.main.zone_id
  name    = each.value.resource_record_name
  type    = each.value.resource_record_type
  ttl     = 60
  records = [each.value.resource_record_value]
}

resource "aws_acm_certificate_validation" "site" {
  provider = aws.us_east_1

  certificate_arn         = aws_acm_certificate.site.arn
  validation_record_fqdns = [for record in aws_route53_record.validation : record.fqdn]
}

resource "aws_route53_record" "site" {
  for_each = {
    for pair in setproduct(local.aliases, ["A", "AAAA"]) :
    "${pair[0]} ${pair[1]}" => { name = pair[0], type = pair[1] }
  }

  zone_id = data.aws_route53_zone.main.zone_id
  name    = each.value.name
  type    = each.value.type

  alias {
    name                   = aws_cloudfront_distribution.site.domain_name
    zone_id                = aws_cloudfront_distribution.site.hosted_zone_id
    evaluate_target_health = false
  }
}
```

`infra/site/cdn.tf`

```hcl
resource "aws_s3_bucket" "site" {
  bucket = "oliverburke-uk-site"
}

resource "aws_s3_bucket_public_access_block" "site" {
  bucket                  = aws_s3_bucket.site.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

resource "aws_s3_bucket_versioning" "site" {
  bucket = aws_s3_bucket.site.id
  versioning_configuration {
    status = "Enabled"
  }
}

# Only this distribution can read the bucket.
data "aws_iam_policy_document" "bucket" {
  statement {
    actions   = ["s3:GetObject"]
    resources = ["${aws_s3_bucket.site.arn}/*"]
    principals {
      type        = "Service"
      identifiers = ["cloudfront.amazonaws.com"]
    }
    condition {
      test     = "StringEquals"
      variable = "AWS:SourceArn"
      values   = [aws_cloudfront_distribution.site.arn]
    }
  }
}

resource "aws_s3_bucket_policy" "site" {
  bucket = aws_s3_bucket.site.id
  policy = data.aws_iam_policy_document.bucket.json
}

resource "aws_cloudfront_origin_access_control" "site" {
  name                              = "personal-site"
  origin_access_control_origin_type = "s3"
  signing_behavior                  = "always"
  signing_protocol                  = "sigv4"
}

resource "aws_cloudfront_function" "rewrite" {
  name    = "personal-site-rewrite"
  runtime = "cloudfront-js-2.0"
  code    = file("${path.module}/rewrite.js")
}

resource "aws_cloudfront_response_headers_policy" "security" {
  name = "personal-site-security"

  security_headers_config {
    strict_transport_security {
      access_control_max_age_sec = 63072000 # two years
      # This is the apex, so true would cover every subdomain. See "Security".
      include_subdomains = false
      override           = true
    }
    content_security_policy {
      content_security_policy = trimspace(file("${path.module}/csp.txt"))
      override                = true
    }
    content_type_options {
      override = true
    }
    frame_options {
      frame_option = "DENY"
      override     = true
    }
    referrer_policy {
      referrer_policy = "strict-origin-when-cross-origin"
      override        = true
    }
  }
}

data "aws_cloudfront_cache_policy" "optimized" {
  name = "Managed-CachingOptimized"
}

resource "aws_cloudfront_distribution" "site" {
  enabled             = true
  is_ipv6_enabled     = true
  http_version        = "http2and3"
  default_root_object = "index.html"
  aliases             = local.aliases
  price_class         = "PriceClass_100"

  origin {
    domain_name              = aws_s3_bucket.site.bucket_regional_domain_name
    origin_id                = "s3"
    origin_access_control_id = aws_cloudfront_origin_access_control.site.id
  }

  default_cache_behavior {
    target_origin_id           = "s3"
    viewer_protocol_policy     = "redirect-to-https"
    allowed_methods            = ["GET", "HEAD"]
    cached_methods             = ["GET", "HEAD"]
    compress                   = true
    cache_policy_id            = data.aws_cloudfront_cache_policy.optimized.id
    response_headers_policy_id = aws_cloudfront_response_headers_policy.security.id

    function_association {
      event_type   = "viewer-request"
      function_arn = aws_cloudfront_function.rewrite.arn
    }
  }

  # Without s3:ListBucket, S3 answers a missing key with 403, so map both.
  dynamic "custom_error_response" {
    for_each = [403, 404]
    content {
      error_code            = custom_error_response.value
      response_code         = 404
      response_page_path    = "/404.html"
      error_caching_min_ttl = 0
    }
  }

  restrictions {
    geo_restriction {
      restriction_type = "none"
    }
  }

  viewer_certificate {
    acm_certificate_arn      = aws_acm_certificate_validation.site.certificate_arn
    ssl_support_method       = "sni-only"
    minimum_protocol_version = "TLSv1.2_2021"
  }
}

output "distribution_id" {
  value = aws_cloudfront_distribution.site.id
}
```

`infra/site/rewrite.js`

```js
// CloudFront Function, viewer request. Redirects www to the apex, then maps a
// page's path to the file Astro built: /cv and /cv/ both to /cv/index.html.
// A path whose last segment has a dot is a file and passes through.
function handler(event) {
  var request = event.request
  var host = request.headers.host.value
  var uri = request.uri

  if (host.startsWith('www.')) {
    return {
      statusCode: 301,
      statusDescription: 'Moved Permanently',
      headers: { location: { value: 'https://' + host.slice(4) + uri } },
    }
  }

  if (uri.endsWith('/')) {
    request.uri = uri + 'index.html'
  } else if (!uri.split('/').pop().includes('.')) {
    request.uri = uri + '/index.html'
  }
  return request
}
```

`infra/site/csp.txt`

```text
default-src 'self'; form-action 'none'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'
```

### GitHub

`.github/workflows/ci.yml`

```yaml
name: CI

on:
  pull_request:
  workflow_call: # deploy.yml runs these same checks before it deploys

permissions:
  contents: read

jobs:
  site:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0
        with:
          node-version: 24
          cache: npm
      - run: npm ci
      - run: npm run lint
      - run: npm run check
      - run: npm run test:unit
      - run: npm run build
      - run: npx playwright install --with-deps --only-shell chromium
      - run: npm run test:e2e
      # deploy.yml ships this exact build.
      - uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
        with:
          name: dist
          path: dist
          retention-days: 7

  terraform:
    runs-on: ubuntu-latest
    strategy:
      matrix:
        stack: [bootstrap, site]
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: hashicorp/setup-terraform@dfe3c3f87815947d99a8997f908cb6525fc44e9e # v4.0.1
        with:
          terraform_version: '1.14.9'
      - run: terraform fmt -check -recursive infra
      - run: terraform -chdir=infra/${{ matrix.stack }} init -backend=false
      - run: terraform -chdir=infra/${{ matrix.stack }} validate
```

`.github/workflows/deploy.yml`

```yaml
name: Deploy

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read

# An older build must not overwrite a newer one.
concurrency:
  group: deploy
  cancel-in-progress: false

jobs:
  checks:
    uses: ./.github/workflows/ci.yml

  deploy:
    needs: checks
    runs-on: ubuntu-latest
    environment: prod-site
    permissions:
      id-token: write
    env:
      BUCKET: oliverburke-uk-site
    steps:
      - uses: actions/download-artifact@9000827ccba6bdab643e8b6fd33ac0654aef8333 # v8.0.2
        with:
          name: dist
          path: dist
      - uses: aws-actions/configure-aws-credentials@789683517d297d8e6dae7a179e3ab5483a61a739 # v6.3.3
        with:
          role-to-assume: ${{ secrets.DEPLOY_ROLE_ARN }}
          aws-region: eu-west-2
          mask-aws-account-id: true
      # Hashed assets first, so no new page refers to a file that isn't there
      # yet. Then everything else, revalidated on every request. Old hashed
      # assets are removed last.
      - name: Sync to S3
        working-directory: dist
        run: |
          immutable="public, max-age=31536000, immutable"
          aws s3 sync _astro "s3://$BUCKET/_astro" --cache-control "$immutable"
          aws s3 sync . "s3://$BUCKET" --delete --exclude "_astro/*" \
            --cache-control "public, max-age=0, must-revalidate"
          aws s3 sync _astro "s3://$BUCKET/_astro" --delete --cache-control "$immutable"
      - name: Invalidate CloudFront
        run: |
          aws cloudfront create-invalidation --paths "/*" \
            --distribution-id "${{ vars.DISTRIBUTION_ID }}"
```

`.github/workflows/infra.yml`

```yaml
name: Infra

on:
  pull_request:
    paths: ['infra/site/**', '.github/workflows/infra.yml']
  push:
    branches: [main]
    paths: ['infra/site/**', '.github/workflows/infra.yml']

permissions:
  contents: read
  id-token: write

env:
  TF_IN_AUTOMATION: 'true'

jobs:
  plan:
    # Forks get no OIDC token and Dependabot gets no Actions secrets, so skip both.
    if: >-
      github.event_name == 'pull_request' &&
      github.actor != 'dependabot[bot]' &&
      github.event.pull_request.head.repo.full_name == github.repository
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: aws-actions/configure-aws-credentials@789683517d297d8e6dae7a179e3ab5483a61a739 # v6.3.3
        with:
          role-to-assume: ${{ secrets.PLAN_ROLE_ARN }}
          aws-region: eu-west-2
          mask-aws-account-id: true
      - uses: hashicorp/setup-terraform@dfe3c3f87815947d99a8997f908cb6525fc44e9e # v4.0.1
        with:
          terraform_version: '1.14.9'
      - run: terraform -chdir=infra/site init
      - run: terraform -chdir=infra/site plan -lock=false

  apply:
    if: github.event_name == 'push'
    runs-on: ubuntu-latest
    environment: prod-infra
    concurrency:
      group: infra-apply
      cancel-in-progress: false
    steps:
      - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
      - uses: aws-actions/configure-aws-credentials@789683517d297d8e6dae7a179e3ab5483a61a739 # v6.3.3
        with:
          role-to-assume: ${{ secrets.APPLY_ROLE_ARN }}
          aws-region: eu-west-2
          mask-aws-account-id: true
      - uses: hashicorp/setup-terraform@dfe3c3f87815947d99a8997f908cb6525fc44e9e # v4.0.1
        with:
          terraform_version: '1.14.9'
      - run: terraform -chdir=infra/site init
      - run: terraform -chdir=infra/site apply -auto-approve
```

`.github/dependabot.yml`

```yaml
version: 2
updates:
  # Each entry waits 7 days after a release, so broken or malicious releases can
  # be caught first. Security updates skip the wait. Majors are done by hand.
  - package-ecosystem: npm
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 7 }
    groups: { npm: { update-types: [minor, patch] } }
    ignore:
      - dependency-name: '*'
        update-types: ['version-update:semver-major']

  - package-ecosystem: github-actions
    directory: /
    schedule: { interval: weekly }
    cooldown: { default-days: 7 }
    groups: { actions: { update-types: [minor, patch] } }

  - package-ecosystem: terraform
    directories: [/infra/bootstrap, /infra/site]
    schedule: { interval: weekly }
    cooldown: { default-days: 7 }
    groups: { terraform: { update-types: [minor, patch] } }
```
