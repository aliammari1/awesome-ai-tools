import sitemap from '@astrojs/sitemap';
import { defineConfig } from 'astro/config';
import { createSitemapOptions } from './src/lib/sitemap-options.mjs';
import { SITE_URL } from './src/lib/site.ts';

export default defineConfig({
  site: SITE_URL,
  output: 'static',
  trailingSlash: 'always',
  integrations: [sitemap(createSitemapOptions())],
  // No page renders Markdown code blocks. Shiki would add inline styles the CSP below forbids.
  markdown: { syntaxHighlight: false },
  vite: {
    // The data lab imports hyparquet only on its own page. Without pre-bundling, the dev server
    // discovers it mid-session, re-optimizes, and the browser's stale `?v=` URL returns an empty
    // response ("disallowed MIME type").
    optimizeDeps: { include: ['hyparquet'] },
  },
  security: {
    csp: {
      algorithm: 'SHA-256',
      directives: [
        "default-src 'self'",
        "img-src 'self' data:",
        "font-src 'self'",
        "connect-src 'self'",
        "base-uri 'self'",
        "form-action 'self'",
        "object-src 'none'",
        'upgrade-insecure-requests',
      ],
    },
  },
});
