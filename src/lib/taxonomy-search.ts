/**
 * Client-safe query expansion through taxonomy aliases (ALI-227).
 *
 * No JSON or server imports: the page serialises the alias table (only when some record carries
 * capabilities or use cases) and browser scripts rebuild the expander from it. With no payload
 * the expander is a no-op, so searches behave exactly as before until data exists.
 *
 * Keys are `<vocabulary>:<termId>`, for example `capabilities:agents`, so two vocabularies can
 * never collide.
 */

export interface TaxonomySearchPayload {
  /** Normalised alias, label or id-with-spaces mapped to a term key. */
  aliases: Array<[string, string]>;
  /** Term key mapped to its display label, used to make labels searchable on cards. */
  labels: Record<string, string>;
}

const normalize = (value: string) =>
  value.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').trim();

const tokenize = (text: string) =>
  normalize(text)
    .split(/[^\p{L}\p{N}+#.]+/u)
    .filter(Boolean);
const MAX_PHRASE_WORDS = 4;

/** Returns the term keys a query's words or phrases resolve to. Empty when nothing matches. */
export function createAliasExpander(
  payload: TaxonomySearchPayload | null | undefined,
): (query: string) => string[] {
  if (!payload || payload.aliases.length === 0) return () => [];
  const byAlias = new Map<string, string[]>();
  for (const [alias, key] of payload.aliases) {
    const normalized = tokenize(alias).join(' ');
    const list = byAlias.get(normalized) ?? [];
    if (!list.includes(key)) list.push(key);
    byAlias.set(normalized, list);
  }
  return (query: string) => {
    const words = tokenize(query);
    const found = new Set<string>();
    for (let start = 0; start < words.length; start++) {
      for (let size = 1; size <= MAX_PHRASE_WORDS && start + size <= words.length; size++) {
        for (const key of byAlias.get(words.slice(start, start + size).join(' ')) ?? [])
          found.add(key);
      }
    }
    return [...found];
  };
}

/** Parses the serialised payload from a `<script type="application/json">` node. */
export function readTaxonomyPayload(
  doc: Pick<Document, 'getElementById'>,
  id = 'taxonomy-search-data',
): TaxonomySearchPayload | null {
  const node = doc.getElementById(id);
  if (!node?.textContent) return null;
  try {
    const parsed = JSON.parse(node.textContent) as TaxonomySearchPayload;
    return Array.isArray(parsed.aliases) && parsed.labels ? parsed : null;
  } catch {
    return null;
  }
}
