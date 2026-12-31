/**
 * Stack builder: pure, deterministic helpers shared by the page and the browser script.
 *
 * Slots are derived from the catalog's recorded category and subcategory, never from invented
 * capability claims. A slot is "a recorded subcategory inside a goal". Facts shown for a chosen
 * tool come straight from the record; anything missing reads "Not recorded".
 */
import { pricingLabels } from './pricing.ts';
import { sanitizeTitle } from './share.ts';

export const NOT_RECORDED = 'Not recorded';
/** Slots shown before the user adds more. Large goals have many subcategories. */
export const DEFAULT_VISIBLE_SLOTS = 6;

/** The record fields the builder reads. Everything beyond the v1 core is optional. */
export interface BuilderTool {
  id: string;
  name: string;
  url: string;
  /** Category id. */
  c: string;
  /** Subcategory id, or null. */
  s: string | null;
  pricing?: keyof typeof pricingLabels;
  openSource?: boolean;
  license?: string;
  interfaces?: string[];
  platforms?: string[];
  deployment?: string[];
  protocols?: string[];
  verifiedAt?: string;
  lastChecked?: string;
}

export interface BuilderSlot {
  id: string;
  label: string;
  /** Category display name, shown when it adds context. */
  categoryName: string;
  toolIds: string[];
}

export interface BuilderGoal {
  id: string;
  label: string;
  description: string;
  /** The plain selection rule, for example "category is ai-agents". */
  rule: string;
  slots: BuilderSlot[];
}

export interface SlotSource {
  id: string;
  category: string;
  subcategory: { id: string; name: string } | null;
}

export const slotIdFor = (category: string, subcategoryId: string | null): string =>
  category + ':' + (subcategoryId ?? '_');

/**
 * Group goal-matched tools into slots by recorded subcategory. Tools with no recorded
 * subcategory share one slot named after their category. Largest slots first, then by label.
 */
export function slotsFor(
  matched: SlotSource[],
  categoryNames: Record<string, string>,
): BuilderSlot[] {
  const slots = new Map<string, BuilderSlot>();
  for (const tool of matched) {
    const id = slotIdFor(tool.category, tool.subcategory?.id ?? null);
    const categoryName = categoryNames[tool.category] ?? tool.category;
    let slot = slots.get(id);
    if (!slot) {
      slot = {
        id,
        label: tool.subcategory ? tool.subcategory.name : categoryName + ' (no subcategory)',
        categoryName,
        toolIds: [],
      };
      slots.set(id, slot);
    }
    slot.toolIds.push(tool.id);
  }
  return [...slots.values()].sort(
    (a, b) => b.toolIds.length - a.toolIds.length || a.label.localeCompare(b.label, 'en'),
  );
}

export interface Constraints {
  openSourceOnly: boolean;
  /** Empty string means any. */
  pricing: '' | keyof typeof pricingLabels;
}

export const NO_CONSTRAINTS: Constraints = { openSourceOnly: false, pricing: '' };

/** Deterministic filter. A tool with an unrecorded field never matches a constraint on it. */
export function passesConstraints(tool: BuilderTool, constraints: Constraints): boolean {
  if (constraints.openSourceOnly && tool.openSource !== true) return false;
  if (constraints.pricing && tool.pricing !== constraints.pricing) return false;
  return true;
}

export interface FactRow {
  label: string;
  value: (tool: BuilderTool) => string;
}

const list = (values: string[] | undefined): string =>
  values && values.length ? values.join(', ') : NOT_RECORDED;

/** Rows for the side-by-side view. Each reads one recorded field. */
export const factRows: FactRow[] = [
  { label: 'Pricing', value: (t) => (t.pricing ? pricingLabels[t.pricing] : NOT_RECORDED) },
  {
    label: 'Open source',
    value: (t) => (t.openSource === true ? 'Yes' : t.openSource === false ? 'No' : NOT_RECORDED),
  },
  { label: 'License', value: (t) => t.license ?? NOT_RECORDED },
  { label: 'Interfaces', value: (t) => list(t.interfaces) },
  { label: 'Platforms', value: (t) => list(t.platforms) },
  { label: 'Deployment', value: (t) => list(t.deployment) },
  { label: 'Protocols', value: (t) => list(t.protocols) },
  { label: 'Verified', value: (t) => t.verifiedAt ?? 'Not verified' },
  { label: 'Last checked', value: (t) => t.lastChecked ?? NOT_RECORDED },
];

/** Rows where every compared tool lacks data add nothing; the page may hide them on request. */
export function rowIsEmpty(row: FactRow, tools: BuilderTool[]): boolean {
  return tools.every((tool) => {
    const value = row.value(tool);
    return value === NOT_RECORDED || value === 'Not verified';
  });
}

export interface Pick {
  slotId: string;
  slotLabel: string;
  tool: BuilderTool;
}

const cell = (value: string) => value.replace(/\|/g, '\\|');

/** Why a tool is offered: the only claim made is the recorded subcategory. */
export function whyLine(slotLabel: string, categoryName: string): string {
  return 'Offered because the catalog records it under ' + slotLabel + ' in ' + categoryName + '.';
}

export function stackMarkdown(title: string, picks: Pick[], siteUrl: string): string {
  const lines = ['# ' + (sanitizeTitle(title) || 'AI stack'), ''];
  if (picks.length === 0) return lines.join('\n') + '\nNo tools chosen yet.\n';
  for (const pick of picks) {
    lines.push('- **' + pick.slotLabel + ':** [' + pick.tool.name + '](' + pick.tool.url + ')');
  }
  lines.push('', '| Fact | ' + picks.map((p) => cell(p.tool.name)).join(' | ') + ' |');
  lines.push('| --- | ' + picks.map(() => '---').join(' | ') + ' |');
  for (const row of factRows) {
    lines.push(
      '| ' + row.label + ' | ' + picks.map((p) => cell(row.value(p.tool))).join(' | ') + ' |',
    );
  }
  lines.push(
    '',
    'Facts are the values recorded in the open catalog; "' +
      NOT_RECORDED +
      '" means the catalog has no data, not that the answer is no. Source: ' +
      siteUrl,
    '',
  );
  return lines.join('\n');
}

export function stackJson(goalId: string, title: string, picks: Pick[]): string {
  return (
    JSON.stringify(
      {
        version: 1,
        name: sanitizeTitle(title) || 'AI stack',
        goal: goalId,
        slots: picks.map((p) => ({ slot: p.slotLabel, id: p.tool.id })),
      },
      null,
      2,
    ) + '\n'
  );
}
