// Build-time per-tool change history, derived from git history of catalog/tools/<id>.json.
// One `git log` pass is shared by every tool page (reusing readHistory from feeds.ts, which
// already skips bulk commits touching more than BULK_COMMIT_FILES records). Field-level diffs are
// read only for the tools being rendered, and commits that changed no field value (formatting
// only) are dropped. Never throws: without usable history it reports why and shows nothing.
import {
  changedFields,
  commitUrl,
  formatValue,
  readHistory,
  type FieldChange,
  type History,
} from './feeds';

export interface TimelineItem {
  sha: string;
  /** YYYY-MM-DD (UTC). */
  date: string;
  title: string;
  detail: string;
  commitUrl: string;
}

export interface ToolHistory {
  available: boolean;
  reason: string;
  items: TimelineItem[];
  /** True when older entries were cut by the cap. */
  truncated: boolean;
}

export const HISTORY_CAP = 12;

let cached: History | undefined;
const sharedHistory = () => (cached ??= readHistory());

const FIELD_TITLES: Record<string, string> = {
  pricing: 'Pricing changed',
  openSource: 'Open-source status changed',
  status: 'Status changed',
  name: 'Name changed',
  url: 'Official link changed',
  category: 'Domain changed',
  subcategory: 'Type changed',
  tags: 'Use-case tags changed',
  description: 'Description edited',
  lastChecked: 'Record re-checked',
  metadataSourceUrl: 'Metadata source changed',
};

const short = (value: unknown, max = 60): string => {
  const text = formatValue(value);
  return text.length > max ? text.slice(0, max - 1) + '…' : text;
};

function describe(changes: FieldChange[]): { title: string; detail: string } {
  // Lead with the most meaningful field, not with the routine check-date bump.
  const order = Object.keys(FIELD_TITLES);
  const sorted = [...changes].sort(
    (a, b) =>
      (order.includes(a.field) ? order.indexOf(a.field) : 99) -
      (order.includes(b.field) ? order.indexOf(b.field) : 99),
  );
  const lead = sorted[0];
  const title = FIELD_TITLES[lead.field] ?? `Field “${lead.field}” changed`;
  const detail = sorted
    .filter((c) => c.field !== 'description')
    .map((c) => `${c.field}: ${short(c.from)} → ${short(c.to)}`)
    .join('; ');
  return { title: sorted.length > 1 ? `${title} (+${sorted.length - 1} more)` : title, detail };
}

const cache = new Map<string, ToolHistory>();

export function toolHistory(id: string, addedOn: string): ToolHistory {
  const hit = cache.get(id);
  if (hit) return hit;
  const history = sharedHistory();
  let result: ToolHistory;
  if (!history.available) {
    result = { available: false, reason: history.reason, items: [], truncated: false };
  } else {
    const items: TimelineItem[] = [];
    const events = history.events
      .filter((e) => e.id === id)
      .sort((a, b) => b.date.localeCompare(a.date));
    for (const event of events) {
      const base = {
        sha: event.sha,
        date: event.date.slice(0, 10),
        commitUrl: commitUrl(event.sha),
      };
      if (event.status === 'A') {
        items.push({
          ...base,
          title: 'Added to the catalog',
          detail: `Record created (${addedOn}).`,
        });
      } else if (event.status === 'D') {
        items.push({ ...base, title: 'Record removed', detail: '' });
      } else {
        const changes = changedFields(process.cwd(), event);
        if (changes === null) items.push({ ...base, title: 'Record changed', detail: '' });
        else if (changes.length > 0) items.push({ ...base, ...describe(changes) });
        // changes.length === 0: formatting-only commit, deliberately not shown.
      }
    }
    result = {
      available: true,
      reason: '',
      items: items.slice(0, HISTORY_CAP),
      truncated: items.length > HISTORY_CAP,
    };
  }
  cache.set(id, result);
  return result;
}
