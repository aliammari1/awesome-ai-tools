// Feed and change-history helpers shared by the Astro feed routes and the maintenance scripts.
// Keep this file free of Astro-only imports and of TypeScript-only runtime syntax so Node can
// import it directly (scripts/weekly-report.mjs does).
import { execFileSync } from 'node:child_process';
import { entryDate, type ProvenanceLike } from './provenance.ts';

export const REPO_URL = 'https://github.com/aliammari1/awesome-ai-tools';
export const TAG_AUTHORITY = 'docs.aliammari.dev';
/** Date the tag: authority was minted. Never change it: it is part of every entry id. */
export const TAG_DATE = '2026-09-21';
/** A commit touching more files than this is treated as a bulk edit, not a per-tool change. */
export const BULK_COMMIT_FILES = 40;
export const FEED_LIMIT = 50;

export interface FeedTool {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  openSource: boolean | null;
  lastChecked: string | null;
  source: { kind: 'readme-migration'; migratedAt: string } | { kind: 'community'; addedAt: string };
  provenance?: ProvenanceLike;
}

export interface FeedCategory {
  id: string;
  name: string;
  description: string;
}

export interface HistoryEvent {
  sha: string;
  /** ISO commit timestamp (UTC). */
  date: string;
  subject: string;
  status: 'A' | 'M' | 'D';
  id: string;
}

export interface History {
  available: boolean;
  reason: string;
  bulkCommitsSkipped: number;
  events: HistoryEvent[];
}

export interface FieldChange {
  field: string;
  from: unknown;
  to: unknown;
}

export interface AtomEntry {
  id: string;
  title: string;
  updated: string;
  published?: string;
  link: string;
  related?: string;
  category?: { term: string; label: string };
  summary: string;
}

export interface AtomFeed {
  slug: string;
  title: string;
  subtitle: string;
  selfPath: string;
  updated: string;
  entries: AtomEntry[];
}

// ---------------------------------------------------------------- Atom serialisation

export function escapeXml(value: string): string {
  return (
    value
      // eslint-disable-next-line no-control-regex -- drop characters XML 1.0 forbids
      .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;')
  );
}

export const tagId = (...parts: string[]): string =>
  `tag:${TAG_AUTHORITY},${TAG_DATE}:${parts.map(encodeURIComponent).join('/')}`;

export const dayToIso = (day: string): string => `${day}T00:00:00Z`;
export const toIso = (iso: string): string => new Date(iso).toISOString().replace(/\.\d+Z$/, 'Z');
export const toolDate = (tool: Pick<FeedTool, 'source' | 'provenance'>): string => entryDate(tool);

export function renderAtom(feed: AtomFeed, origin: string): string {
  const base = origin.replace(/\/$/, '');
  const entries = feed.entries.map((entry) =>
    [
      '  <entry>',
      `    <id>${escapeXml(entry.id)}</id>`,
      `    <title>${escapeXml(entry.title)}</title>`,
      `    <link rel="alternate" type="text/html" href="${escapeXml(entry.link)}" />`,
      entry.related ? `    <link rel="related" href="${escapeXml(entry.related)}" />` : '',
      entry.published ? `    <published>${entry.published}</published>` : '',
      `    <updated>${entry.updated}</updated>`,
      entry.category
        ? `    <category term="${escapeXml(entry.category.term)}" label="${escapeXml(entry.category.label)}" />`
        : '',
      `    <summary type="text">${escapeXml(entry.summary)}</summary>`,
      '  </entry>',
    ]
      .filter(Boolean)
      .join('\n'),
  );
  return (
    [
      '<?xml version="1.0" encoding="UTF-8"?>',
      '<feed xmlns="http://www.w3.org/2005/Atom" xml:lang="en">',
      `  <id>${escapeXml(tagId('feed', feed.slug))}</id>`,
      `  <title>${escapeXml(feed.title)}</title>`,
      `  <subtitle>${escapeXml(feed.subtitle)}</subtitle>`,
      `  <link rel="self" type="application/atom+xml" href="${escapeXml(base + feed.selfPath)}" />`,
      `  <link rel="alternate" type="text/html" href="${escapeXml(base + '/en/')}" />`,
      `  <updated>${feed.updated}</updated>`,
      '  <rights>CC0 1.0 Universal (Public Domain). Listing is not endorsement.</rights>',
      '  <generator>awesome-ai-tools feeds</generator>',
      ...entries,
      '</feed>',
    ].join('\n') + '\n'
  );
}

// ---------------------------------------------------------------- git history

const TOOL_PATH = /^catalog\/tools\/([a-z0-9]+(?:-[a-z0-9]+)*)\.json$/;

function git(cwd: string, args: string[]): string {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

/** Pure parser for `git log --name-status --format=%x1e%H%x1f%cI%x1f%s`. */
export function parseHistory(
  raw: string,
  bulkThreshold = BULK_COMMIT_FILES,
): { events: HistoryEvent[]; bulkCommitsSkipped: number } {
  const events: HistoryEvent[] = [];
  let bulkCommitsSkipped = 0;
  for (const block of raw.split('\x1e')) {
    if (!block.trim()) continue;
    const [head, ...rest] = block.split('\n');
    const [sha, date, subject = ''] = head.split('\x1f');
    const commitEvents: HistoryEvent[] = [];
    for (const line of rest) {
      const [status, path] = line.split('\t');
      const match = path ? TOOL_PATH.exec(path) : null;
      if (!match || !['A', 'M', 'D'].includes(status)) continue;
      commitEvents.push({
        sha,
        date: toIso(date),
        subject,
        status: status as 'A' | 'M' | 'D',
        id: match[1],
      });
    }
    if (commitEvents.length > bulkThreshold) {
      bulkCommitsSkipped += 1;
      continue;
    }
    events.push(...commitEvents);
  }
  return { events, bulkCommitsSkipped };
}

/**
 * Read per-tool change events from git. Never throws: when history is missing (no git, not a
 * repository, shallow clone) it reports `available: false` and a reason, and callers publish
 * nothing instead of guessing.
 */
export function readHistory(
  options: { cwd?: string; since?: string; until?: string; allowShallow?: boolean } = {},
): History {
  const cwd = options.cwd ?? process.cwd();
  const none = (reason: string): History => ({
    available: false,
    reason,
    bulkCommitsSkipped: 0,
    events: [],
  });
  try {
    if (git(cwd, ['rev-parse', '--is-inside-work-tree']).trim() !== 'true')
      return none('Not inside a git work tree.');
    if (
      !options.allowShallow &&
      git(cwd, ['rev-parse', '--is-shallow-repository']).trim() === 'true'
    )
      return none('Shallow clone: git history is incomplete, so changes cannot be computed.');
    const args = ['log', '--no-renames', '--name-status', '--format=%x1e%H%x1f%cI%x1f%s'];
    if (options.since) args.push(`--since=${options.since}`);
    if (options.until) args.push(`--until=${options.until}`);
    args.push('--', 'catalog/tools');
    const parsed = parseHistory(git(cwd, args));
    return { available: true, reason: '', ...parsed };
  } catch {
    return none('git history could not be read in this environment.');
  }
}

const SKIPPED_FIELDS = new Set(['$schema', 'order']);

/** Field-level diff of one record between a commit and its parent. Returns null if unreadable. */
export function changedFields(cwd: string, event: HistoryEvent): FieldChange[] | null {
  try {
    const path = `catalog/tools/${event.id}.json`;
    const before = JSON.parse(git(cwd, ['show', `${event.sha}^:${path}`])) as Record<
      string,
      unknown
    >;
    const after = JSON.parse(git(cwd, ['show', `${event.sha}:${path}`])) as Record<string, unknown>;
    const changes: FieldChange[] = [];
    for (const field of new Set([...Object.keys(before), ...Object.keys(after)])) {
      if (SKIPPED_FIELDS.has(field)) continue;
      if (JSON.stringify(before[field]) !== JSON.stringify(after[field]))
        changes.push({ field, from: before[field] ?? null, to: after[field] ?? null });
    }
    return changes;
  } catch {
    return null;
  }
}

export const commitUrl = (sha: string): string => `${REPO_URL}/commit/${sha}`;

export function formatValue(value: unknown): string {
  if (value === null || value === undefined) return 'unknown';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export function describeChanges(changes: FieldChange[] | null): string {
  if (changes === null) return 'Record changed.';
  if (changes.length === 0) return 'Record reformatted; no field values changed.';
  return (
    'Changed: ' +
    changes
      .map((c) => {
        if (c.field === 'description') return 'description';
        return `${c.field} (${formatValue(c.from)} to ${formatValue(c.to)})`;
      })
      .join('; ') +
    '.'
  );
}

// ---------------------------------------------------------------- feed assembly

interface BuildInput {
  tools: FeedTool[];
  categories: FeedCategory[];
  history: History;
  cwd?: string;
  /** Inject a diff reader in tests. */
  diff?: (event: HistoryEvent) => FieldChange[] | null;
}

const byUpdatedDesc = (a: AtomEntry, b: AtomEntry) =>
  b.updated.localeCompare(a.updated) || a.id.localeCompare(b.id, 'en');

export function newestDate(tools: FeedTool[]): string {
  let newest = '2026-09-21';
  for (const tool of tools) if (toolDate(tool) > newest) newest = toolDate(tool);
  return newest;
}

export function buildFeedSet(input: BuildInput) {
  const { tools, categories, history } = input;
  const cwd = input.cwd ?? process.cwd();
  const diff = input.diff ?? ((event: HistoryEvent) => changedFields(cwd, event));
  const names = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const byId = new Map(tools.map((t) => [t.id, t]));
  const link = (id: string) => `https://${TAG_AUTHORITY}/en/tools/${id}/`;

  const addition = (tool: FeedTool): AtomEntry => ({
    id: link(tool.id),
    title: `${tool.name} added`,
    published: dayToIso(toolDate(tool)),
    updated: dayToIso(toolDate(tool)),
    link: link(tool.id),
    related: tool.url,
    category: { term: tool.category, label: names[tool.category] ?? tool.category },
    summary: tool.description,
  });

  const modifications = history.events
    .filter((e) => e.status === 'M' && byId.has(e.id))
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id, 'en'))
    .slice(0, FEED_LIMIT);

  const change = (event: HistoryEvent): AtomEntry => {
    const tool = byId.get(event.id)!;
    return {
      id: tagId('tool', tool.id, 'change', event.sha.slice(0, 12)),
      title: `${tool.name} updated`,
      updated: event.date,
      link: link(tool.id),
      related: commitUrl(event.sha),
      category: { term: tool.category, label: names[tool.category] ?? tool.category },
      summary: describeChanges(diff(event)),
    };
  };

  const checked = (tool: FeedTool): AtomEntry => ({
    id: tagId('tool', tool.id, 'checked', tool.lastChecked ?? ''),
    title: `${tool.name} has a recorded check date`,
    updated: dayToIso(tool.lastChecked ?? toolDate(tool)),
    link: link(tool.id),
    related: tool.url,
    category: { term: tool.category, label: names[tool.category] ?? tool.category },
    summary: `Record checked on ${tool.lastChecked}. A check date means someone re-read the sources, not that the tool is recommended.`,
  });

  const additions = [...tools].map(addition).sort(byUpdatedDesc);
  const changes = modifications.map(change);
  const checkedEntries = tools
    .filter((t) => t.lastChecked)
    .map(checked)
    .sort(byUpdatedDesc);
  const historyNote = history.available
    ? ''
    : ` Change history was not available when this feed was built (${history.reason}); no changes are listed rather than guessing.`;

  const make = (
    slug: string,
    title: string,
    subtitle: string,
    entries: AtomEntry[],
    selfPath: string,
    filter?: (e: AtomEntry) => boolean,
  ): AtomFeed => {
    const kept = (filter ? entries.filter(filter) : entries).slice(0, FEED_LIMIT);
    return {
      slug,
      title,
      subtitle,
      selfPath,
      entries: kept,
      updated: kept[0]?.updated ?? dayToIso(newestDate(tools)),
    };
  };

  const merged = [...additions, ...changes].sort(byUpdatedDesc);
  const feeds: AtomFeed[] = [
    make(
      'all',
      'Awesome AI Tools: all catalog activity',
      'New tools and record changes in the open AI tools catalog.' + historyNote,
      merged,
      '/feed.xml',
    ),
    make(
      'new',
      'Awesome AI Tools: new tools',
      'Tools newly added to the catalog.',
      additions,
      '/feeds/new.xml',
    ),
    make(
      'updated',
      'Awesome AI Tools: updated records',
      'Existing records whose data changed, computed from git history of the catalog.' +
        historyNote,
      changes,
      '/feeds/updated.xml',
    ),
    make(
      'checked',
      'Awesome AI Tools: records with a check date',
      'Records that carry a recorded check date. Unknown stays unknown: tools without one are not listed.',
      checkedEntries,
      '/feeds/checked.xml',
    ),
    make(
      'open-source',
      'Awesome AI Tools: new open-source tools',
      'Newly added tools whose record says they are open source.',
      tools
        .filter((tool) => tool.openSource === true)
        .map(addition)
        .sort(byUpdatedDesc),
      '/feeds/open-source.xml',
    ),
  ];

  for (const category of categories) {
    const inCategory = (e: AtomEntry) => e.category?.term === category.id;
    feeds.push(
      make(
        `category-${category.id}`,
        `Awesome AI Tools: ${category.name}`,
        `New tools and record changes in ${category.name}. ${category.description}` + historyNote,
        merged,
        `/feeds/${category.id}.xml`,
        inCategory,
      ),
    );
  }
  return { feeds, history };
}

export const RESERVED_FEED_SLUGS = ['new', 'updated', 'checked', 'open-source', 'tool-of-the-week'];
