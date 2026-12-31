// The ONE place the public site origin is defined. Everything that needs an absolute URL
// (astro.config, sitemap, structured data, feeds, llms.txt, OpenSearch, OG cards, scripts)
// imports from here. Plain TypeScript without Astro or Vite imports so Node can load it
// directly (astro.config.mjs and the maintenance scripts do).
//
// Override for previews or a domain migration with the SITE_URL environment variable, for
// example `SITE_URL=https://staging.example.org bun run build`.

/** The live production origin. */
export const DEFAULT_SITE_URL = 'https://docs.aliammari.dev';

function normalise(raw: string | undefined): string {
  const value = (raw ?? '').trim();
  if (!value) return DEFAULT_SITE_URL;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`SITE_URL is not a valid absolute URL: ${value}`);
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:')
    throw new Error(`SITE_URL must be http(s): ${value}`);
  if (url.pathname !== '/' || url.search || url.hash || url.username || url.password)
    throw new Error('SITE_URL must be an origin without a path, credentials, query or fragment');
  return url.origin;
}

/** Origin without a trailing slash, for example `https://docs.aliammari.dev`. */
export const SITE_URL: string = normalise(
  typeof process !== 'undefined' ? process.env?.SITE_URL : undefined,
);

/** Host only, for example `docs.aliammari.dev` (IndexNow, OG card footers). */
export const SITE_HOST: string = new URL(SITE_URL).host;

/**
 * Origin to use at render time. Prefer Astro's configured `site` (which comes from SITE_URL),
 * and fall back to SITE_URL so there is no second hard-coded default.
 */
export function siteOrigin(site?: URL | string | null): string {
  return site ? new URL(site.toString()).origin : SITE_URL;
}

/** Absolute URL for a site path such as `/en/hubs/`. */
export function absoluteUrl(path: string, origin: string = SITE_URL): string {
  return origin.replace(/\/$/, '') + (path.startsWith('/') ? path : '/' + path);
}
