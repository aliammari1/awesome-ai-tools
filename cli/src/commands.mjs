import { findTools } from '../../src/lib/find-tools.ts';
import { CliError } from './catalog.mjs';
import { canPick, copySequence, interactivePick, openUrl } from './pick.mjs';
import { buildInstallActions } from '../../src/lib/install.ts';
import { NOTE, NOT_RECORDED, bold, clean, csvEscape, dim, show, table } from './format.mjs';

const byName = (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
const fields = [
  'id',
  'name',
  'url',
  'description',
  'category',
  'categoryName',
  'subcategory',
  'pricing',
  'openSource',
  'tags',
  'lastChecked',
  'metadataSourceUrl',
  'status',
  'addedDate',
  'entityType',
  'providerId',
  'openness',
  'lifecycle',
  'verification',
  'awesomePick',
  'capabilities',
  'protocols',
  'relationships',
];

const JSON_CSV_FIELDS = new Set([
  'openness',
  'lifecycle',
  'verification',
  'awesomePick',
  'protocols',
  'relationships',
]);

function parseLimit(raw, defaultValue = 0) {
  if (raw === undefined) return defaultValue;
  const n = Number(raw);
  if (!Number.isFinite(n) || !Number.isInteger(n) || n <= 0) {
    throw new CliError(`Invalid --limit "${raw}". Expected a positive integer.`);
  }
  return n;
}

function filterTools(catalog, values) {
  const category = values.category ? findCategory(catalog, values.category) : null;
  return catalog.tools.filter((t) => {
    if (category && t.category !== category) return false;
    if (values['open-source'] && t.openSource !== true) return false;
    if (values.pricing && t.pricing !== values.pricing) return false;
    if (values['exclude-legacy'] && t.legacyImport) return false;
    return true;
  });
}

const COLS = [
  { label: 'ID', get: (t) => t.id, max: 32 },
  { label: 'NAME', get: (t) => t.name, max: 28 },
  { label: 'CATEGORY', get: (t) => t.categoryName, max: 28 },
  { label: 'OPEN SOURCE', get: (t) => t.openSource, max: 12 },
  { label: 'PRICING', get: (t) => t.pricing, max: 13 },
];

function findTool(catalog, id) {
  const key = String(id ?? '').toLowerCase();
  if (!key) throw new CliError('Missing tool id.');
  const hit =
    catalog.tools.find((t) => t.id === key) ??
    catalog.tools.find((t) => t.name.toLowerCase() === key);
  if (!hit) throw new CliError(`No tool with id "${id}". Try: aitools search ${id}`);
  return hit;
}

function findCategory(catalog, value) {
  const key = value.toLowerCase();
  const cat = catalog.categories.find((c) => c.id === key || c.name.toLowerCase() === key);
  if (!cat) throw new CliError(`Unknown category "${value}". Run: aitools categories`);
  return cat.id;
}

function envelope(catalog, results, extra = {}) {
  return {
    note: NOTE,
    dataVersion: catalog.meta.dataVersion,
    source: catalog.meta.origin,
    count: results.length,
    ...extra,
    results,
  };
}

function listOutput(ctx, catalog, tools, extra) {
  if (ctx.json) return JSON.stringify(envelope(catalog, tools, extra), null, 2);
  if (!tools.length) return `No matching records.\n${NOTE}`;
  return [
    ...table(tools, COLS, { color: ctx.color }),
    '',
    `${tools.length} record(s). ${NOTE}`,
  ].join('\n');
}

export function search(ctx, catalog, { positionals, values }) {
  const limit = parseLimit(values.limit, 0);
  const tokens = positionals.join(' ').toLowerCase().split(/\s+/).filter(Boolean);
  let tools = filterTools(catalog, values).filter((t) => {
    const hay = [t.id, t.name, t.description, t.categoryName, t.subcategory?.name, ...t.tags]
      .join(' ')
      .toLowerCase();
    return tokens.every((tok) => hay.includes(tok));
  });
  tools = tools.sort(byName);
  const total = tools.length;
  if (limit > 0) tools = tools.slice(0, limit);
  return listOutput(ctx, catalog, tools, { total, query: tokens.join(' ') });
}

const MATCH_NOTE = {
  all: 'Every tool below meets the whole request.',
  partial: 'No tool meets the whole request. These meet the most of it.',
  none: 'Nothing in the request matched the catalog. Try other words, or: aitools search <words>',
};

export function find(ctx, catalog, { positionals, values }) {
  const request = positionals.join(' ').trim();
  if (!request)
    throw new CliError('Say what you need, e.g. aitools find "free tool to transcribe meetings"');
  const limit = parseLimit(values.limit, 20);
  const r = findTools(catalog, request);
  const tools = r.tools.slice(0, limit);
  const understood = r.understood.map((c) => c.label);
  if (ctx.json)
    return JSON.stringify(
      envelope(catalog, tools, {
        request,
        match: r.match,
        total: r.tools.length,
        understood: r.understood,
        ignored: r.ignored,
        notes: r.notes,
      }),
      null,
      2,
    );
  const lines = [
    `${bold('Understood:', ctx.color)} ${understood.length ? understood.join(' · ') : 'nothing'}`,
    ...r.ignored.map((i) => dim(`Not checked: “${i.phrase}”. ${i.reason}`, ctx.color)),
    ...r.notes.map((n) => dim(n, ctx.color)),
    MATCH_NOTE[r.match],
    '',
  ];
  if (!tools.length) return lines.join('\n') + NOTE;
  return [
    ...lines,
    ...table(tools, COLS, { color: ctx.color }),
    '',
    `${tools.length} of ${r.tools.length} record(s). Details: aitools show <id>. ${NOTE}`,
  ].join('\n');
}

export function showCmd(ctx, catalog, { positionals }) {
  const t = findTool(catalog, positionals[0]);
  const actions = installActionsFor(t);
  if (ctx.json)
    return JSON.stringify(
      { note: NOTE, dataVersion: catalog.meta.dataVersion, tool: t, installActions: actions },
      null,
      2,
    );
  const rows = [
    ['Name', t.name], ['ID', t.id], ['URL', t.url], ['Description', t.description],
    ['Category', t.categoryName], ['Subcategory', t.subcategory?.name], ['Open source', t.openSource],
    ['Pricing', t.pricing], ['Tags', t.tags], ['Status', t.status], ['Added', t.addedDate],
    ['Last checked', t.lastChecked], ['Metadata source', t.metadataSourceUrl],
    ['Entity type', t.entityType], ['Provider', t.providerId], ['Openness', opennessText(t.openness)],
    ['Protocols', (t.protocols ?? []).map((p) => p.kind)],
    ['Lifecycle', t.lifecycle?.status], ['Verified', verifiedText(t.verification)],
    ['Awesome Pick', t.awesomePick ? `${t.awesomePick.reviewedAt}: ${t.awesomePick.reason}` : null],
    ['Capabilities', t.capabilities], ['Provenance', t.provenance?.origin],
  ]; // prettier-ignore
  const body = rows.map(([k, v]) => `${bold(k.padEnd(16), ctx.color)}${show(v)}`);
  const rel = (t.relationships ?? []).map((r) => `${r.type} ${r.target}`);
  body.push(`${bold('Relationships'.padEnd(16), ctx.color)}${show(rel)}`);
  if (actions.length)
    body.push('', bold('Install and connect', ctx.color), ...actions.map(formatAction));
  return [...body, '', dim(NOTE, ctx.color)].join('\n');
}

function installActionsFor(t) {
  return buildInstallActions({
    id: t.id,
    name: t.name,
    openness: t.openness,
    protocols: t.protocols,
  });
}

const opennessText = (o) =>
  o
    ? [
        o.kind,
        o.license,
        o.selfHostable === true
          ? 'self-hostable'
          : o.selfHostable === false
            ? 'not self-hostable'
            : null,
      ]
        .filter(Boolean)
        .join(', ')
    : null;
const verifiedText = (v) =>
  v ? `yes, ${v.retrievedAt} by ${v.checkedBy}` : 'no verification recorded';

function formatAction(a) {
  const body = a.kind === 'link' ? a.href : (a.text ?? '');
  const lines = String(body).split('\n').map(clean);
  return [
    `  ${clean(a.label)}${a.note ? ` (${clean(a.note)})` : ''}`,
    ...lines.map((l) => `    ${l}`),
  ].join('\n');
}

/** Recorded run / install / connect actions for one tool. Empty means nothing is recorded. */
export function install(ctx, catalog, { positionals }) {
  const t = findTool(catalog, positionals[0]);
  const actions = installActionsFor(t);
  if (ctx.json) return JSON.stringify(envelope(catalog, actions, { id: t.id }), null, 2);
  if (!actions.length)
    return `No install or connect actions are recorded for ${clean(t.name)}. That does not mean it cannot be installed.\n${NOTE}`;
  return [
    `Recorded actions for ${clean(t.name)}`,
    ...actions.map(formatAction),
    '',
    `Derived only from recorded protocols and source URL. ${NOTE}`,
  ].join('\n');
}

export function categories(ctx, catalog) {
  const cats = catalog.categories;
  if (ctx.json) return JSON.stringify(envelope(catalog, cats), null, 2);
  const cols = [
    { label: 'ID', get: (c) => c.id, max: 34 },
    { label: 'NAME', get: (c) => c.name, max: 34 },
    { label: 'TOOLS', get: (c) => c.count, max: 6 },
  ];
  return [...table(cats, cols, { color: ctx.color }), '', NOTE].join('\n');
}

export function alternatives(ctx, catalog, { positionals }) {
  const t = findTool(catalog, positionals[0]);
  const peers = catalog.tools
    .filter((x) => x.category === t.category && x.id !== t.id)
    .sort(byName);
  const sameSub = (x) => t.subcategory && x.subcategory?.id === t.subcategory.id;
  const extra = {
    basis: `Same category (${t.categoryName}) only. Recorded facts, no similarity score.`,
    of: t.id,
  };
  if (ctx.json) {
    return JSON.stringify(
      envelope(
        catalog,
        peers.map((p) => ({ ...p, sameSubcategory: Boolean(sameSub(p)) })),
        extra,
      ),
      null,
      2,
    );
  }
  const cols = [
    ...COLS,
    { label: 'SAME SUBCATEGORY', get: (x) => (t.subcategory ? sameSub(x) : null), max: 16 },
  ];
  return [
    `${extra.basis}`,
    '',
    ...table(peers, cols, { color: ctx.color }),
    '',
    `${peers.length} record(s). ${NOTE}`,
  ].join('\n');
}

export function random(ctx, catalog, { values }, rng = Math.random) {
  const category = values.category ? findCategory(catalog, values.category) : null;
  const pool = catalog.tools.filter((t) => !category || t.category === category);
  if (!pool.length) throw new CliError('No tools to pick from.');
  const pick = pool[Math.floor(rng() * pool.length)];
  return showCmd(ctx, catalog, { positionals: [pick.id] });
}

export function recent(ctx, catalog, { values }) {
  const n = parseLimit(values.limit, 10);
  const tools = catalog.tools
    .filter((t) => !(values['exclude-legacy'] && t.legacyImport))
    .filter((t) => t.addedDate)
    .sort((a, b) => b.addedDate.localeCompare(a.addedDate) || byName(a, b))
    .slice(0, n);
  const cols = [...COLS, { label: 'ADDED', get: (t) => t.addedDate, max: 10 }];
  if (ctx.json) return JSON.stringify(envelope(catalog, tools), null, 2);
  return [
    ...table(tools, cols, { color: ctx.color }),
    '',
    `Newest additions by recorded date, not a quality signal. ${
      values['exclude-legacy']
        ? 'Legacy README-import records are excluded.'
        : 'Legacy README-import records are included; use --exclude-legacy to drop them.'
    } ${NOTE}`,
  ].join('\n');
}

export function compare(ctx, catalog, { positionals }) {
  if (positionals.length < 2) throw new CliError('compare needs at least two ids.');
  const tools = positionals.map((id) => findTool(catalog, id));
  if (ctx.json) return JSON.stringify(envelope(catalog, tools), null, 2);
  const rows = [
    ['Category', (t) => t.categoryName], ['Open source', (t) => t.openSource], ['Pricing', (t) => t.pricing],
    ['Tags', (t) => t.tags], ['Status', (t) => t.status], ['Last checked', (t) => t.lastChecked], ['URL', (t) => t.url],
    ['Entity type', (t) => t.entityType], ['Provider', (t) => t.providerId], ['Openness', (t) => opennessText(t.openness)],
    ['Lifecycle', (t) => t.lifecycle?.status], ['Verified', (t) => (t.verification ? `${t.verification.retrievedAt} (${t.verification.checkedBy})` : null)],
    ['Awesome Pick', (t) => (t.awesomePick ? `${t.awesomePick.reviewedAt}: ${t.awesomePick.reason}` : null)],
    ['Capabilities', (t) => t.capabilities],
    ['Protocols', (t) => (t.protocols?.length ? t.protocols.map((p) => p.kind) : null)],
    ['Relationships', (t) => (t.relationships?.length ? t.relationships.map((r) => `${r.type} ${r.target}`) : null)],
  ]; // prettier-ignore
  const cols = [
    { label: '', get: (r) => r[0], max: 14 },
    ...tools.map((t) => ({ label: t.name, get: (r) => r[1](t), max: 30 })),
  ];
  return [
    ...table(rows, cols, { color: ctx.color }),
    '',
    `${NOT_RECORDED} means unknown, not "no". ${NOTE}`,
  ].join('\n');
}

function csvCell(t, f) {
  if (f === 'subcategory') return t.subcategory?.id;
  const v = t[f];
  if (v === null || v === undefined) return '';
  if (JSON_CSV_FIELDS.has(f)) {
    if (Array.isArray(v) && v.length === 0) return '';
    return JSON.stringify(v);
  }
  return v;
}

export function exportCmd(ctx, catalog, { values }) {
  const format = values.format ?? (ctx.json ? 'json' : 'ndjson');
  const category = values.category ? findCategory(catalog, values.category) : null;
  const tools = catalog.tools.filter((t) => !category || t.category === category).sort(byName);
  if (format === 'json') return JSON.stringify(envelope(catalog, tools), null, 2);
  if (format === 'ndjson') return tools.map((t) => JSON.stringify(t)).join('\n');
  if (format === 'csv') {
    const rows = tools.map((t) => fields.map((f) => csvEscape(csvCell(t, f))).join(','));
    return [fields.join(','), ...rows].join('\r\n');
  }
  throw new CliError(`Unknown --format "${format}". Use json, ndjson or csv.`);
}

/**
 * Interactive fuzzy picker. Without a TTY on stdin and stdout (pipes, CI, --json) it falls back
 * to the same output as `search <query>`, so scripts keep working.
 */
export async function pick(ctx, catalog, args, io = {}) {
  const stdout = io.stdout ?? process.stdout;
  if (ctx.json || !canPick(io.stdin, stdout)) {
    if (!ctx.json)
      process.stderr.write(
        'aitools: pick needs an interactive terminal; showing search results.\n',
      );
    return search(ctx, catalog, args);
  }
  const filtered = filterTools(catalog, args.values ?? {});
  const chosen = await interactivePick(filtered, {
    stdin: io.stdin,
    stdout,
    color: ctx.color,
    query: args.positionals.join(' '),
  });
  if (!chosen) return null;
  const { tool, action } = chosen;
  if (action === 'open')
    return (await openUrl(tool.url))
      ? `Opening ${clean(tool.url)}`
      : `Could not open a browser. ${clean(tool.url)}`;
  if (action === 'copy') {
    stdout.write(copySequence(tool.url));
    return `${clean(tool.url)}\n(Sent to your clipboard if the terminal supports it.)`;
  }
  return showCmd(ctx, catalog, { positionals: [tool.id] });
}

export const COMMANDS = {
  find,
  pick,
  search,
  show: showCmd,
  install,
  categories,
  alternatives,
  random,
  recent,
  compare,
  export: exportCmd,
};
