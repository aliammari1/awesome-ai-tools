// Plain-language tool finding over a loaded catalog, for the MCP server and the CLI. It uses the
// site's "Find my tool" parser (find-intent.ts). No model, no network: a request becomes
// constraints over fields the catalog records, and words it cannot check come back as `ignored`
// with the reason.
import {
  type Constraint,
  matchTool,
  parseIntent,
  type Taxonomy,
  type ToolRecord as IntentRecord,
} from './find-intent.ts';
import { pricingLabels, pricingValues } from './pricing.ts';
import { tagLabels, tagValues } from './tags.ts';

/** The fields this module reads. The MCP server's and the CLI's loaded records both fit. */
export interface FindableTool {
  name: string;
  description: string;
  category: string;
  subcategory: { id: string; name: string } | null;
  pricing: string | null;
  openSource: boolean | null;
  tags: string[];
  status: string;
  protocols?: Array<{ kind?: unknown }> | null;
}

export interface FindableCatalog<T extends FindableTool = FindableTool> {
  tools: T[];
  categories: Array<{ id: string; name: string }>;
}

export function buildTaxonomy(c: FindableCatalog): Taxonomy {
  const tools = c.tools.filter((t) => t.status === 'listed');
  const subs = new Map<string, { id: string; name: string; category: string }>();
  for (const t of tools)
    if (t.subcategory) subs.set(t.subcategory.id, { ...t.subcategory, category: t.category });
  const protocolKinds = new Map<string, number>();
  for (const t of tools)
    for (const kind of new Set((t.protocols ?? []).map((p) => String(p.kind))))
      protocolKinds.set(kind, (protocolKinds.get(kind) ?? 0) + 1);
  return {
    categories: c.categories.map((cat) => ({ id: cat.id, name: cat.name })),
    subcategories: [...subs.values()],
    tags: tagValues.map((id) => ({
      id,
      label: tagLabels[id],
      count: tools.filter((t) => t.tags.includes(id)).length,
    })),
    pricing: pricingValues.map((id) => ({
      id,
      label: pricingLabels[id],
      count: tools.filter((t) => t.pricing === id).length,
    })),
    protocols: [...protocolKinds].map(([id, count]) => ({ id, label: id, count })),
    total: tools.length,
    openSourceRecorded: tools.filter((t) => t.openSource !== null).length,
  };
}

function toIntentRecord(t: FindableTool): IntentRecord {
  return {
    name: t.name,
    description: t.description,
    category: t.category,
    subcategory: t.subcategory?.id ?? '',
    pricing: t.pricing ?? 'unknown',
    tags: t.tags,
    openSource: t.openSource === null ? 'unknown' : t.openSource ? 'true' : 'false',
    protocols: (t.protocols ?? []).map((p) => String(p.kind)),
  };
}

export interface FindResult<T extends FindableTool = FindableTool> {
  understood: Array<Pick<Constraint, 'kind' | 'value' | 'label' | 'phrase'>>;
  ignored: Array<{ phrase: string; reason: string }>;
  notes: string[];
  /** "all" when every understood constraint holds; "partial" when no record met them all. */
  match: 'all' | 'partial' | 'none';
  tools: T[];
}

/**
 * Records meeting every constraint, by name. When none meets them all, records meeting the most
 * constraints, so the caller can see which part of the request has no match.
 */
export function findTools<T extends FindableTool>(
  c: FindableCatalog<T>,
  request: string,
  taxonomy = buildTaxonomy(c),
): FindResult<T> {
  const parse = parseIntent(request, taxonomy);
  const understood = parse.constraints.map(({ kind, value, label, phrase }) => ({
    kind,
    value,
    label,
    phrase,
  }));
  const base = { understood, ignored: parse.ignored, notes: parse.notes };
  if (parse.constraints.length === 0) return { ...base, match: 'none', tools: [] };

  const scored = c.tools
    .filter((t) => t.status === 'listed')
    .map((t) => ({ t, m: matchTool(toIntentRecord(t), parse.constraints) }))
    .filter((x) => x.m.met.length > 0);
  const full = scored.filter((x) => x.m.full);
  if (full.length)
    return {
      ...base,
      match: 'all',
      tools: full.map((x) => x.t).sort((a, b) => a.name.localeCompare(b.name)),
    };
  // Relax attributes (price, open source, tags) before what the tool is for: a free tool for the
  // wrong job is no answer, a paid one for the right job is a useful near miss.
  const metWhat = (m: { met: Constraint[] }) => m.met.filter((c) => !ATTRIBUTE.has(c.kind)).length;
  const best = Math.max(0, ...scored.map((x) => metWhat(x.m)));
  if (!best) return { ...base, match: 'none', tools: [] };
  const near = scored.filter((x) => metWhat(x.m) === best);
  const most = Math.max(...near.map((x) => x.m.met.length));
  return {
    ...base,
    match: 'partial',
    tools: near
      .filter((x) => x.m.met.length === most)
      .map((x) => x.t)
      .sort((a, b) => a.name.localeCompare(b.name)),
  };
}

const ATTRIBUTE = new Set<Constraint['kind']>(['pricing', 'openSource', 'tag', 'privacy']);
