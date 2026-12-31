/**
 * Shareable list links.
 *
 * A share link carries a versioned, compact list of catalog tool IDs and an
 * optional title in the URL fragment (`#v=1&t=<title>&i=id1,id2`). Fragments are
 * never sent to a server. The payload is untrusted input: every ID is checked
 * against the built catalog, unknown IDs are dropped, and lengths are capped.
 * Nothing here touches the DOM; callers must render titles with textContent.
 */

export const SHARE_VERSION = '1';
export const MAX_SHARE_IDS = 100;
export const MAX_SHARE_TITLE = 60;
export const MAX_SHARE_FRAGMENT = 8000;
const MAX_ID_LENGTH = 80;
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export type ShareParseError = 'empty' | 'too-long' | 'unsupported-version' | 'malformed';

export interface ParsedShare {
  ok: true;
  version: string;
  title: string;
  /** Known, de-duplicated catalog IDs in the order they were shared. */
  ids: string[];
  /** Entries that were not in the catalog, malformed, or over the cap. */
  ignored: number;
}

export interface ShareFailure {
  ok: false;
  error: ShareParseError;
}

// Control characters, zero-width and bidi-override/isolate characters, BOM.
const UNSAFE_TEXT = new RegExp(
  // eslint-disable-next-line no-control-regex -- removing control characters is the purpose
  '[\\u0000-\\u001f\\u007f-\\u009f\\u200b-\\u200f\\u202a-\\u202e\\u2066-\\u2069\\ufeff]',
  'g',
);

/** Strip control and bidi-override characters, collapse whitespace, cap length. */
export function sanitizeTitle(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(UNSAFE_TEXT, ' ').replace(/\s+/g, ' ').trim().slice(0, MAX_SHARE_TITLE);
}

export function buildShareFragment(title: string, ids: readonly string[]): string {
  const unique = [...new Set(ids)].filter(
    (id) => ID_PATTERN.test(id) && id.length <= MAX_ID_LENGTH,
  );
  const params = new URLSearchParams();
  params.set('v', SHARE_VERSION);
  const cleanTitle = sanitizeTitle(title);
  if (cleanTitle) params.set('t', cleanTitle);
  // Commas are safe inside a fragment and keep the link readable.
  return `#${params.toString()}&i=${unique.slice(0, MAX_SHARE_IDS).join(',')}`;
}

/** True when a fragment looks like a share payload (so other fragments are ignored). */
export function looksLikeShare(hash: string): boolean {
  return /^#?v=/.test(hash);
}

export function parseShareFragment(
  hash: string,
  knownIds: ReadonlySet<string>,
): ParsedShare | ShareFailure {
  const raw = hash.startsWith('#') ? hash.slice(1) : hash;
  if (!raw) return { ok: false, error: 'empty' };
  if (raw.length > MAX_SHARE_FRAGMENT) return { ok: false, error: 'too-long' };
  let params: URLSearchParams;
  try {
    params = new URLSearchParams(raw);
  } catch {
    return { ok: false, error: 'malformed' };
  }
  const version = params.get('v');
  if (version !== SHARE_VERSION) {
    return { ok: false, error: version ? 'unsupported-version' : 'malformed' };
  }
  const entries = (params.get('i') ?? '').split(',').filter(Boolean);
  if (entries.length === 0) return { ok: false, error: 'malformed' };
  const ids: string[] = [];
  const seen = new Set<string>();
  let ignored = 0;
  for (const entry of entries.slice(0, MAX_SHARE_IDS)) {
    if (entry.length > MAX_ID_LENGTH || !ID_PATTERN.test(entry) || !knownIds.has(entry)) {
      ignored += 1;
      continue;
    }
    if (!seen.has(entry)) {
      seen.add(entry);
      ids.push(entry);
    }
  }
  ignored += Math.max(0, entries.length - MAX_SHARE_IDS);
  return { ok: true, version, title: sanitizeTitle(params.get('t')), ids, ignored };
}
