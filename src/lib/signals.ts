// Observed signals per tool, read from enrichment proposals (catalog/enrichment/<source>/<id>.json).
// Pure data plumbing: no scoring, no ordering by a signal, no composite. Missing stays missing.
// Proposals are observations from public APIs, not editorial facts (docs/enrichment.md).

export interface CountSignal {
  count: number;
  observedAt: string;
  evidenceUrl: string;
}
export interface DateSignal {
  date: string;
  label?: string;
  evidenceUrl: string;
  observedAt: string;
}
export interface ToolSignals {
  toolId: string;
  name: string;
  stars: CountSignal | null;
  lastPush: DateSignal | null;
  latestRelease: DateSignal | null;
  npmWeekly: CountSignal | null;
}

export type SignalKey = 'stars' | 'lastPush' | 'latestRelease' | 'npmWeekly';

export interface SignalColumn {
  key: SignalKey;
  label: string;
  source: string;
  sourceUrl: string;
  note: string;
}

export const SIGNAL_COLUMNS: SignalColumn[] = [
  {
    key: 'stars',
    label: 'GitHub stars',
    source: 'GitHub REST API',
    sourceUrl: 'https://docs.github.com/en/rest/repos/repos#get-a-repository',
    note: 'Stars can be inflated and say nothing about quality, safety or fit.',
  },
  {
    key: 'lastPush',
    label: 'Last push',
    source: 'GitHub REST API',
    sourceUrl: 'https://docs.github.com/en/rest/repos/repos#get-a-repository',
    note: 'Last push to any branch, not a release or a sign of maintenance quality.',
  },
  {
    key: 'latestRelease',
    label: 'Latest release',
    source: 'GitHub Releases API',
    sourceUrl: 'https://docs.github.com/en/rest/releases/releases#get-the-latest-release',
    note: 'Published date of the latest non-draft, non-prerelease release.',
  },
  {
    key: 'npmWeekly',
    label: 'npm weekly downloads',
    source: 'npm downloads API',
    sourceUrl: 'https://github.com/npm/registry/blob/main/docs/download-counts.md',
    note: 'Downloads include CI and mirrors.',
  },
];

type Json = Record<string, unknown>;
const isObj = (v: unknown): v is Json => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null);
const day = (v: string) => v.slice(0, 10);

function fieldOf(proposal: Json, name: string): { value: Json; evidenceUrl: string } | null {
  const fields = proposal.fields;
  if (!isObj(fields)) return null;
  const f = fields[name];
  if (!isObj(f) || !isObj(f.value)) return null;
  return { value: f.value, evidenceUrl: str(f.evidenceUrl) ?? str(proposal.sourceUrl) ?? '' };
}

function count(proposal: Json, name: string): CountSignal | null {
  const f = fieldOf(proposal, name);
  const n = f?.value.count;
  const at = str(f?.value.observedAt);
  if (!f || typeof n !== 'number' || !Number.isFinite(n) || !at) return null;
  return { count: n, observedAt: day(at), evidenceUrl: f.evidenceUrl };
}

function scalarDate(proposal: Json, name: string): DateSignal | null {
  const fields = proposal.fields;
  if (!isObj(fields)) return null;
  const f = fields[name];
  const value = isObj(f) ? str(f.value) : null;
  const retrieved = str(proposal.retrievedAt);
  if (!isObj(f) || !value || !retrieved) return null;
  return {
    date: day(value),
    evidenceUrl: str(f.evidenceUrl) ?? str(proposal.sourceUrl) ?? '',
    observedAt: day(retrieved),
  };
}

function release(proposal: Json): DateSignal | null {
  const f = fieldOf(proposal, 'latestRelease');
  const published = str(f?.value.publishedAt);
  const retrieved = str(proposal.retrievedAt);
  if (!f || !published || !retrieved) return null;
  return {
    date: day(published),
    label: str(f.value.tag) ?? undefined,
    evidenceUrl: f.evidenceUrl,
    observedAt: day(retrieved),
  };
}

const modules = import.meta.glob<unknown>('../../catalog/enrichment/{github,npm}/*.json', {
  eager: true,
  import: 'default',
});

/** Raw proposals, tolerating none. Only identity-confirmed sources (github, npm) are read. */
export function loadProposals(): Json[] {
  return Object.values(modules).filter(isObj);
}

/**
 * Merge proposals into one row per tool that has at least one signal. Rows are returned sorted by
 * name only; callers must not sort by a signal. Tools with no signal are simply absent.
 */
export function collectSignals(
  proposals: Json[],
  names: ReadonlyMap<string, string>,
): ToolSignals[] {
  const rows = new Map<string, ToolSignals>();
  for (const p of proposals) {
    const toolId = str(p.toolId);
    const source = str(p.source);
    if (!toolId || !names.has(toolId)) continue;
    const row = rows.get(toolId) ?? {
      toolId,
      name: names.get(toolId) as string,
      stars: null,
      lastPush: null,
      latestRelease: null,
      npmWeekly: null,
    };
    if (source === 'github') {
      row.stars = count(p, 'stars') ?? row.stars;
      row.lastPush = scalarDate(p, 'lastPushedAt') ?? row.lastPush;
      row.latestRelease = release(p) ?? row.latestRelease;
    } else if (source === 'npm') {
      row.npmWeekly = count(p, 'weeklyDownloads') ?? row.npmWeekly;
    }
    rows.set(toolId, row);
  }
  return [...rows.values()]
    .filter((r) => r.stars || r.lastPush || r.latestRelease || r.npmWeekly)
    .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.toolId.localeCompare(b.toolId, 'en'));
}

/** Newest and oldest observation date of one column, for the per-column date line. */
export function observationRange(
  rows: ToolSignals[],
  key: SignalKey,
): { from: string; to: string; tools: number } | null {
  const dates = rows
    .map((r) => r[key]?.observedAt)
    .filter((d): d is string => Boolean(d))
    .sort();
  if (dates.length === 0) return null;
  return { from: dates[0], to: dates[dates.length - 1], tools: dates.length };
}
