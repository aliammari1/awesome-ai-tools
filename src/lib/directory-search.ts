export interface SearchDoc {
  id: string;
  name: string;
  text: string;
  category?: string;
  subcategory?: string;
  pricing?: string;
  openSource?: string;
  tags?: string[];
  /** Taxonomy term keys (`capabilities:agents`) the record carries. Empty when none recorded. */
  terms?: string[];
}

export interface ParsedSearchQuery {
  raw: string;
  textQuery: string;
  terms: string[];
  phrases: string[];
  excludes: string[];
  domains: string[];
  types: string[];
  pricing: string[];
  tags: string[];
  oss: 'true' | 'false' | null;
  hasConstraints: boolean;
}

export const normalizeTerm = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

/**
 * Parse structured operators (`domain:`, `oss:yes`, `type:`, `tag:`, `-exclude`, `"exact phrase"`)
 * alongside free-text search terms.
 */
export function parseSearchQuery(rawQuery: string): ParsedSearchQuery {
  const phrases: string[] = [];
  const excludes: string[] = [];
  const domains: string[] = [];
  const types: string[] = [];
  const pricing: string[] = [];
  const tags: string[] = [];
  let oss: 'true' | 'false' | null = null;
  const freeTokens: string[] = [];

  let working = rawQuery.replace(/[“”]/g, '"');
  working = working.replace(/"([^"]+)"/g, (_match, phrase: string) => {
    const clean = normalizeTerm(phrase);
    if (clean) phrases.push(clean);
    return ' ';
  });

  for (const rawToken of working.split(/\s+/).filter(Boolean)) {
    const lower = normalizeTerm(rawToken);
    if (!lower) continue;

    if (lower.startsWith('domain:') || lower.startsWith('category:')) {
      const val = lower.slice(lower.indexOf(':') + 1).trim();
      if (val) domains.push(val);
    } else if (lower.startsWith('type:') || lower.startsWith('sub:')) {
      const val = lower.slice(lower.indexOf(':') + 1).trim();
      if (val) types.push(val);
    } else if (lower.startsWith('pricing:')) {
      const val = lower.slice(lower.indexOf(':') + 1).trim();
      if (val) pricing.push(val);
    } else if (lower.startsWith('tag:')) {
      const val = lower.slice(lower.indexOf(':') + 1).trim();
      if (val) tags.push(val);
    } else if (lower.startsWith('oss:')) {
      const val = lower.slice(4).trim();
      if (val === 'yes' || val === 'true' || val === '1') oss = 'true';
      else if (val === 'no' || val === 'false' || val === '0') oss = 'false';
    } else if (lower.startsWith('-') && lower.length > 1) {
      excludes.push(lower.slice(1));
    } else {
      freeTokens.push(lower);
    }
  }

  const textQuery = [...freeTokens, ...phrases].join(' ').trim();
  const terms = [...freeTokens, ...phrases.flatMap((p) => p.split(/\s+/).filter(Boolean))].filter(
    (t) => t.length >= 2,
  );

  const hasConstraints = Boolean(
    textQuery ||
    phrases.length ||
    excludes.length ||
    domains.length ||
    types.length ||
    pricing.length ||
    tags.length ||
    oss !== null,
  );

  return {
    raw: rawQuery,
    textQuery,
    terms,
    phrases,
    excludes,
    domains,
    types,
    pricing,
    tags,
    oss,
    hasConstraints,
  };
}

/**
 * Split text into plain and highlighted segments for safe DOM rendering without innerHTML.
 */
export function splitHighlightParts(
  text: string,
  terms: string[],
): Array<{ text: string; match: boolean }> {
  const cleanTerms = [...new Set(terms.map((t) => t.trim()).filter((t) => t.length >= 2))].sort(
    (a, b) => b.length - a.length,
  );
  if (!cleanTerms.length || !text) return [{ text, match: false }];

  const escaped = cleanTerms.map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
  const parts: Array<{ text: string; match: boolean }> = [];
  let lastIndex = 0;

  for (const match of text.matchAll(regex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push({ text: text.slice(lastIndex, idx), match: false });
    }
    parts.push({ text: match[0], match: true });
    lastIndex = idx + match[0].length;
  }
  if (lastIndex < text.length) {
    parts.push({ text: text.slice(lastIndex), match: false });
  }
  return parts.length ? parts : [{ text, match: false }];
}

/**
 * Explain concisely why a record matched an active query.
 */
export function explainMatch(doc: SearchDoc, parsed: ParsedSearchQuery): string {
  if (!parsed.hasConstraints) return '';
  const reasons: string[] = [];
  const normName = normalizeTerm(doc.name);
  const normText = normalizeTerm(doc.text);

  const nameHits = parsed.terms.filter((t) => normName.includes(t));
  if (nameHits.length > 0) {
    reasons.push('Matched name');
  }

  for (const phrase of parsed.phrases) {
    if (normText.includes(phrase)) {
      reasons.push(`Exact phrase “${phrase}”`);
    }
  }

  const descHits = parsed.terms.filter((t) => !normName.includes(t) && normText.includes(t));
  if (descHits.length > 0) {
    reasons.push(`Matched: ${descHits.slice(0, 3).join(', ')}`);
  }

  if (parsed.oss === 'true') reasons.push('Open source');
  if (parsed.domains.length) reasons.push(`Domain: ${parsed.domains.join(', ')}`);
  if (parsed.types.length) reasons.push(`Type: ${parsed.types.join(', ')}`);
  if (parsed.pricing.length) reasons.push(`Pricing: ${parsed.pricing.join(', ')}`);
  if (parsed.tags.length) reasons.push(`Tags: ${parsed.tags.join(', ')}`);

  return reasons.join(' · ') || (parsed.textQuery ? 'Fuzzy match' : '');
}

/** The slice of the Pagefind browser API this directory uses. */
export interface PagefindModule {
  search(term: string | null): Promise<{
    results: Array<{ data(): Promise<{ meta?: Record<string, string> }> }>;
  }>;
}

export interface DirectorySearchOptions {
  /** Resolves the Pagefind module, or null when no index is available (dev server, offline). */
  loadPagefind?: () => Promise<PagefindModule | null>;
  /** Called after an async Pagefind result lands, so the caller can re-render. */
  onUpdate?: () => void;
  /** Most results whose fragments are fetched per query. Pagefind ranks them best-first. */
  limit?: number;
  debounceMs?: number;
  /** Maps a normalised query to taxonomy term keys (aliases such as `llm`). No-op when omitted. */
  expandQuery?: (query: string) => string[];
}

const wordsOf = (value: string) =>
  normalizeTerm(value)
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);

/** Optimal-string-alignment distance, capped: only used to suggest names for a mistyped word. */
function editDistance(a: string, b: string, cap = 2): number {
  if (Math.abs(a.length - b.length) > cap) return cap + 1;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = row;
  }
  return prev[b.length];
}

/**
 * Directory search: Pagefind ranks the free-text part of a query, and the structured operators
 * (`domain:`, `type:`, `tag:`, `oss:`, `-exclude`, `"phrase"`) filter the result on the client.
 *
 * `search()` is synchronous so the directory can re-render on every filter change: it answers from
 * a per-query cache, kicks off the Pagefind lookup when the query is new, and calls `onUpdate`
 * when the ranked result arrives. Until then it returns the previous ranking, or — before any
 * Pagefind result exists, or when there is no index at all — a local prefix match over the page's
 * own records, so the list is never empty or stuck waiting on the network.
 */
export function createDirectorySearch(docs: SearchDoc[], options: DirectorySearchOptions = {}) {
  const { loadPagefind, onUpdate, limit = 100, debounceMs = 120, expandQuery } = options;

  const byId = new Map(docs.map((doc) => [doc.id, doc]));
  const names = new Map(docs.map((doc) => [doc.id, normalizeTerm(doc.name)]));
  const texts = new Map(docs.map((doc) => [doc.id, normalizeTerm(doc.text)]));
  const docWords = new Map(docs.map((doc) => [doc.id, wordsOf(doc.text)]));

  const cache = new Map<string, Map<string, number>>();
  const pending = new Set<string>();
  let lastRanked: Map<string, number> | null = null;
  let module: Promise<PagefindModule | null> | undefined;
  let unavailable = !loadPagefind;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let latestKey = '';

  const bonusFor = (id: string, query: string) => {
    const name = names.get(id) ?? '';
    return name === query ? 100 : name.startsWith(query) ? 25 : 0;
  };

  const localMatch = (query: string): Map<string, number> => {
    const terms = wordsOf(query);
    const scores = new Map<string, number>();
    if (!terms.length) return scores;
    for (const doc of docs) {
      const words = docWords.get(doc.id) ?? [];
      const nameWords = wordsOf(doc.name);
      let score = 0;
      let all = true;
      for (const term of terms) {
        if (nameWords.some((w) => w.startsWith(term))) score += 3;
        else if (words.some((w) => w.startsWith(term))) score += 1;
        else {
          all = false;
          break;
        }
      }
      if (all) scores.set(doc.id, score + bonusFor(doc.id, query));
    }
    return scores;
  };

  const getModule = () => {
    module ??= (loadPagefind?.() ?? Promise.resolve(null)).catch(() => null);
    return module;
  };

  const lookup = async (key: string) => {
    const pagefind = await getModule();
    if (!pagefind) {
      unavailable = true;
      pending.delete(key);
      onUpdate?.();
      return;
    }
    try {
      const response = await pagefind.search(key);
      const top = response.results.slice(0, limit);
      const fragments = await Promise.all(top.map((result) => result.data()));
      const scores = new Map<string, number>();
      fragments.forEach((fragment, rank) => {
        const id = fragment.meta?.toolId;
        if (id && byId.has(id)) {
          scores.set(id, 10 * (1 - rank / top.length) + 1 + bonusFor(id, key));
        }
      });
      cache.set(key, scores);
      lastRanked = scores;
    } catch {
      unavailable = true;
    }
    pending.delete(key);
    // A newer query superseded this one; its own lookup will trigger the re-render.
    if (key === latestKey || unavailable) onUpdate?.();
  };

  const schedule = (key: string) => {
    if (pending.has(key)) return;
    pending.add(key);
    clearTimeout(timer);
    timer = setTimeout(() => void lookup(key), debounceMs);
  };

  const textScores = (query: string): Map<string, number> => {
    if (unavailable) return localMatch(query);
    const cached = cache.get(query);
    if (cached) return cached;
    latestKey = query;
    schedule(query);
    return lastRanked ?? localMatch(query);
  };

  const searchFn = (rawQuery: string): Map<string, number> => {
    const parsed = parseSearchQuery(rawQuery);
    if (!parsed.hasConstraints) return new Map();

    let scores: Map<string, number>;
    if (parsed.textQuery) {
      const query = normalizeTerm(parsed.textQuery).replace(/\s+/g, ' ');
      scores = new Map(textScores(query));
      // Alias expansion: records carrying a term the query names (or an alias of) are matches
      // even when their text lacks the word. Recorded data only; never guessed from text.
      const keys = expandQuery?.(query) ?? [];
      if (keys.length) {
        for (const doc of docs) {
          if (!scores.has(doc.id) && doc.terms?.some((term) => keys.includes(term)))
            scores.set(doc.id, 2);
        }
      }
    } else {
      scores = new Map(docs.map((doc) => [doc.id, 1]));
    }

    for (const id of [...scores.keys()]) {
      const doc = byId.get(id);
      const text = texts.get(id) ?? '';
      if (!doc) {
        scores.delete(id);
        continue;
      }
      if (parsed.phrases.some((phrase) => !text.includes(phrase))) {
        scores.delete(id);
        continue;
      }
      if (parsed.excludes.some((ex) => text.includes(ex))) {
        scores.delete(id);
        continue;
      }
      if (
        parsed.domains.length > 0 &&
        !parsed.domains.some((d) => (doc.category ?? '').includes(d) || text.includes(d))
      ) {
        scores.delete(id);
        continue;
      }
      if (
        parsed.types.length > 0 &&
        !parsed.types.some((t) => (doc.subcategory ?? '').includes(t) || text.includes(t))
      ) {
        scores.delete(id);
        continue;
      }
      if (
        parsed.pricing.length > 0 &&
        !parsed.pricing.some((p) => normalizeTerm(doc.pricing ?? '') === p)
      ) {
        scores.delete(id);
        continue;
      }
      if (
        parsed.tags.length > 0 &&
        !parsed.tags.some(
          (tag) =>
            (doc.tags ?? []).some(
              (docTag) => docTag.includes(tag) || normalizeTerm(docTag).includes(tag),
            ) || text.includes(tag),
        )
      ) {
        scores.delete(id);
        continue;
      }
      if (parsed.oss !== null && doc.openSource !== undefined && doc.openSource !== parsed.oss) {
        scores.delete(id);
        continue;
      }
    }

    return scores;
  };

  /** True while a Pagefind lookup is in flight; callers should not show "no results" yet. */
  searchFn.pending = () => pending.size > 0;

  /** Start loading the index early (e.g. when the search box gains focus). */
  searchFn.warm = () => {
    if (!unavailable) void getModule();
  };

  /** Names close to a mistyped query, for the empty-results "Did you mean" row. */
  searchFn.suggest = (rawQuery: string, limit = 3): string[] => {
    const q = normalizeTerm(rawQuery);
    if (!q || q.length < 2) return [];
    const qWords = wordsOf(q);
    const found: Array<{ name: string; dist: number }> = [];
    for (const doc of docs) {
      const nameWords = wordsOf(doc.name);
      let dist = 0;
      for (const word of qWords) {
        const best = Math.min(
          ...nameWords.map((n) => (n.startsWith(word) ? 0 : editDistance(word, n, 2))),
        );
        dist += best;
        if (best > 2) {
          dist = Infinity;
          break;
        }
      }
      if (Number.isFinite(dist)) found.push({ name: doc.name, dist });
    }
    return found
      .sort((a, b) => a.dist - b.dist || a.name.length - b.name.length)
      .slice(0, limit)
      .map((f) => f.name);
  };

  searchFn.autocomplete = (rawQuery: string, limit = 6): string[] => {
    const trimmed = rawQuery.trim();
    if (!trimmed) return [];
    const lastToken = trimmed.split(/\s+/).at(-1)?.toLowerCase() ?? '';
    if (lastToken.startsWith('oss:')) {
      return ['oss:yes', 'oss:no'];
    }
    if (lastToken.startsWith('domain:')) {
      const prefix = lastToken.slice(7);
      const cats = [...new Set(docs.map((d) => d.category).filter(Boolean))] as string[];
      return cats
        .filter((c) => c.includes(prefix))
        .slice(0, limit)
        .map((c) => `domain:${c}`);
    }
    if (lastToken.startsWith('type:')) {
      const prefix = lastToken.slice(5);
      const subs = [...new Set(docs.map((d) => d.subcategory).filter(Boolean))] as string[];
      return subs
        .filter((s) => s.includes(prefix))
        .slice(0, limit)
        .map((s) => `type:${s}`);
    }
    if (lastToken.startsWith('tag:')) {
      const prefix = lastToken.slice(4);
      const allTags = [...new Set(docs.flatMap((d) => d.tags ?? []))];
      return allTags
        .filter((t) => t.includes(prefix))
        .slice(0, limit)
        .map((t) => `tag:${t}`);
    }

    const q = normalizeTerm(trimmed);
    const starts = docs.filter((d) => normalizeTerm(d.name).startsWith(q)).map((d) => d.name);
    const contains = docs
      .filter((d) => wordsOf(d.name).some((w) => w.startsWith(q)))
      .map((d) => d.name);
    return [...new Set([...starts, ...contains])].slice(0, limit);
  };

  return searchFn;
}
