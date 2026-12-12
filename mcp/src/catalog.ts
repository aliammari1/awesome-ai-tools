import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- raw JSON records
export type Raw = Record<string, any>;

export const DEFAULT_REMOTE = 'https://docs.aliammari.dev';
export const FETCH_TIMEOUT_MS = 15_000;
export const CACHE_TTL_MS = 24 * 60 * 60 * 1000;

export interface ToolRecord {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  categoryName: string;
  subcategory: { id: string; name: string } | null;
  pricing: string | null;
  openSource: boolean | null;
  tags: string[];
  lastChecked: string | null;
  metadataSourceUrl: string | null;
  status: string;
  sourceKind: string;
  addedDate: string | null;
  order: number;
  /** Schema v2 / v2.1 fields. Absent in the data means null here: unknown, never "no". */
  entityType: string | null;
  providerId: string | null;
  openness: Raw | null;
  lifecycle: Raw | null;
  verification: Raw | null;
  awesomePick: Raw | null;
  provenance: Raw | null;
  capabilities: string[] | null;
  relationships: Raw[] | null;
  protocols: Raw[] | null;
  deployment: Raw | null;
  /** True for records bulk-imported from the old README (their added date is not a real one). */
  legacyImport: boolean;
}

export interface CategoryRecord {
  id: string;
  name: string;
  description: string;
  order: number;
}

export interface Catalog {
  tools: ToolRecord[];
  categories: CategoryRecord[];
  origin: string;
}

function addedDate(source: Raw | undefined): string | null {
  if (!source) return null;
  return source.addedAt ?? source.migratedAt ?? null;
}

/** Schema v2 fields, copied as recorded. Missing stays null. */
function v2Fields(
  t: Raw,
): Pick<
  ToolRecord,
  | 'entityType'
  | 'providerId'
  | 'openness'
  | 'lifecycle'
  | 'verification'
  | 'awesomePick'
  | 'provenance'
  | 'capabilities'
  | 'relationships'
  | 'protocols'
  | 'deployment'
  | 'legacyImport'
> {
  return {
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
    deployment: t.deployment ?? null,
    legacyImport:
      t.provenance?.origin === 'legacy-readme-import' ||
      (!t.provenance && t.source?.kind === 'readme-migration'),
  };
}

function addedDateOf(t: Raw): string | null {
  return addedDate(t.source) ?? t.provenance?.addedAt ?? null;
}

/** Read canonical catalog/*.json files from a repository checkout. */
export function loadLocalCatalog(root: string): Catalog {
  const readDir = (dir: string) =>
    readdirSync(join(root, dir))
      .filter((f) => f.endsWith('.json'))
      .sort()
      .map(
        (f) =>
          [f.slice(0, -5), JSON.parse(readFileSync(join(root, dir, f), 'utf8')) as Raw] as const,
      );
  const categories: CategoryRecord[] = readDir('catalog/categories')
    .map(([id, c]) => ({ id, name: c.name, description: c.description, order: c.order ?? 0 }))
    .sort((a, b) => a.order - b.order);
  const names = new Map(categories.map((c) => [c.id, c.name]));
  const tools: ToolRecord[] = readDir('catalog/tools').map(([id, t]) => ({
    id,
    name: t.name,
    url: t.url,
    description: t.description,
    category: t.category,
    categoryName: names.get(t.category) ?? t.category,
    subcategory: t.subcategory ?? null,
    pricing: t.pricing ?? null,
    openSource: t.openSource ?? null,
    tags: t.tags ?? [],
    lastChecked: t.lastChecked ?? null,
    metadataSourceUrl: t.metadataSourceUrl ?? null,
    status: t.status ?? 'listed',
    sourceKind: t.source?.kind ?? 'unknown',
    addedDate: addedDateOf(t),
    order: t.order ?? 9999,
    ...v2Fields(t),
  }));
  return { tools, categories, origin: 'local checkout' };
}

function cacheFilePath(origin: string, env: NodeJS.ProcessEnv): string {
  const base = env.AAT_CACHE_DIR || join(env.XDG_CACHE_HOME || tmpdir(), 'awesome-ai-tools-mcp');
  const key = createHash('sha256').update(origin).digest('hex').slice(0, 16);
  return join(base, `catalog-${key}.json`);
}

function readDiskCache(
  file: string,
): { catalog: { tools: ToolRecord[]; categories: CategoryRecord[] }; ageMs: number } | null {
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8')) as Raw;
    if (!Array.isArray(raw?.tools) || !Array.isArray(raw?.categories)) return null;
    const ageMs = Date.now() - statSync(file).mtimeMs;
    return {
      catalog: { tools: raw.tools as ToolRecord[], categories: raw.categories as CategoryRecord[] },
      ageMs,
    };
  } catch {
    return null;
  }
}

/** Read the published static JSON (same data, generated from the canonical records). */
export async function loadRemoteCatalog(
  base: string = DEFAULT_REMOTE,
  fetchImpl: typeof fetch = fetch,
  env: NodeJS.ProcessEnv = process.env,
): Promise<Catalog> {
  const origin = base.replace(/\/$/, '');
  const cacheFile = cacheFilePath(origin, env);
  const cached = readDiskCache(cacheFile);
  if (cached && cached.ageMs < CACHE_TTL_MS && env.AAT_REFRESH !== '1') {
    return { ...cached.catalog, origin: `cache:${cacheFile}` };
  }

  const get = async (path: string) => {
    const res = await fetchImpl(`${origin}${path}`, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`GET ${origin}${path} failed with ${res.status}`);
    return (await res.json()) as Raw;
  };
  try {
    // Prefer the versioned dataset (carries schema v2 fields); fall back to the flat API files.
    let toolsJson: Raw;
    let catsJson: Raw;
    try {
      toolsJson = await get('/data/latest/catalog.json');
      if (!Array.isArray(toolsJson.tools)) throw new Error('not a catalog envelope');
      catsJson = toolsJson;
    } catch {
      [toolsJson, catsJson] = await Promise.all([
        get('/api/tools.json'),
        get('/api/categories.json'),
      ]);
    }
    const rawCats: Raw[] = Array.isArray(catsJson) ? catsJson : (catsJson.categories ?? []);
    const categories: CategoryRecord[] = rawCats.map((c, i) => ({
      id: c.id,
      name: c.name,
      description: c.description ?? '',
      order: c.order ?? i,
    }));
    const tools: ToolRecord[] = (toolsJson.tools as Raw[]).map((t, i) => ({
      id: t.id,
      name: t.name,
      url: t.url,
      description: t.description,
      category: t.category,
      categoryName: t.categoryName ?? t.category,
      subcategory: t.subcategory ?? null,
      pricing: t.pricing ?? null,
      openSource: t.openSource ?? null,
      tags: t.tags ?? [],
      lastChecked: t.lastChecked ?? null,
      metadataSourceUrl: t.metadataSourceUrl ?? null,
      status: t.status ?? 'listed',
      sourceKind: t.source?.kind ?? 'unknown',
      addedDate: t.addedDate ?? addedDateOf(t),
      order: i,
      ...v2Fields(t),
    }));
    try {
      mkdirSync(dirname(cacheFile), { recursive: true });
      writeFileSync(cacheFile, JSON.stringify({ tools, categories }));
    } catch {
      /* cache write is best-effort */
    }
    return { tools, categories, origin };
  } catch (err) {
    if (cached) {
      return { ...cached.catalog, origin: `${origin} (stale cache)` };
    }
    throw err;
  }
}

function findRepoRoot(): string | null {
  let dir = dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 5; i++) {
    if (existsSync(join(dir, 'catalog', 'tools'))) return dir;
    dir = resolve(dir, '..');
  }
  return null;
}

/**
 * Source selection: AAT_CATALOG_DIR (repo checkout) > AAT_CATALOG_URL (static site base)
 * > enclosing repo checkout > published site.
 */
export async function loadCatalog(env: NodeJS.ProcessEnv = process.env): Promise<Catalog> {
  if (env.AAT_CATALOG_DIR) return loadLocalCatalog(resolve(env.AAT_CATALOG_DIR));
  if (env.AAT_CATALOG_URL) return loadRemoteCatalog(env.AAT_CATALOG_URL, fetch, env);
  const root = findRepoRoot();
  if (root) return loadLocalCatalog(root);
  return loadRemoteCatalog(DEFAULT_REMOTE, fetch, env);
}
