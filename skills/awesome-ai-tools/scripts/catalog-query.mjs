#!/usr/bin/env node
// catalog-query.mjs - query the Awesome AI Tools catalog without any dependency (Node 18+).
//
// Reads recorded facts only. Never sorts by a quality signal: results are ordered by relevance to the
// query text when --q is given, otherwise alphabetically by name. A record whose field is null does not
// pass a filter on that field; the script counts those records and reports them so "unknown" is never
// silently turned into "no".
//
// Usage: node catalog-query.mjs [options]   (see --help)

import { createHash } from 'node:crypto';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

export const DEFAULT_URL = 'https://docs.aliammari.dev/data/latest/catalog.json';
// Used only when the default URL fails: same v1 fields, published since the first site release.
export const FALLBACK_URL = 'https://docs.aliammari.dev/api/tools.json';
export const FETCH_TIMEOUT_MS = 15_000;
export const NOTE = 'Catalog records, not endorsements; results are unranked.';
export const NR = 'not recorded';

const HELP = `catalog-query.mjs - search the Awesome AI Tools catalog (recorded facts only)

Source (first match wins):
  --file <path>        local catalog.json (envelope, /api/tools.json payload, or an array)
  --url <url>          alternate URL (default ${DEFAULT_URL}, falling back to ${FALLBACK_URL})
  --offline            use the cache only          --refresh   ignore cache age
  --cache-dir <dir>    default $XDG_CACHE_HOME/awesome-ai-tools-skills (or ~/.cache/...)

Select:
  --id <id>                       one record by id or exact name
  --same-subcategory-as <id>      other records in that record's subcategory (a grouping, not similarity)
  --q <text>                      words; all must match name/description/category/subcategory (--any: one is enough)
  --category <id>   --subcategory <id>
  --open-source <true|false|unknown>
  --pricing <free|freemium|paid|contact-sales|unknown>
  --tag <slug>      --capability <slug>   --entity-type <type>   --status <listed|deprecated|discontinued>
  --list-categories               categories and subcategories with counts

Output:
  --format <table|json|ids>       default table
  --limit <n>                     default 25 (use --limit 0 for all)

Order: relevance to --q when given, else alphabetical by name. Never by any quality signal.
Null fields print as "${NR}". A null never passes a filter on that field; the count dropped is reported.
${NOTE}`;

// ---------- loading ----------

export function toTools(payload) {
  if (Array.isArray(payload)) return payload;
  if (payload && Array.isArray(payload.tools)) return payload.tools;
  throw new Error(
    'Unrecognised catalog shape: expected an array or an object with a "tools" array.',
  );
}

function cacheDir(opts) {
  return (
    opts['cache-dir'] ||
    join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'awesome-ai-tools-skills')
  );
}

export function cacheFileFor(dir, url) {
  const key = createHash('sha256').update(url).digest('hex').slice(0, 16);
  return join(dir, `catalog-${key}.json`);
}

/** Returns { payload, tools, source, warnings }. */
export async function loadCatalog(opts = {}, fetchImpl = globalThis.fetch) {
  const warnings = [];
  if (opts.file) {
    const payload = JSON.parse(await readFile(opts.file, 'utf8'));
    return { payload, tools: toTools(payload), source: `file:${opts.file}`, warnings };
  }
  const url = opts.url || process.env.AITOOLS_CATALOG_URL || DEFAULT_URL;
  const dir = cacheDir(opts);
  const cachePath = cacheFileFor(dir, url);
  let cached = null;
  let ageH = Infinity;
  try {
    const st = await stat(cachePath);
    cached = JSON.parse(await readFile(cachePath, 'utf8'));
    ageH = (Date.now() - st.mtimeMs) / 3600000;
  } catch {
    /* no usable cache */
  }
  const fresh = cached && ageH < 24 && !opts.refresh;
  if (fresh || (opts.offline && cached)) {
    return {
      payload: cached,
      tools: toTools(cached),
      source: `cache:${cachePath} (${ageH.toFixed(1)}h old)`,
      warnings,
    };
  }
  if (opts.offline)
    throw new Error(
      '--offline was given but no cached catalog exists. Run once online or pass --file.',
    );
  try {
    const candidates = opts.url || process.env.AITOOLS_CATALOG_URL ? [url] : [url, FALLBACK_URL];
    let payload;
    let used = url;
    let lastErr;
    for (const u of candidates) {
      try {
        const res = await fetchImpl(u, {
          headers: { accept: 'application/json' },
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
        });
        if (!res.ok) throw new Error(`HTTP ${res.status} from ${u}`);
        payload = await res.json();
        used = u;
        break;
      } catch (e) {
        lastErr = e;
      }
    }
    if (!payload) throw lastErr;
    if (used !== url) warnings.push(`${url} unavailable; used ${used} (no v2 fields in this file)`);
    const tools = toTools(payload);
    try {
      await mkdir(dir, { recursive: true });
      await writeFile(cachePath, JSON.stringify(payload));
    } catch {
      warnings.push('could not write cache');
    }
    return { payload, tools, source: used, warnings };
  } catch (err) {
    if (cached) {
      warnings.push(`fetch failed (${err.message}); using stale cache ${ageH.toFixed(0)}h old`);
      return {
        payload: cached,
        tools: toTools(cached),
        source: `stale-cache:${cachePath}`,
        warnings,
      };
    }
    throw new Error(
      `Could not fetch ${url} (${err.message}) and no cache exists. Pass --file <catalog.json>.`,
      { cause: err },
    );
  }
}

// ---------- reading records ----------

const STOP = new Set([
  'a',
  'an',
  'and',
  'the',
  'to',
  'for',
  'of',
  'in',
  'on',
  'with',
  'or',
  'i',
  'my',
  'that',
  'me',
  'ai',
]);

export function tokens(text) {
  return String(text || '')
    .toLowerCase()
    .split(/[^a-z0-9+#.]+/)
    .map((w) => w.replace(/^\.+|\.+$/g, ''))
    .filter((w) => w && !STOP.has(w))
    .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w));
}

export const subId = (t) =>
  (t.subcategory && typeof t.subcategory === 'object' ? t.subcategory.id : t.subcategory) ?? null;
export const subName = (t) =>
  (t.subcategory && typeof t.subcategory === 'object' ? t.subcategory.name : t.subcategory) ?? null;
const catName = (t) => t.categoryName || t.category;

/** Value or "not recorded" for display. */
export function show(v) {
  if (v === null || v === undefined) return NR;
  if (typeof v === 'boolean') return v ? 'yes' : 'no';
  if (Array.isArray(v)) return v.length ? v.join(', ') : NR;
  return String(v);
}

function haystack(t) {
  return tokens(
    [t.name, t.description, catName(t), subName(t), t.category, subId(t)].join(' '),
  ).join(' ');
}

/** Relevance = how many query terms hit, name hits count extra. Not a quality signal. */
function relevance(t, qTokens) {
  const name = tokens(t.name).join(' ');
  const hay = haystack(t);
  let score = 0;
  let hits = 0;
  for (const q of qTokens) {
    const inHay = hay.includes(q);
    if (inHay) hits += 1;
    if (name.includes(q)) score += 3;
    else if (inHay) score += 1;
  }
  return { score, hits };
}

// ---------- filtering ----------

export function select(tools, o) {
  const dropped = {};
  const drop = (k) => (dropped[k] = (dropped[k] || 0) + 1);
  let rows = tools;
  const info = {};

  if (o['same-subcategory-as']) {
    const base = findOne(tools, o['same-subcategory-as']);
    if (!base) throw new Error(`No catalog record for "${o['same-subcategory-as']}".`);
    info.base = { id: base.id, name: base.name, subcategory: subId(base) };
    if (!subId(base)) {
      info.baseSubcategoryNotRecorded = true;
      rows = [];
    } else rows = rows.filter((t) => subId(t) === subId(base) && t.id !== base.id);
  }
  if (o.id) {
    const one = findOne(tools, o.id);
    rows = one ? rows.filter((t) => t === one) : [];
  }
  if (o.category) rows = rows.filter((t) => t.category === o.category);
  if (o.subcategory) rows = rows.filter((t) => subId(t) === o.subcategory);
  if (o.status) rows = rows.filter((t) => t.status === o.status);

  const nullable = (key, want, get, eq) => {
    if (want === undefined) return;
    rows = rows.filter((t) => {
      const v = get(t);
      if (want === 'unknown')
        return v === null || v === undefined || (Array.isArray(v) && v.length === 0);
      if (v === null || v === undefined || (Array.isArray(v) && v.length === 0)) {
        drop(key);
        return false;
      }
      return eq(v, want);
    });
  };
  nullable(
    'openSource',
    o['open-source'],
    (t) => t.openSource,
    (v, w) => String(v) === w,
  );
  nullable(
    'pricing',
    o.pricing,
    (t) => t.pricing,
    (v, w) => v === w,
  );
  nullable(
    'tag',
    o.tag,
    (t) => t.tags,
    (v, w) => v.includes(w),
  );
  nullable(
    'capability',
    o.capability,
    (t) => t.capabilities,
    (v, w) => v.includes(w),
  );
  nullable(
    'entityType',
    o['entity-type'],
    (t) => t.entityType,
    (v, w) => v === w,
  );

  const qTokens = tokens(o.q);
  const scored = rows.map((t) => ({
    t,
    ...(qTokens.length ? relevance(t, qTokens) : { score: 0, hits: 0 }),
  }));
  let kept = scored;
  if (qTokens.length)
    kept = scored.filter((r) => (o.any ? r.hits >= 1 : r.hits === qTokens.length));
  kept.sort(
    (a, b) =>
      b.score - a.score ||
      a.t.name.localeCompare(b.t.name, 'en', { sensitivity: 'base' }) ||
      a.t.id.localeCompare(b.t.id),
  );
  return {
    rows: kept.map((r) => r.t),
    dropped,
    qTokens,
    order: qTokens.length ? 'relevance-to-query, then alphabetical' : 'alphabetical by name',
    info,
  };
}

export function findOne(tools, key) {
  const k = String(key).trim().toLowerCase();
  return tools.find((t) => t.id === k) || tools.find((t) => t.name.toLowerCase() === k) || null;
}

// ---------- output ----------

const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');

/** Where a record came from. Older records carry `source` instead of v2 `provenance`. */
export function originOf(t) {
  if (t.provenance?.origin) return t.provenance.origin;
  const kind = t.source?.kind;
  if (kind === 'readme-migration') return 'legacy-readme-import';
  if (kind === 'community') return 'community-submission';
  return kind ?? null;
}

/** The day a record was added (or, for README imports, migrated). */
export const addedOf = (t) =>
  t.provenance?.addedAt ?? t.source?.addedAt ?? t.source?.migratedAt ?? null;

export function toRecord(t) {
  return {
    id: t.id,
    name: t.name,
    url: t.url,
    description: t.description ?? null,
    category: t.category,
    subcategory: subId(t),
    pricing: t.pricing ?? null,
    openSource: t.openSource ?? null,
    tags: t.tags ?? [],
    status: t.status ?? null,
    lastChecked: t.lastChecked ?? null,
    metadataSourceUrl: t.metadataSourceUrl ?? null,
    entityType: t.entityType ?? null,
    capabilities: t.capabilities ?? [],
    provenanceOrigin: originOf(t),
  };
}

export function toTable(rows) {
  const head =
    '| Name | Subcategory | Pricing | Open source | Tags | Last checked | Status |\n| --- | --- | --- | --- | --- | --- | --- |';
  const lines = rows.map(
    (t) =>
      `| [${esc(t.name)}](${t.url}) | ${esc(show(subName(t)))} | ${esc(show(t.pricing))} | ${show(t.openSource)} | ${esc(show(t.tags))} | ${show(t.lastChecked)} | ${show(t.status)} |`,
  );
  return [head, ...lines].join('\n');
}

export function parseArgs(argv) {
  const o = {};
  const flags = new Set(['offline', 'refresh', 'any', 'help', 'list-categories']);
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith('--')) throw new Error(`Unexpected argument "${a}". See --help.`);
    const k = a.slice(2);
    if (flags.has(k)) o[k] = true;
    else {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new Error(`--${k} needs a value.`);
      o[k] = v;
    }
  }
  return o;
}

const OPTION_VALUES = {
  'open-source': ['true', 'false', 'unknown'],
  pricing: ['free', 'freemium', 'paid', 'contact-sales', 'unknown'],
  status: ['listed', 'deprecated', 'discontinued'],
  format: ['table', 'json', 'ids'],
};
const OPTIONS = new Set([
  ...Object.keys(OPTION_VALUES),
  'file',
  'url',
  'offline',
  'refresh',
  'cache-dir',
  'id',
  'same-subcategory-as',
  'q',
  'any',
  'category',
  'subcategory',
  'tag',
  'capability',
  'entity-type',
  'list-categories',
  'limit',
  'help',
]);

/** Rejects options this script does not know and values outside an option's fixed set. */
/**
 * Rejects options a script does not support and invalid enum values. `only` narrows the accepted
 * names, and `values` overrides allowed values, for scripts that support a subset.
 */
export function checkOptions(o, { only, values = {} } = {}) {
  for (const k of Object.keys(o)) {
    if (!OPTIONS.has(k) || (only && !only.includes(k)))
      throw new Error(`Unknown option --${k}. See --help.`);
    const allowed = values[k] ?? OPTION_VALUES[k];
    if (allowed && !allowed.includes(o[k]))
      throw new Error(`Invalid --${k} "${o[k]}". Expected one of: ${allowed.join(', ')}.`);
  }
  return o;
}

export function parseLimit(raw, defaultValue = 25) {
  if (raw === undefined) return defaultValue;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n < 0) {
    throw new Error(`Invalid --limit "${raw}". Expected a non-negative integer (0 for all).`);
  }
  return n;
}

async function main() {
  const o = checkOptions(parseArgs(process.argv.slice(2)));
  if (o.help) return console.log(HELP);
  const limit = parseLimit(o.limit, 25);
  const { payload, tools, source, warnings } = await loadCatalog(o);
  for (const w of warnings) console.error(`warning: ${w}`);
  const meta = {
    source,
    dataVersion: payload.dataVersion ?? payload.updatedAt ?? null,
    totalRecords: tools.length,
  };

  if (o['list-categories']) {
    const cats = {};
    for (const t of tools) {
      const c = (cats[t.category] ||= {
        id: t.category,
        name: catName(t),
        count: 0,
        subcategories: {},
      });
      c.count++;
      const s = subId(t);
      if (s) c.subcategories[s] = (c.subcategories[s] || 0) + 1;
      else c.subcategories['(not recorded)'] = (c.subcategories['(not recorded)'] || 0) + 1;
    }
    const list = Object.values(cats).sort((a, b) => a.id.localeCompare(b.id));
    if (o.format === 'json')
      console.log(JSON.stringify({ note: NOTE, ...meta, categories: list }, null, 2));
    else {
      for (const c of list) {
        console.log(
          `${c.id} (${c.count}): ${Object.entries(c.subcategories)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => `${k}=${v}`)
            .join(', ')}`,
        );
      }
      console.log(`\n${NOTE}`);
    }
    return;
  }

  const sel = select(tools, o);
  const shown = limit > 0 ? sel.rows.slice(0, limit) : sel.rows;
  const truncated = shown.length < sel.rows.length;
  const notes = [];
  if (truncated)
    notes.push(
      `Showing ${shown.length} of ${sel.rows.length} matches (order: ${sel.order}). Order is not a quality signal and the rest are omitted; rerun with --limit 0 to see all.`,
    );
  for (const [k, n] of Object.entries(sel.dropped))
    notes.push(
      `${n} record(s) have ${k} not recorded and were left out of the --${{ openSource: 'open-source', entityType: 'entity-type' }[k] || k} filter; that is "unknown", not "no". Use --${{ openSource: 'open-source', entityType: 'entity-type' }[k] || k} unknown to list them.`,
    );
  if (sel.info.baseSubcategoryNotRecorded)
    notes.push(`${sel.info.base.name} has no subcategory recorded, so there is no group to list.`);
  if (!sel.rows.length)
    notes.push(
      'No catalog record matches. That means the catalog has none, not that none exists. Try --any, fewer words, or --list-categories.',
    );

  if (o.format === 'json') {
    console.log(
      JSON.stringify(
        {
          note: NOTE,
          ...meta,
          order: sel.order,
          matched: sel.rows.length,
          shown: shown.length,
          notes,
          results: shown.map(toRecord),
        },
        null,
        2,
      ),
    );
  } else if (o.format === 'ids') {
    console.log(shown.map((t) => t.id).join('\n'));
  } else {
    console.log(
      `Source: ${source}${meta.dataVersion ? ` (dataVersion ${meta.dataVersion})` : ''}. Order: ${sel.order}.`,
    );
    console.log(`${sel.rows.length} match(es).\n`);
    if (shown.length) console.log(toTable(shown) + '\n');
    for (const n of notes) console.log(`- ${n}`);
    console.log(`\n${NOTE}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(`error: ${err.message}`);
    process.exit(1);
  });
}
