import type { Tool } from './catalog.ts';
import { pricingLabels } from './pricing.ts';
import { tagLabels, type Tag } from './tags.ts';
import type { Relationship } from './catalog-schema.ts';

/** Fewer than this many recorded alternatives means no page (thin content). */
export const MIN_ALTERNATIVES = 2;
/** Cap on rows shown on one page; the type listing holds the rest. */
export const MAX_ALTERNATIVES = 30;

export type DistinctionId = 'open-source' | 'local' | 'cli' | 'other';

export const distinctionLabels: Record<DistinctionId, string> = {
  'open-source': 'Open source',
  local: 'Local or self-hosted',
  cli: 'Command line',
  other: 'Same type, no further distinction recorded',
};

const distinctionOrder: DistinctionId[] = ['open-source', 'local', 'cli', 'other'];
const localTags: Tag[] = ['local', 'offline', 'self-hosted'];

/** Edge types that make a tool a candidate on their own (a person could switch to it). */
const CANDIDATE_EDGES: Relationship['type'][] = ['alternative-to', 'successor-of', 'rebrand-of'];

const edgeVerbs: Record<Relationship['type'], string> = {
  'alternative-to': 'is documented as an alternative to',
  'integrates-with': 'integrates with',
  'built-on': 'is built on',
  'successor-of': 'is the successor of',
  'rebrand-of': 'is a rebrand of',
  'acquired-by': 'was acquired by',
};

/** One recorded relationship between the page's tool and a listed one, with its evidence. */
export interface RelationEdge {
  type: Relationship['type'];
  /** Complete sentence naming both tools, for example "A is the successor of B". */
  statement: string;
  evidenceUrl?: string;
  retrievedAt?: string;
  editorial?: { reviewer: string; reviewedAt: string; reason: string };
  note?: string;
  /** True when the other tool declares the edge (the inverse reading). */
  incoming: boolean;
}

function edgeFor(subject: Tool, rel: Relationship, object: Tool, incoming: boolean): RelationEdge {
  return {
    type: rel.type,
    statement: `${subject.name} ${edgeVerbs[rel.type]} ${object.name}`,
    ...(rel.evidenceUrl ? { evidenceUrl: rel.evidenceUrl } : {}),
    ...(rel.retrievedAt ? { retrievedAt: rel.retrievedAt } : {}),
    ...(rel.editorial ? { editorial: rel.editorial } : {}),
    ...(rel.note ? { note: rel.note } : {}),
    incoming,
  };
}

/**
 * Every recorded edge between two tools, declared by either side. Edges are stored once on the
 * declaring record, so the inverse is read here from the other record, never stored or guessed.
 */
export function edgesBetween(current: Tool, other: Tool): RelationEdge[] {
  const out: RelationEdge[] = [];
  for (const rel of current.relationships ?? [])
    if (rel.target === other.id) out.push(edgeFor(current, rel, other, false));
  for (const rel of other.relationships ?? [])
    if (rel.target === current.id) out.push(edgeFor(other, rel, current, true));
  return out;
}

export interface Alternative {
  tool: Tool;
  distinction: DistinctionId;
  /**
   * Recorded relationships with the page's tool. These are the primary evidence for why an entry
   * is listed. Empty when the entry is listed only because it shares a type.
   */
  edges: RelationEdge[];
  /** Plain statements of why this entry is listed, all from recorded data. */
  reasons: string[];
  /** Fields with no recorded value for this entry. */
  notRecorded: string[];
}

export interface AlternativeGroup {
  id: DistinctionId;
  label: string;
  items: Alternative[];
}

export interface AlternativesResult {
  total: number;
  shown: number;
  groups: AlternativeGroup[];
  /** Fields not recorded for the tool itself. */
  subjectNotRecorded: string[];
  /** Fields not recorded for any listed alternative. */
  commonlyMissing: string[];
}

export function missingFields(tool: Tool): string[] {
  const out: string[] = [];
  if (tool.pricing === null) out.push('pricing');
  if (tool.openSource === null) out.push('open-source status');
  if (!tool.tags || tool.tags.length === 0) out.push('tags');
  if (!tool.lastChecked) out.push('last checked date');
  if (!tool.metadataSourceUrl) out.push('metadata source');
  return out;
}

function typeLabel(tool: Tool): string {
  return tool.subcategory?.name ?? tool.category;
}

/**
 * Candidate alternatives. Recorded relationship edges come first and are the primary evidence:
 * a listed tool joined by an alternative-to, successor-of or rebrand-of edge is a candidate in
 * either direction, even outside the subcategory. The fallback is today's logic: listed tools
 * with the same recorded subcategory. Nothing is scored; order is the catalog's own order,
 * with evidence-backed entries first.
 */
export function alternativesFor(tools: Tool[], current: Tool): AlternativesResult | null {
  if (current.status !== 'listed') return null;
  const sub = current.subcategory?.id;
  const byOrder = (a: Tool, b: Tool) => a.order - b.order || a.id.localeCompare(b.id, 'en');
  const edgeMap = new Map<string, RelationEdge[]>();
  for (const t of tools) {
    if (t.id === current.id || t.status !== 'listed') continue;
    const edges = edgesBetween(current, t);
    if (edges.length) edgeMap.set(t.id, edges);
  }
  const candidates = tools
    .filter(
      (t) =>
        t.id !== current.id &&
        t.status === 'listed' &&
        ((sub && t.category === current.category && t.subcategory?.id === sub) ||
          edgeMap.get(t.id)?.some((e) => CANDIDATE_EDGES.includes(e.type))),
    )
    .sort((a, b) => {
      const ea = edgeMap.has(a.id) ? 0 : 1;
      const eb = edgeMap.has(b.id) ? 0 : 1;
      return ea - eb || byOrder(a, b);
    });
  if (candidates.length < MIN_ALTERNATIVES) return null;

  const items: Alternative[] = candidates.slice(0, MAX_ALTERNATIVES).map((tool) => {
    const edges = edgeMap.get(tool.id) ?? [];
    const reasons: string[] = [];
    if (sub && tool.category === current.category && tool.subcategory?.id === sub)
      reasons.push('Same type: ' + typeLabel(current));
    const sharedTags = (tool.tags ?? []).filter((tag) => current.tags?.includes(tag));
    if (sharedTags.length) {
      reasons.push('Shared tags: ' + sharedTags.map((tag) => tagLabels[tag]).join(', '));
    }
    let distinction: DistinctionId = 'other';
    if (tool.openSource === true) {
      distinction = 'open-source';
      reasons.push(current.openSource === true ? 'Also open source' : 'Open source');
    } else if (tool.openSource === false && current.openSource === true) {
      reasons.push('Not open source (this tool is)');
    }
    if (distinction === 'other' && tool.tags?.some((tag) => localTags.includes(tag))) {
      distinction = 'local';
    }
    if (distinction === 'other' && tool.tags?.includes('cli')) distinction = 'cli';
    if (tool.pricing && current.pricing && tool.pricing !== current.pricing) {
      reasons.push(
        'Pricing recorded as ' +
          pricingLabels[tool.pricing] +
          ' (this tool: ' +
          pricingLabels[current.pricing] +
          ')',
      );
    }
    return { tool, distinction, edges, reasons, notRecorded: missingFields(tool) };
  });

  const groups = distinctionOrder
    .map((id) => ({
      id,
      label: distinctionLabels[id],
      items: items.filter((item) => item.distinction === id),
    }))
    .filter((group) => group.items.length > 0);

  const commonlyMissing = [
    'pricing',
    'open-source status',
    'tags',
    'last checked date',
    'metadata source',
  ].filter((field) => items.every((item) => item.notRecorded.includes(field)));

  return {
    total: candidates.length,
    shown: items.length,
    groups,
    subjectNotRecorded: missingFields(current),
    commonlyMissing,
  };
}

/** Tools that get an alternatives page, with their results. */
export function toolsWithAlternatives(
  tools: Tool[],
): Array<{ tool: Tool; result: AlternativesResult }> {
  return tools.flatMap((tool) => {
    const result = alternativesFor(tools, tool);
    return result ? [{ tool, result }] : [];
  });
}

export interface LineageNote {
  /** Plain sentence, for example "Succeeded by B" or "Rebranded from A". */
  text: string;
  /** The other tool when it is a listed record, so the page can link it. */
  tool?: Tool;
  evidenceUrl?: string;
  retrievedAt?: string;
}

/**
 * "Successor of / rebranded from" notes for a tool page, from lifecycle fields and from the
 * recorded successor-of / rebrand-of / acquired-by edges, in either direction. Empty when the
 * record carries none of them. A lifecycle id that is not a listed tool yields no link.
 */
export function lineageNotes(tools: Tool[], current: Tool): LineageNote[] {
  const byId = new Map(tools.map((t) => [t.id, t]));
  const notes: LineageNote[] = [];
  const seen = new Set<string>();
  const add = (key: string, note: LineageNote) => {
    if (seen.has(key)) return;
    seen.add(key);
    notes.push(note);
  };
  const life = current.lifecycle;
  for (const id of life?.successorOf ?? []) {
    const other = byId.get(id);
    if (other)
      add('succ-of:' + id, {
        text: 'Successor of',
        tool: other,
        ...(life?.sourceUrl ? { evidenceUrl: life.sourceUrl } : {}),
      });
  }
  if (life?.successorId) {
    const other = byId.get(life.successorId);
    if (other)
      add('succ-by:' + life.successorId, {
        text: 'Succeeded by',
        tool: other,
        ...(life.sourceUrl ? { evidenceUrl: life.sourceUrl } : {}),
      });
  }
  const labelOut: Partial<Record<Relationship['type'], string>> = {
    'successor-of': 'Successor of',
    'rebrand-of': 'Rebranded from',
    'acquired-by': 'Acquired by',
  };
  const labelIn: Partial<Record<Relationship['type'], string>> = {
    'successor-of': 'Succeeded by',
    'rebrand-of': 'Renamed to',
    'acquired-by': 'Acquirer of',
  };
  const keep = (rel: Relationship) => ({
    ...(rel.evidenceUrl ? { evidenceUrl: rel.evidenceUrl } : {}),
    ...(rel.retrievedAt ? { retrievedAt: rel.retrievedAt } : {}),
  });
  for (const rel of current.relationships ?? []) {
    const text = labelOut[rel.type];
    const other = byId.get(rel.target);
    if (text && other) add(`${rel.type}:out:${rel.target}`, { text, tool: other, ...keep(rel) });
  }
  for (const other of tools) {
    for (const rel of other.relationships ?? []) {
      const text = labelIn[rel.type];
      if (text && rel.target === current.id)
        add(`${rel.type}:in:${other.id}`, { text, tool: other, ...keep(rel) });
    }
  }
  return notes;
}
