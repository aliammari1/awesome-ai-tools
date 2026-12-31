import { findDuplicates, loadAllowlist } from '../../scripts/find-duplicates.mjs';
import {
  entryDate,
  fieldFreshness,
  type EvidenceLike,
  type Freshness,
  type ProvenanceCarrier,
  type ProvenanceLike,
} from './provenance.ts';
// Catalog health and stale-queue calculations. Pure functions: no Astro imports, no clock reads
// unless the caller omits `today`. Imported by health.astro and scripts/stale-queue.mjs.

export const STALE_DAYS = 180;

export interface HealthTool {
  id: string;
  name: string;
  url: string;
  category: string;
  openSource: boolean | null;
  pricing: string | null;
  lastChecked: string | null;
  metadataSourceUrl: string | null;
  status: string;
  source: { kind: string; migratedAt?: string; addedAt?: string };
  provenance?: ProvenanceLike;
  // v2 fields. Absent means unknown, never "no".
  entityType?: string;
  openness?: { kind: string } | null;
  protocols?: unknown[];
  interfaces?: unknown[];
  platforms?: unknown[];
  deployment?: object | null;
  pricingDetail?: object | null;
  lifecycle?: object | null;
  evidence?: EvidenceLike[];
  verification?: object | null;
  awesomePick?: object | null;
}

export interface Completeness {
  total: number;
  pricing: number;
  openSource: number;
  lastChecked: number;
  metadataSourceUrl: number;
}

export const AGE_BUCKETS = [
  { key: 'never', label: 'No check date recorded' },
  { key: 'd90', label: 'Checked within 90 days' },
  { key: 'd180', label: 'Checked 91 to 180 days ago' },
  { key: 'd365', label: 'Checked 181 to 365 days ago' },
  { key: 'older', label: 'Checked over a year ago' },
] as const;

export const dayNumber = (day: string): number =>
  Math.floor(Date.parse(day + 'T00:00:00Z') / 86400000);
export const todayIso = (): string => new Date().toISOString().slice(0, 10);
export const addedDate = (tool: Pick<HealthTool, 'source' | 'provenance'>): string =>
  entryDate(tool as ProvenanceCarrier);

export function ageBucket(
  lastChecked: string | null,
  today: string,
): (typeof AGE_BUCKETS)[number]['key'] {
  if (!lastChecked) return 'never';
  const age = dayNumber(today) - dayNumber(lastChecked);
  if (age <= 90) return 'd90';
  if (age <= 180) return 'd180';
  if (age <= 365) return 'd365';
  return 'older';
}

export function completeness(tools: HealthTool[]): Completeness {
  return {
    total: tools.length,
    pricing: tools.filter((t) => t.pricing !== null).length,
    openSource: tools.filter((t) => t.openSource !== null).length,
    lastChecked: tools.filter((t) => t.lastChecked !== null).length,
    metadataSourceUrl: tools.filter((t) => t.metadataSourceUrl !== null).length,
  };
}

/** v2 fields that evidence can back, with how to tell whether a record carries each. */
export const FRESHNESS_FIELDS: Array<{
  field: string;
  label: string;
  has: (tool: HealthTool) => boolean;
}> = [
  { field: 'entityType', label: 'Entity type', has: (t) => Boolean(t.entityType) },
  { field: 'openSource', label: 'Open-source flag', has: (t) => t.openSource !== null },
  {
    field: 'openness',
    label: 'Openness',
    has: (t) => Boolean(t.openness) && t.openness?.kind !== 'unknown',
  },
  { field: 'pricing', label: 'Pricing', has: (t) => t.pricing !== null },
  { field: 'pricingDetail', label: 'Pricing detail', has: (t) => Boolean(t.pricingDetail) },
  { field: 'protocols', label: 'Protocols', has: (t) => (t.protocols?.length ?? 0) > 0 },
  { field: 'interfaces', label: 'Interfaces', has: (t) => (t.interfaces?.length ?? 0) > 0 },
  { field: 'platforms', label: 'Platforms', has: (t) => (t.platforms?.length ?? 0) > 0 },
  { field: 'deployment', label: 'Deployment', has: (t) => Boolean(t.deployment) },
  { field: 'lifecycle', label: 'Lifecycle', has: (t) => Boolean(t.lifecycle) },
];

export interface FreshnessRow {
  field: string;
  label: string;
  /** Listed records that carry the field. */
  recorded: number;
  states: Record<Freshness, number>;
}

/** Per-field freshness among the records that carry the field. No score, only named states. */
export function freshnessReport(listed: HealthTool[], today: string) {
  const rows: FreshnessRow[] = FRESHNESS_FIELDS.map(({ field, label, has }) => {
    const states: Record<Freshness, number> = {
      fresh: 0,
      'needs-review': 0,
      stale: 0,
      unverified: 0,
    };
    let recorded = 0;
    for (const tool of listed) {
      if (!has(tool)) continue;
      recorded += 1;
      states[fieldFreshness(tool, field, today)] += 1;
    }
    return { field, label, recorded, states };
  });
  const entries = listed.flatMap((t) => t.evidence ?? []);
  return {
    rows,
    withEvidence: listed.filter((t) => (t.evidence?.length ?? 0) > 0).length,
    entries: entries.length,
    reviewed: entries.filter((e) => e.status === 'reviewed').length,
    candidates: entries.filter((e) => e.status === 'candidate').length,
    verified: listed.filter((t) => t.verification).length,
    picks: listed.filter((t) => t.awesomePick).length,
  };
}

export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : Math.round((sorted[mid - 1] + sorted[mid]) / 2);
}

export function computeHealth(
  allTools: HealthTool[],
  categories: Array<{ id: string; name: string }>,
  today = todayIso(),
  staleDays = STALE_DAYS,
) {
  const listed = allTools.filter((t) => t.status === 'listed');
  const status: Record<string, number> = {};
  for (const t of allTools) status[t.status] = (status[t.status] ?? 0) + 1;

  const ages = Object.fromEntries(AGE_BUCKETS.map((b) => [b.key, 0])) as Record<string, number>;
  for (const t of listed) ages[ageBucket(t.lastChecked, today)] += 1;

  const checkedAges = listed
    .filter((t) => t.lastChecked)
    .map((t) => dayNumber(today) - dayNumber(t.lastChecked as string));
  const addedAges = listed.map((t) => dayNumber(today) - dayNumber(addedDate(t)));
  const stale = listed.filter(
    (t) => !t.lastChecked || dayNumber(today) - dayNumber(t.lastChecked) > staleDays,
  ).length;

  return {
    today,
    staleDays,
    total: allTools.length,
    listed: listed.length,
    status,
    withCheckDate: listed.length - ages.never,
    needsCheck: stale,
    completeness: completeness(listed),
    freshness: freshnessReport(listed, today),
    ages,
    medianDaysSinceCheck: median(checkedAges),
    medianDaysSinceAdded: median(addedAges),
    // Category order follows the catalog; it is not sorted by score.
    categories: categories.map((c) => ({
      id: c.id,
      name: c.name,
      ...completeness(listed.filter((t) => t.category === c.id)),
    })),
  };
}

// ---------------------------------------------------------------- stale queue

export interface QueueItem {
  rank: number;
  id: string;
  name: string;
  category: string;
  url: string;
  lastChecked: string | null;
  daysSinceCheck: number | null;
  added: string;
  tasks: string[];
  recordPath: string;
}

export const QUEUE_NOTE =
  'This is a maintenance queue ordered by how long a record has gone without a recorded check. ' +
  'It is not a quality ranking of tools and says nothing about a tool or its vendor.';

/**
 * Oldest-first review queue. Records with no check date come first (ordered by when they were
 * added, oldest first), then records whose check date is older than `staleDays`.
 */
export function buildQueue(
  tools: HealthTool[],
  options: { today?: string; staleDays?: number; limit?: number } = {},
): { total: number; items: QueueItem[] } {
  const today = options.today ?? todayIso();
  const staleDays = options.staleDays ?? STALE_DAYS;
  const stale = tools
    .filter((t) => t.status === 'listed')
    .filter((t) => !t.lastChecked || dayNumber(today) - dayNumber(t.lastChecked) > staleDays);
  stale.sort((a, b) => {
    if (!a.lastChecked !== !b.lastChecked) return a.lastChecked ? 1 : -1;
    return (
      (a.lastChecked ?? '').localeCompare(b.lastChecked ?? '') ||
      addedDate(a).localeCompare(addedDate(b)) ||
      a.id.localeCompare(b.id, 'en')
    );
  });
  const limit = options.limit ?? 25;
  const items = stale.slice(0, limit).map((t, i) => {
    const tasks = ['Confirm the official URL still works and the tool is still offered'];
    tasks.push(
      t.pricing === null
        ? 'Record pricing from the official pricing page (currently unknown)'
        : 'Re-check pricing (pricing changes most often)',
    );
    tasks.push(
      t.openSource === null
        ? 'Record whether it is open source, with the licence source (currently unknown)'
        : 'Re-check open-source status and licence',
    );
    if (t.metadataSourceUrl === null) tasks.push('Add a metadataSourceUrl evidence link');
    tasks.push('Set lastChecked to the date you verified it');
    return {
      rank: i + 1,
      id: t.id,
      name: t.name,
      category: t.category,
      url: t.url,
      lastChecked: t.lastChecked,
      daysSinceCheck: t.lastChecked ? dayNumber(today) - dayNumber(t.lastChecked) : null,
      added: addedDate(t),
      tasks,
      recordPath: `catalog/tools/${t.id}.json`,
    };
  });
  return { total: stale.length, items };
}

/** Plain-language label for each duplicate rule, phrased about records and never about vendors. */
export const DUPLICATE_RULES: Array<{ kind: string; label: (count: number) => string }> = [
  {
    kind: 'duplicate-url',
    label: (n) =>
      `${n} ${n === 1 ? 'record points' : 'records point'} to the same destination URL as another record`,
  },
  {
    kind: 'duplicate-name',
    label: (n) =>
      `${n} ${n === 1 ? 'record has' : 'records have'} a name that normalizes to the same value as another record`,
  },
  {
    kind: 'similar-name',
    label: (n) =>
      `${n} ${n === 1 ? 'record has' : 'records have'} a name almost identical to another record`,
  },
  {
    kind: 'capability-vs-product',
    label: (n) =>
      `${n} ${n === 1 ? 'record looks' : 'records look'} like a feature or variant of another record on the same domain`,
  },
  {
    kind: 'same-domain',
    label: (n) =>
      `${n} ${n === 1 ? 'record shares' : 'records share'} a product domain with another record`,
  },
];

export interface DuplicateSummary {
  /** Records involved in at least one rule match (either side of a pair). */
  recordsFlagged: number;
  rules: Array<{ kind: string; text: string; count: number }>;
}

let allowlistCache: ReturnType<typeof loadAllowlist> | undefined;

/**
 * Possible duplicates by rule, computed at build time with the same logic as the PR check
 * (scripts/find-duplicates.mjs, audit mode, maintainer allowlist applied). Only counts leave this
 * function: no ids and no names, because a match is a prompt for a human to look, not a finding.
 */
export async function duplicateSummary(
  tools: Array<{ id: string; name: string; url: string; status?: string }>,
): Promise<DuplicateSummary> {
  allowlistCache ??= loadAllowlist(
    new URL('../../.github/duplicate-allowlist.json', import.meta.url).pathname,
  );
  const config = await allowlistCache;
  const entries = tools.filter((tool) => !tool.status || tool.status === 'listed');
  const idsByKind = new Map<string, Set<string>>();
  const flagged = new Set<string>();
  entries.forEach((entry, index) => {
    const later = entries.slice(index + 1);
    for (const finding of findDuplicates({ candidates: [entry], existing: later, config })) {
      const ids = idsByKind.get(finding.kind) ?? new Set<string>();
      for (const id of [finding.candidate, ...(finding.others ?? [finding.other])]) {
        ids.add(id);
        flagged.add(id);
      }
      idsByKind.set(finding.kind, ids);
    }
  });
  return {
    recordsFlagged: flagged.size,
    rules: DUPLICATE_RULES.map(({ kind, label }) => {
      const count = idsByKind.get(kind)?.size ?? 0;
      return { kind, count, text: label(count) };
    }),
  };
}
