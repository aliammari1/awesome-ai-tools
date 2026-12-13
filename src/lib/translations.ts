import type { Locale } from './locales';
import { defaultLocale } from './locales';
import { isStale, translationSchema, type Translation } from './translations-schema';

// Tolerant of "none": with no files the glob is an empty object and every description is English.
const files = import.meta.glob<unknown>('../../catalog/translations/*/*.json', {
  eager: true,
  import: 'default',
});

const byLocale = new Map<string, Map<string, Translation>>();
for (const [path, raw] of Object.entries(files)) {
  const match = path.match(/\/translations\/([^/]+)\/([^/]+)\.json$/);
  if (!match) continue;
  // Invalid files are ignored here (the page falls back to English); `bun run validate:translations`
  // is the gate that reports them.
  const parsed = translationSchema.safeParse(raw);
  if (!parsed.success) continue;
  const [, locale, toolId] = match;
  const bucket = byLocale.get(locale!) ?? new Map<string, Translation>();
  bucket.set(toolId!, parsed.data);
  byLocale.set(locale!, bucket);
}

export interface TranslatedDescription {
  text: string;
  /** True only when `text` is a reviewed, current, non-illustrative translation in `locale`. */
  translated: boolean;
}

/**
 * The description to show for a tool in a locale. Falls back to the English description, with
 * `translated: false`, when there is no translation, it is stale (English changed since review),
 * or it is an illustrative example. Never invents text.
 */
export function translatedDescription(
  tool: { id: string; description: string },
  locale: Locale | string,
): TranslatedDescription {
  const english = { text: tool.description, translated: false };
  if (locale === defaultLocale) return { text: tool.description, translated: true };
  const entry = byLocale.get(locale)?.get(tool.id);
  if (!entry || entry.illustrative || isStale(entry, tool.description)) return english;
  return { text: entry.description, translated: true };
}

/**
 * Whether the page for this tool is really localized and so may appear in hreflang clusters and the
 * sitemap for `locale`. English is always true.
 */
export function hasReviewedTranslation(
  tool: { id: string; description: string },
  locale: Locale | string,
): boolean {
  return translatedDescription(tool, locale).translated;
}
