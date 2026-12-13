import type { Catalog, CategoryRecord, Raw, ToolRecord } from './catalog.ts';
import { findTools as find } from '../../src/lib/find-tools.ts';
import { buildInstallActions, type InstallProtocol } from '../../src/lib/install.ts';

export const NOT_RECORDED = 'not recorded';
export const NOTICE =
  'Results are catalog records, not endorsements. They are not ranked and carry no "best" judgement. Fields marked "not recorded" are unknown, not negative.';

const MAX_LIMIT = 50;
const DEFAULT_LIMIT = 20;

export interface ToolView {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  categoryName: string;
  subcategory: string;
  pricing: string;
  openSource: string;
  tags: string[];
  status: string;
  evidence: {
    lastChecked: string;
    metadataSourceUrl: string;
    recordSource: string;
    addedDate: string;
  };
  pageUrl: string;
  /** Schema v2 fields, as recorded. "not recorded" means nobody has recorded it yet. */
  entityType: string;
  openness: Raw | string;
  lifecycle: Raw | string;
  verification: { verified: boolean } & Raw;
  awesomePick: Raw | string;
  capabilities: string[] | string;
  relationships: Raw[] | string;
  protocols: Raw[] | string;
  deployment: Raw | string;
  provenance: { origin: string; legacyImport: boolean } & Raw;
}

const show = (v: string | null | undefined) => v ?? NOT_RECORDED;

/** What a result list needs. get_tool returns the full ToolView. */
export interface ToolSummary {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  subcategory: string;
  pricing: string;
  openSource: string;
  pageUrl: string;
}

export function toSummary(t: ToolRecord): ToolSummary {
  return {
    id: t.id,
    name: t.name,
    url: t.url,
    description: t.description,
    category: t.categoryName,
    subcategory: t.subcategory ? t.subcategory.name : NOT_RECORDED,
    pricing: show(t.pricing),
    openSource: t.openSource === null ? NOT_RECORDED : t.openSource ? 'yes' : 'no',
    pageUrl: `https://docs.aliammari.dev/en/tools/${t.id}/`,
  };
}

export function toView(t: ToolRecord): ToolView {
  return {
    id: t.id,
    name: t.name,
    url: t.url,
    description: t.description,
    category: t.category,
    categoryName: t.categoryName,
    subcategory: t.subcategory ? t.subcategory.name : NOT_RECORDED,
    pricing: show(t.pricing),
    openSource: t.openSource === null ? NOT_RECORDED : t.openSource ? 'yes' : 'no',
    tags: t.tags,
    status: t.status,
    evidence: {
      lastChecked: show(t.lastChecked),
      metadataSourceUrl: show(t.metadataSourceUrl),
      recordSource: t.sourceKind,
      addedDate: show(t.addedDate),
    },
    pageUrl: `https://docs.aliammari.dev/en/tools/${t.id}/`,
    entityType: show(t.entityType),
    openness: t.openness ?? NOT_RECORDED,
    lifecycle: t.lifecycle ?? NOT_RECORDED,
    // Verified means a verification record is present; its absence is "not verified", not a defect.
    verification: t.verification ? { verified: true, ...t.verification } : { verified: false },
    awesomePick: t.awesomePick ?? NOT_RECORDED,
    capabilities: t.capabilities ?? NOT_RECORDED,
    relationships: t.relationships ?? NOT_RECORDED,
    protocols: t.protocols ?? NOT_RECORDED,
    deployment: t.deployment ?? NOT_RECORDED,
    provenance: {
      origin: t.provenance?.origin ?? (t.legacyImport ? 'legacy-readme-import' : NOT_RECORDED),
      legacyImport: t.legacyImport,
      ...(t.provenance ?? {}),
    },
  };
}

/** Recorded run / install / connect actions for one tool. Empty when nothing is recorded. */
export function installActionsFor(t: ToolRecord) {
  return buildInstallActions({
    id: t.id,
    name: t.name,
    openness: t.openness,
    protocols: t.protocols as InstallProtocol[] | null,
  });
}

export interface ResultSet {
  notice: string;
  total: number;
  returned: number;
  tools: ToolSummary[];
}

function limited(list: ToolRecord[], limit?: number): ResultSet {
  const n = Math.min(Math.max(limit ?? DEFAULT_LIMIT, 1), MAX_LIMIT);
  return {
    notice: NOTICE,
    total: list.length,
    returned: Math.min(list.length, n),
    tools: list.slice(0, n).map(toSummary),
  };
}

const byName = (a: ToolRecord, b: ToolRecord) => a.name.localeCompare(b.name);
const listed = (c: Catalog, includeInactive = false) =>
  c.tools.filter((t) => includeInactive || t.status === 'listed');

export interface Filters {
  category?: string;
  subcategory?: string;
  pricing?: string;
  open_source?: boolean;
}

function applyFilters(tools: ToolRecord[], f: Filters): ToolRecord[] {
  return tools.filter(
    (t) =>
      (!f.category || t.category === f.category) &&
      (!f.subcategory || t.subcategory?.id === f.subcategory) &&
      (!f.pricing || t.pricing === f.pricing) &&
      (f.open_source === undefined || t.openSource === f.open_source),
  );
}

function score(t: ToolRecord, terms: string[]): number {
  const name = t.name.toLowerCase();
  const hay = [t.description, t.categoryName, t.subcategory?.name ?? '', t.tags.join(' ')]
    .join(' ')
    .toLowerCase();
  let s = 0;
  for (const term of terms) {
    if (name === term) s += 10;
    else if (name.includes(term)) s += 5;
    if (hay.includes(term)) s += 2;
    if (!name.includes(term) && !hay.includes(term)) return 0;
  }
  return s;
}

/** Text match, ordered by match strength then name. Match strength is not a quality signal. */
export function searchTools(
  c: Catalog,
  args: { query?: string; limit?: number } & Filters,
): ResultSet {
  const pool = applyFilters(listed(c), args);
  const terms = (args.query ?? '').toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return limited([...pool].sort(byName), args.limit);
  const scored = pool
    .map((t) => ({ t, s: score(t, terms) }))
    .filter((x) => x.s > 0)
    .sort((a, b) => b.s - a.s || byName(a.t, b.t));
  return limited(
    scored.map((x) => x.t),
    args.limit,
  );
}

function resolveTool(c: Catalog, ref: string): ToolRecord | undefined {
  const q = ref.trim().toLowerCase();
  return c.tools.find((t) => t.id === q) ?? c.tools.find((t) => t.name.toLowerCase() === q);
}

export function getTool(c: Catalog, args: { id: string }) {
  const t = resolveTool(c, args.id);
  if (!t)
    return {
      notice: NOTICE,
      found: false as const,
      id: args.id,
      suggestions: searchTools(c, { query: args.id, limit: 5 }).tools,
    };
  return {
    notice: NOTICE,
    found: true as const,
    tool: toView(t),
    installActions: installActionsFor(t),
  };
}

export function listCategories(c: Catalog) {
  const counts = new Map<string, number>();
  for (const t of listed(c)) counts.set(t.category, (counts.get(t.category) ?? 0) + 1);
  const subs = new Map<string, Map<string, { id: string; name: string; count: number }>>();
  for (const t of listed(c)) {
    if (!t.subcategory) continue;
    const m = subs.get(t.category) ?? new Map();
    const cur = m.get(t.subcategory.id) ?? { ...t.subcategory, count: 0 };
    cur.count++;
    m.set(t.subcategory.id, cur);
    subs.set(t.category, m);
  }
  const cats = c.categories.map((cat: CategoryRecord) => ({
    id: cat.id,
    name: cat.name,
    description: cat.description,
    toolCount: counts.get(cat.id) ?? 0,
    subcategories: [...(subs.get(cat.id)?.values() ?? [])].sort((a, b) =>
      a.name.localeCompare(b.name),
    ),
  }));
  return { notice: NOTICE, categories: cats };
}

export function findAlternatives(c: Catalog, args: { id: string; limit?: number }) {
  const t = resolveTool(c, args.id);
  if (!t)
    return {
      notice: NOTICE,
      found: false as const,
      id: args.id,
      suggestions: searchTools(c, { query: args.id, limit: 5 }).tools,
    };
  const sameSub = (x: ToolRecord) => t.subcategory && x.subcategory?.id === t.subcategory.id;
  const pool = listed(c).filter((x) => x.id !== t.id && x.category === t.category);
  const basis = t.subcategory ? 'same subcategory' : 'same category (no subcategory recorded)';
  const chosen = (t.subcategory ? pool.filter(sameSub) : pool).sort(byName);
  return {
    found: true as const,
    basis: `Catalog records in the ${basis}. This is a grouping, not a similarity or quality judgement.`,
    of: toSummary(t),
    ...limited(chosen, args.limit),
  };
}

export function compareTools(c: Catalog, args: { ids: string[] }) {
  const resolved = args.ids.map((ref) => ({ ref, tool: resolveTool(c, ref) }));
  const views = resolved.filter((r) => r.tool).map((r) => toView(r.tool!));
  const fields = [
    'category',
    'subcategory',
    'pricing',
    'openSource',
    'tags',
    'status',
    'entityType',
    'openness',
    'lifecycle',
    'verification',
    'awesomePick',
    'capabilities',
    'protocols',
    'deployment',
    'relationships',
  ] as const;
  const table = fields.map((f) => ({
    field: f,
    values: Object.fromEntries(views.map((v) => [v.id, v[f]])),
  }));
  return {
    notice: NOTICE,
    unresolved: resolved.filter((r) => !r.tool).map((r) => r.ref),
    tools: views,
    table,
    note: 'Side-by-side recorded facts only. No winner is declared.',
  };
}

/**
 * `excludeLegacy` drops records bulk-imported from the old README: their date is the import day,
 * not a real addition date. Off by default, so today's behaviour is unchanged.
 */
export function getRecentChanges(
  c: Catalog,
  args: { since?: string; limit?: number; exclude_legacy?: boolean },
) {
  const pool = listed(c)
    .filter((t) => !(args.exclude_legacy && t.legacyImport))
    .filter((t) => t.addedDate && (!args.since || t.addedDate >= args.since))
    .sort((a, b) =>
      b.addedDate! < a.addedDate! ? -1 : b.addedDate! > a.addedDate! ? 1 : byName(a, b),
    );
  return {
    basis:
      'Listed records ordered by the date they were added (newest first). Records without an added date are omitted.' +
      (args.exclude_legacy
        ? ' Records bulk-imported from the legacy README are excluded.'
        : ' Records bulk-imported from the legacy README are included; pass exclude_legacy to drop them.'),
    ...limited(pool, args.limit),
  };
}

/** Plain-language request → matching records, with what was understood and what was not. */
export function findTools(c: Catalog, args: { request: string; limit?: number }) {
  const r = find(c, args.request);
  return {
    basis:
      r.match === 'all'
        ? 'Records meeting every understood constraint, by name. Not ranked by quality.'
        : r.match === 'partial'
          ? 'No record meets every constraint. These meet the most of them; check "understood" to see which part has no match.'
          : 'Nothing in the request could be matched against the catalog. Try other words or search_tools.',
    understood: r.understood,
    ignored: r.ignored,
    notes: r.notes,
    match: r.match,
    ...limited(r.tools, args.limit),
  };
}

/** For each stated need, return unranked catalog matches. The caller decides; nothing is recommended. */
export function buildAiStack(
  c: Catalog,
  args: { needs: string[]; open_source_only?: boolean; pricing?: string; per_need?: number },
) {
  const per = Math.min(Math.max(args.per_need ?? 5, 1), 10);
  return {
    notice: NOTICE,
    basis:
      'Per need: records matching the plain-language need (as in find_tools), by name. This lists candidates; it does not choose or recommend a stack.',
    slots: args.needs.map((need) => {
      const r = find(c, need);
      const pool = applyFilters(r.tools, {
        ...(args.open_source_only ? { open_source: true } : {}),
        ...(args.pricing ? { pricing: args.pricing } : {}),
      });
      return {
        need,
        match: r.match,
        ignored: r.ignored,
        total: pool.length,
        candidates: pool.slice(0, per).map(toSummary),
      };
    }),
  };
}
