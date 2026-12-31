/**
 * Display labels for the catalog's use-case tags (cross-cutting filters).
 *
 * Kept in a standalone module so the Zod schema, Astro components, and
 * browser scripts share one source of truth without a circular import.
 * Tags supplement — never replace — the primary domain (`category`).
 */
export const tagLabels = {
  local: 'Local',
  offline: 'Offline',
  'self-hosted': 'Self-hosted',
  'no-login': 'No login',
  api: 'API',
  'browser-extension': 'Browser extension',
  cli: 'CLI',
  'desktop-app': 'Desktop app',
  byok: 'Bring your own key',
} as const;

export type Tag = keyof typeof tagLabels;

export const tagValues = Object.keys(tagLabels) as [Tag, ...Tag[]];
