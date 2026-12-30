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
