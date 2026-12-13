import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import path from 'node:path';

export const DEFAULT_URL = 'https://docs.aliammari.dev/data/latest/catalog.json';
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 15_000;

export class CliError extends Error {}

/** Accepts the catalog.json envelope, the /api/tools.json payload, or a bare array of tools. */
export function normalizeCatalog(raw, origin) {
  const toolsRaw = Array.isArray(raw) ? raw : raw?.tools;
  if (!Array.isArray(toolsRaw)) throw new CliError(`Unrecognised catalog format (${origin}).`);
  const names = new Map((raw.categories ?? []).map((c) => [c.id, c.name]));
  const tools = toolsRaw.map((t) => ({
    // Keep every recorded field; the names below normalise the ones commands read.
    ...t,
    id: t.id,
    name: t.name,
    url: t.url,
    description: t.description,
    category: t.category,
    categoryName: t.categoryName ?? names.get(t.category) ?? t.category,
    subcategory: t.subcategory ?? null,
    pricing: t.pricing ?? null,
    openSource: t.openSource ?? null,
    tags: t.tags ?? [],
    lastChecked: t.lastChecked ?? null,
    metadataSourceUrl: t.metadataSourceUrl ?? null,
    status: t.status ?? 'listed',
    addedDate:
      t.addedDate ?? t.source?.addedAt ?? t.source?.migratedAt ?? t.provenance?.addedAt ?? null,
    // Schema v2 / v2.1 fields, copied as recorded. Missing stays null: unknown, never "no".
    entityType: t.entityType ?? null,
    providerId: t.providerId ?? null,
    openness: t.openness ?? null,
    lifecycle: t.lifecycle ?? null,
    verification: t.verification ?? null,
    awesomePick: t.awesomePick ?? null,
    provenance: t.provenance ?? null,
    capabilities: t.capabilities ?? null,
    relationships: t.relationships ?? null,
    protocols: t.protocols ?? null,
    // Bulk README import: the added date is the import day, not a real addition date.
    legacyImport:
      t.provenance?.origin === 'legacy-readme-import' ||
      (!t.provenance && t.source?.kind === 'readme-migration'),
  }));
  const catMap = new Map();
  for (const t of tools) {
    const c = catMap.get(t.category) ?? { id: t.category, name: t.categoryName, count: 0 };
    c.count++;
    catMap.set(t.category, c);
  }
  const categories = (raw.categories ?? [])
    .map((c) => ({ id: c.id, name: c.name, description: c.description ?? null, count: 0 }))
    .map((c) => ({ ...c, count: catMap.get(c.id)?.count ?? 0 }));
  for (const c of catMap.values())
    if (!categories.some((x) => x.id === c.id)) categories.push({ ...c, description: null });
  return {
    tools,
    categories,
    meta: { dataVersion: raw.dataVersion ?? raw.updatedAt ?? null, origin },
  };
}

function cachePath(env, url) {
  const base = env.XDG_CACHE_HOME || path.join(homedir(), '.cache');
  const key = createHash('sha256').update(url).digest('hex').slice(0, 16);
  return path.join(
    env.AITOOLS_CACHE_DIR || path.join(base, 'awesome-ai-tools-cli'),
    `catalog-${key}.json`,
  );
}

/**
 * Load the catalog. Order: --file, fresh cache, network (writes cache), stale cache.
 * `offline` never touches the network; `refresh` skips the fresh-cache shortcut.
 */
export async function loadCatalog(opts = {}, env = process.env, fetchImpl = globalThis.fetch) {
  if (opts.file) {
    let text;
    try {
      text = await readFile(opts.file, 'utf8');
    } catch (e) {
      throw new CliError(`Cannot read --file ${opts.file}: ${e.message}`);
    }
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw new CliError(`Invalid JSON in --file ${opts.file}: ${e.message}`);
    }
    return normalizeCatalog(parsed, `file ${opts.file}`);
  }
  const url = opts.url || env.AITOOLS_CATALOG_URL || DEFAULT_URL;
  const file = cachePath(env, url);
  let cached = null;
  let age;
  try {
    const raw = await readFile(file, 'utf8');
    cached = JSON.parse(raw);
    normalizeCatalog(cached, `cache ${file}`); // a cache in the wrong shape is no cache
    age = Date.now() - (await stat(file)).mtimeMs;
  } catch {
    /* no usable cache yet (missing or corrupt) */
    cached = null;
    age = Infinity;
  }
  const fromCache = (note) => normalizeCatalog(cached, `cache ${file}${note}`);
  if (cached && !opts.refresh && (opts.offline || age < CACHE_TTL_MS)) return fromCache('');
  if (opts.offline)
    throw new CliError('No cached catalog and --offline was given. Run once online or use --file.');
  try {
    const res = await fetchImpl(url, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const text = await res.text();
    let parsed;
    try {
      parsed = JSON.parse(text);
    } catch (e) {
      throw new Error(`Invalid JSON: ${e.message}`, { cause: e });
    }
    const catalog = normalizeCatalog(parsed, url);
    try {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, text);
    } catch {
      /* caching is best-effort; a read-only home still gets fresh results */
    }
    return catalog;
  } catch (e) {
    if (cached) return fromCache(' (stale, network failed)');
    throw new CliError(
      `Could not fetch ${url}: ${e.message}. Use --file <catalog.json> for offline use.`,
    );
  }
}
