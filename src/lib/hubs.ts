import type { Tool } from './catalog';
import { addedDate as realAddedDate, entryDate, freshnessOf } from './provenance.ts';
import { RETIRED_LIFECYCLE, isOpenSource } from './tool-state.ts';

/**
 * Discovery hubs and Start Here goals.
 *
 * Everything here is a structured query over fields that exist in the catalog
 * schema. Nothing is invented: when no tool carries the field a hub needs, the
 * hub reports 0 tools and says which field is missing. Hubs never rank.
 */

export const MIN_HUB_TOOLS = 5;
const RECENT_WINDOW_DAYS = 60;
const CHANGED_WINDOW_DAYS = 90;

type DatedTool = Pick<Tool, 'source' | 'provenance'>;

export function addedDate(tool: DatedTool): string {
  return entryDate(tool);
}

export interface HubContext {
  /** Listed tools. */
  tools: Tool[];
  /** Tools whose status is deprecated or discontinued (not part of the listed catalog). */
  retired: Tool[];
  /** Newest date in the catalog, used as the reference point for "recent". */
  newest: string;
  /** Build date, used only to age checks. */
  today?: string;
}

export interface Hub {
  slug: string;
  title: string;
  /** Short label for the index and cross-links. */
  short: string;
  lead: string;
  /** Intro paragraphs shown on the page. */
  intro: string[];
  /** What the data does cover. */
  covers: string[];
  /** What the data does not cover. Always shown. */
  gaps: string[];
  /** Schema field(s) that would be needed to build this view fully. */
  neededFields: string;
  /** The structured rule, in words. */
  rule: string;
  select: (ctx: HubContext) => Tool[];
  /** Page-specific body: retired entries, change log or check list instead of only the directory. */
  view?: 'retired' | 'changes' | 'checks';
  /** Coverage breakdown shown above the directory. */
  breakdown?: 'openness' | 'protocols';
  related: string[];
  directoryQuery?: string;
}

function hasTag(tool: Tool, ...tags: string[]): boolean {
  return (tool.tags ?? []).some((tag) => tags.includes(tag));
}

export function cutoffDate(newest: string, days = RECENT_WINDOW_DAYS): string {
  const d = new Date(newest + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

const byNewest = (a: Tool, b: Tool) =>
  addedDate(b).localeCompare(addedDate(a)) || a.order - b.order || a.id.localeCompare(b.id, 'en');

/** Effective open-source answer: v2 `openness` wins, the legacy `openSource` flag is the fallback. */
function recordedOpen(tool: Tool): boolean {
  return isOpenSource(tool);
}

function opennessUnknown(tool: Tool): boolean {
  const kind = tool.openness?.kind;
  return tool.openSource === null && (!kind || kind === 'unknown');
}

/** Newest checked, changed or added date in the data. Hubs measure windows back from it, never from the clock. */
export function referenceDate(tools: Tool[], newest: string): string {
  let ref = newest;
  for (const tool of tools) {
    for (const d of [tool.lifecycle?.changedAt, tool.verification?.retrievedAt, tool.lastChecked]) {
      if (d && d > ref) ref = d;
    }
  }
  return ref;
}

/** Newest date the record was checked: lastChecked, verification or reviewed evidence. */
export function newestCheck(tool: Tool): string | null {
  let newest: string | null = tool.lastChecked ?? null;
  const consider = (d: string | undefined) => {
    if (d && (!newest || d > newest)) newest = d;
  };
  consider(tool.verification?.retrievedAt);
  for (const e of tool.evidence ?? []) if (e.status === 'reviewed') consider(e.retrievedAt);
  return newest;
}

/** Records whose newest recorded check is old for how volatile their data is. Never-checked records are not here. */
export function needsReview(tools: Tool[], today: string): Tool[] {
  return tools
    .filter((tool) => {
      const checked = newestCheck(tool);
      if (!checked) return false;
      const fresh = freshnessOf(checked, 'lifecycle', today);
      return fresh === 'needs-review' || fresh === 'stale';
    })
    .sort((a, b) => (newestCheck(a) ?? '').localeCompare(newestCheck(b) ?? ''));
}

export function isRetired(tool: Tool): boolean {
  return tool.status !== 'listed' || RETIRED_LIFECYCLE.includes(tool.lifecycle?.status ?? '');
}

const protocolKinds = (tool: Tool) => (tool.protocols ?? []).map((p) => p.kind);

export const hubs: Hub[] = [
  {
    slug: 'open-source',
    title: 'Open source AI tools (recorded)',
    short: 'Open source (recorded)',
    lead: 'Catalog entries whose record says the tool is open source under an open-source license.',
    intro: [
      'This hub lists every tool the catalog records as open source. It is a filter over recorded data, not a recommendation list, and the order is the catalog order rather than a ranking.',
      'Open source follows the OSI definition: an OSI-approved license. Source-available code (BSL, SSPL, Elastic) and open weights are different things and are not counted here. A model can publish weights under terms that restrict use, and a tool can ship open code while the model it calls is closed. Where a record carries an openness entry, the breakdown below shows each kind and license. Older entries only carry a yes/no flag.',
    ],
    covers: [
      'Whether the catalog records the tool as open source (openness.kind, or the legacy openSource flag).',
      'License, source link and self-hosting, for records that carry an openness entry.',
    ],
    gaps: [
      'License and source link for records that only carry the legacy yes/no flag.',
      'Open weights versus open code for those records.',
      'Operating systems and commercial-use terms unless the record states them with evidence.',
    ],
    neededFields:
      'openness: { kind, license (SPDX id), sourceUrl, selfHostable, commercialUseRestricted }',
    rule: 'openness.kind === "open-source", or (no openness kind and openSource === true)',
    select: ({ tools }) => tools.filter(recordedOpen),
    related: ['source-unknown', 'self-hosted', 'local-ai'],
    directoryQuery: 'openSource=true',
    breakdown: 'openness',
  },
  {
    slug: 'source-unknown',
    title: 'Open-source status not recorded',
    short: 'Source status unknown',
    lead: 'Tools where the catalog has no open-source answer yet. Unknown is not the same as closed.',
    intro: [
      'These entries have no open-source answer: openSource is null and no openness kind is recorded. That means nobody has recorded whether the tool is open source, not that it is closed. This is a to-do list for contributors as much as a discovery view.',
      'If you know the answer and can point to a public repository or license page, a correction through an issue or pull request is welcome.',
    ],
    covers: ['Which entries have no recorded open-source answer.'],
    gaps: ['Any claim about the actual license or source availability of these tools.'],
    neededFields: 'None. The field exists; the value is missing.',
    rule: 'openSource === null and openness.kind is absent or "unknown"',
    select: ({ tools }) => tools.filter(opennessUnknown),
    related: ['open-source', 'recent'],
    directoryQuery: '',
  },
  {
    slug: 'recent',
    title: 'Recently added tools',
    short: 'Recently added',
    lead: 'Tools added by the community in the last 60 days of catalog activity, newest first.',
    intro: [
      'Newly added entries, sorted by the date they entered the catalog. The window is measured back from the newest addition in the catalog, so the page does not change just because time passes.',
      'The initial README migration is excluded because every migrated entry shares one migration date. Only entries with a real addition date appear. Being new says nothing about quality, and a listing is not an endorsement.',
    ],
    covers: [
      'The date an entry was added (provenance.addedAt) for entries with a real addition date.',
    ],
    gaps: [
      'When a tool was last checked or edited. See the checked and changed hubs.',
      'Entries from the original README migration, which only have a bulk migration date.',
    ],
    neededFields: 'None. Additions use provenance.addedAt.',
    rule: 'provenance has a real addedAt (not legacy-readme-import) within 60 days of the newest addition',
    select: ({ tools, newest }) => {
      const since = cutoffDate(newest);
      return tools
        .filter((tool) => {
          const added = realAddedDate(tool);
          return added !== null && added >= since;
        })
        .sort(byNewest);
    },
    related: ['changed', 'checked', 'source-unknown'],
    directoryQuery: 'sort=newest',
  },
  {
    slug: 'checked',
    title: 'Checked tools and records that need review',
    short: 'Checked & needs review',
    lead: 'Entries with a recorded check: a source check, a check date or reviewed evidence. A recorded check is not an endorsement.',
    intro: [
      'A tool appears here when its record carries a source check (verification), a lastChecked date or reviewed evidence. The newest check is shown on each entry. A check says someone compared the record with a public source on that date. It does not mean the tool was tested or approved.',
      'Below the list, "needs review" collects entries whose newest check has aged past the review window for fast-changing data (90 days to needs review, 180 to stale). Entries that were never checked are not in that list; they are "not reviewed", which is different from "stale". The review queue on the health page covers them.',
    ],
    covers: [
      'verification, lastChecked and reviewed evidence dates, where recorded.',
      'The age of the newest check, derived from the dates. There is no score.',
    ],
    gaps: [
      'Which fields a lastChecked date covered. Only evidence entries say that.',
      'Candidate evidence from automated tools, which does not count until a person reviews it.',
    ],
    neededFields: 'verification, evidence (reviewed entries with sourceUrl and retrievedAt)',
    rule: 'verification, lastChecked or reviewed evidence is present; needs review: newest check older than 90 days',
    select: ({ tools }) =>
      tools
        .filter((tool) => newestCheck(tool) !== null)
        .sort((a, b) => (newestCheck(b) ?? '').localeCompare(newestCheck(a) ?? '')),
    related: ['recent', 'changed', 'retired'],
    view: 'checks',
  },
  {
    slug: 'changed',
    title: 'Recently changed tools',
    short: 'Recently changed',
    lead: 'Tools whose record carries a recorded change date, such as a rename, acquisition or new status.',
    intro: [
      'A change appears here only when the record carries a lifecycle.changedAt date. Without it any "recently changed" list would be a guess. Each entry links to the evidence for the change when the record has one. Edits to descriptions or links are in the per-tool change history instead.',
      'The window is 90 days, measured back from the newest date in the data.',
    ],
    covers: ['lifecycle.changedAt, with the status, note and source link where recorded.'],
    gaps: [
      'Edits that are not product changes. Those live in each tool page change history.',
      'What changed, unless the record has a lifecycle note.',
    ],
    neededFields: 'lifecycle: { status, changedAt, note, sourceUrl }',
    rule: 'lifecycle.changedAt within 90 days of the newest date in the data',
    select: ({ tools, newest }) => {
      const since = cutoffDate(referenceDate(tools, newest), CHANGED_WINDOW_DAYS);
      return tools
        .filter((tool) => (tool.lifecycle?.changedAt ?? '') >= since && tool.lifecycle?.changedAt)
        .sort((a, b) => (b.lifecycle?.changedAt ?? '').localeCompare(a.lifecycle?.changedAt ?? ''));
    },
    related: ['recent', 'checked', 'retired'],
    view: 'changes',
  },
  {
    slug: 'retired',
    title: 'Discontinued, deprecated and rebranded tools',
    short: 'Retired',
    lead: 'Entries that are deprecated, discontinued, acquired, merged or rebranded.',
    intro: [
      'This page collects entries that are no longer listed, plus listed entries whose lifecycle says the product moved on, so history is preserved instead of silently deleted. Where the record names a successor or previous names, they are shown, with the source for the change.',
      'Unlisted entries are shown by name only. The site never links visitors to them.',
    ],
    covers: [
      'Entries whose status is deprecated or discontinued.',
      'lifecycle status, change date, note, successor and source link where recorded.',
    ],
    gaps: ['Retirement dates and reasons when the record has no lifecycle entry.'],
    neededFields: 'lifecycle: { status, changedAt, sourceUrl, successorId, previousNames }',
    rule: 'status !== "listed", or lifecycle.status is deprecated, acquired, merged, rebranded or discontinued',
    select: ({ tools, retired }) => {
      const ids = new Set(retired.map((tool) => tool.id));
      return [...retired, ...tools.filter((tool) => isRetired(tool) && !ids.has(tool.id))];
    },
    related: ['changed', 'checked', 'recent'],
    view: 'retired',
  },
  {
    slug: 'agent-ready',
    title: 'Agent-ready tools (recorded interfaces)',
    short: 'Agent ready',
    lead: 'Tools with a recorded machine interface: MCP, Agent Skills, A2A, OpenAPI, WebMCP, REST or GraphQL APIs, or the api and cli tags.',
    intro: [
      'A tool appears here when its record lists at least one protocol, or carries the api or cli tag or interface. The record only ever lists support that someone found. A tool without an entry is "not recorded", never "unsupported", and the page never shows absence as a negative.',
      'Protocol support comes from the protocols field. Install and connect actions appear on a tool only when the record carries a command or URL for them, and each command is checked before it is shown.',
    ],
    covers: [
      'protocols: MCP server and client, MCP registry, Agent Skills, A2A, OpenAPI, WebMCP, REST and GraphQL.',
      'The api and cli tags and the interfaces field.',
    ],
    gaps: [
      'Whether any claimed interface was tested.',
      'Tools with no entry: their support is unknown, not absent.',
    ],
    neededFields:
      'protocols: array of { kind: mcp-server|mcp-client|mcp-registry|agent-skills|a2a|openapi|webmcp|rest-api|graphql-api, url, install }',
    rule: 'protocols is not empty, or tags include "api" or "cli", or interfaces include "api", "cli" or "sdk"',
    select: ({ tools }) =>
      tools.filter(
        (tool) =>
          protocolKinds(tool).length > 0 ||
          hasTag(tool, 'api', 'cli') ||
          (tool.interfaces ?? []).some((i) => ['api', 'cli', 'sdk'].includes(i)),
      ),
    related: ['self-hosted', 'open-source', 'local-ai'],
    directoryQuery: 'tags=api',
    breakdown: 'protocols',
  },
  {
    slug: 'self-hosted',
    title: 'Self-hosted tools (recorded)',
    short: 'Self-hosted',
    lead: 'Tools recorded as self-hostable. Open source alone does not imply this.',
    intro: [
      'A tool appears here when it carries the self-hosted tag, openness.selfHostable is true or deployment.selfHosted is true. An open-source tool is not automatically self-hostable, so the open-source hub is a separate list.',
    ],
    covers: [
      'The self-hosted tag, openness.selfHostable and deployment.selfHosted, where recorded.',
    ],
    gaps: [
      'Deployment method (Docker, Helm, binary).',
      'Hardware requirements.',
      'License terms unless openness is recorded.',
    ],
    neededFields: 'openness.selfHostable or deployment.selfHosted, with evidence',
    rule: 'tags include "self-hosted", or openness.selfHostable === true, or deployment.selfHosted === true',
    select: ({ tools }) =>
      tools.filter(
        (tool) =>
          hasTag(tool, 'self-hosted') ||
          tool.openness?.selfHostable === true ||
          tool.deployment?.selfHosted === true,
      ),
    related: ['open-source', 'local-ai', 'agent-ready'],
    directoryQuery: 'tags=self-hosted',
    breakdown: 'openness',
  },
  {
    slug: 'local-ai',
    title: 'Local and private AI (recorded)',
    short: 'Local & private',
    lead: 'Tools recorded as able to run on your own machine: local or offline tags, or a local deployment.',
    intro: [
      'A tool appears here when it carries the local or offline tag, or its deployment records local or local-first. "Private" is a claim about data handling that this page does not make: running locally says where code runs, not what a vendor collects. Check the tool\'s own privacy policy.',
    ],
    covers: [
      'The local and offline tags and deployment.local or deployment.localFirst, where recorded.',
    ],
    gaps: [
      'Data handling, telemetry or privacy policy.',
      'Supported hardware and model sizes.',
      'Model weights license unless openness is recorded.',
    ],
    neededFields: 'deployment: { local, localFirst }, platforms, openness (for weights)',
    rule: 'tags include "local" or "offline", or deployment.local === true, or deployment.localFirst === true',
    select: ({ tools }) =>
      tools.filter(
        (tool) =>
          hasTag(tool, 'local', 'offline') ||
          tool.deployment?.local === true ||
          tool.deployment?.localFirst === true,
      ),
    related: ['self-hosted', 'open-source', 'agent-ready'],
    directoryQuery: 'tags=local',
    breakdown: 'openness',
  },
];

export function hubBySlug(slug: string): Hub | undefined {
  return hubs.find((hub) => hub.slug === slug);
}

export function isHubIndexable(count: number): boolean {
  return count >= MIN_HUB_TOOLS;
}

/* ------------------------------ Start Here ------------------------------ */

export interface StartGoal {
  id: string;
  label: string;
  title: string;
  description: string;
  categories: string[];
  openSource?: boolean;
  /** 'guided' goals come from collections.ts; 'extra' goals are defined here. */
  origin: 'guided' | 'extra';
  related: string[];
}

const extraGoals: Array<Omit<StartGoal, 'origin' | 'related' | 'title'>> = [
  {
    id: 'learn-and-study',
    label: 'Study and learn',
    description: 'Tools in the Research & Education domain.',
    categories: ['research-and-education'],
  },
  {
    id: 'run-a-business',
    label: 'Marketing and business tasks',
    description: 'Tools in the Business & Marketing domain.',
    categories: ['business-and-marketing'],
  },
  {
    id: 'make-video',
    label: 'Make or edit video',
    description: 'Tools in the Video & Media domain.',
    categories: ['video-and-media'],
  },
  {
    id: 'make-audio',
    label: 'Make audio and music',
    description: 'Tools in the Audio & Music domain.',
    categories: ['audio-and-music'],
  },
  {
    id: 'build-without-code',
    label: 'Build without writing code',
    description: 'Tools in the No-Code/Low-Code AI domain.',
    categories: ['no-code-low-code-ai'],
  },
  {
    id: 'analyze-data',
    label: 'Analyze data',
    description: 'Tools in the Data Science & Analytics domain.',
    categories: ['data-science-and-analytics'],
  },
  {
    id: 'work-with-llms',
    label: 'Work with language models',
    description: 'Tools in the Large Language Models domain.',
    categories: ['large-language-models'],
  },
  {
    id: 'stay-productive',
    label: 'Organize work and time',
    description: 'Tools in the Productivity domain.',
    categories: ['productivity'],
  },
];

const guidedRelated: Record<string, string[]> = {
  'oss-stack': ['open-source', 'self-hosted', 'local-ai'],
  'code-faster': ['agent-ready', 'open-source'],
  'automate-ops': ['agent-ready', 'self-hosted'],
};

export interface GuidedGoalInput {
  id: string;
  label: string;
  description: string;
  category?: string;
  openSource?: boolean;
}

/** Goals come from collections.ts guidedGoals (passed in) plus the extra goals above. */
export function buildStartGoals(guided: GuidedGoalInput[]): StartGoal[] {
  return [
    ...guided.map((goal): StartGoal => ({
      id: goal.id,
      label: goal.label,
      title: goal.label,
      description: goal.description,
      categories: goal.category ? [goal.category] : [],
      openSource: goal.openSource,
      origin: 'guided',
      related: guidedRelated[goal.id] ?? ['recent', 'open-source'],
    })),
    ...extraGoals.map((goal): StartGoal => ({
      ...goal,
      title: goal.label,
      origin: 'extra',
      related: ['recent', 'open-source'],
    })),
  ];
}

export function goalBySlug(goals: StartGoal[], id: string): StartGoal | undefined {
  return goals.find((goal) => goal.id === id);
}

export function toolsForGoal(tools: Tool[], goal: StartGoal): Tool[] {
  return tools.filter(
    (tool) =>
      (goal.categories.length === 0 || goal.categories.includes(tool.category)) &&
      (goal.openSource === undefined || isOpenSource(tool) === goal.openSource),
  );
}

export function goalRule(goal: StartGoal): string {
  const parts: string[] = [];
  if (goal.categories.length) parts.push('category is ' + goal.categories.join(' or '));
  if (goal.openSource !== undefined) parts.push('openSource is ' + goal.openSource);
  return parts.join(' and ') || 'all listed tools';
}

export function goalDirectoryHref(prefix: string, goal: StartGoal): string {
  const params = new URLSearchParams();
  if (goal.categories.length) params.set('category', goal.categories.join(','));
  if (goal.openSource) params.set('openSource', 'true');
  return prefix + '/' + (params.size ? '?' + params.toString() : '') + '#directory';
}

/* ------------------------------ Breakdowns ------------------------------ */

export interface CountRow {
  key: string;
  count: number;
}

/** Counts of recorded values for a field among `tools`, most common first. Unrecorded records are not counted. */
function tally(values: Array<string | null | undefined>): CountRow[] {
  const counts = new Map<string, number>();
  for (const value of values) if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key, 'en'));
}

export interface OpennessBreakdown {
  total: number;
  /** Records with an openness entry whose kind is not "unknown". */
  recorded: number;
  kinds: CountRow[];
  licenses: CountRow[];
  /** Records where openness.selfHostable is true / false. Null is unknown and not counted. */
  selfHostable: { yes: number; no: number };
}

export function opennessBreakdown(tools: Tool[]): OpennessBreakdown {
  const known = tools.filter((t) => t.openness && t.openness.kind !== 'unknown');
  return {
    total: tools.length,
    recorded: known.length,
    kinds: tally(known.map((t) => t.openness?.kind)),
    licenses: tally(tools.map((t) => t.openness?.license)),
    selfHostable: {
      yes: tools.filter((t) => t.openness?.selfHostable === true).length,
      no: tools.filter((t) => t.openness?.selfHostable === false).length,
    },
  };
}

export interface ProtocolBreakdown {
  total: number;
  /** Per protocol: how many of the tools record support. All others are unknown, not unsupported. */
  rows: Array<{ kind: string; count: number; withInstall: number }>;
}

export function protocolBreakdown(tools: Tool[]): ProtocolBreakdown {
  const rows = new Map<string, { count: number; withInstall: number }>();
  for (const tool of tools) {
    for (const p of tool.protocols ?? []) {
      const row = rows.get(p.kind) ?? { count: 0, withInstall: 0 };
      row.count += 1;
      if (p.install) row.withInstall += 1;
      rows.set(p.kind, row);
    }
  }
  return {
    total: tools.length,
    rows: [...rows.entries()]
      .map(([kind, row]) => ({ kind, ...row }))
      .sort((a, b) => b.count - a.count || a.kind.localeCompare(b.kind, 'en')),
  };
}
