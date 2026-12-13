#!/usr/bin/env node
// compare.mjs - side-by-side recorded facts for 2-6 catalog records, with a "Differs" column.
//
// Columns follow the order you list the tools (never sorted by any quality signal).
// Differs: "differs" two or more recorded values disagree; "same" all recorded and equal;
//          "unknown" the recorded values agree but at least one tool has none recorded;
//          "not recorded" nothing is recorded for any tool; "n/a" free text (not compared).
//
// Usage: node compare.mjs <id-or-name> <id-or-name> [...up to 6] [--file catalog.json] [--format table|json]
// Shares the loader (cache, --file, --offline, --refresh) with the hub skill's catalog-query.mjs.

let hub;
try {
  hub = await import('../../awesome-ai-tools/scripts/catalog-query.mjs');
} catch {
  console.error(
    'error: this script needs the hub skill installed next to it (../awesome-ai-tools/scripts/catalog-query.mjs).',
  );
  process.exit(2);
}
const { loadCatalog, parseArgs, findOne, subName, show, originOf, addedOf, NOTE, NR } = hub;

const argv = process.argv.slice(2);
const names = [];
const rest = [];
for (let i = 0; i < argv.length; i++) {
  if (argv[i].startsWith('--')) {
    rest.push(argv[i]);
    if (!['--offline', '--refresh', '--help'].includes(argv[i])) rest.push(argv[++i]);
  } else names.push(argv[i]);
}
const o = parseArgs(rest);
if (o.help || names.length < 2 || names.length > 6) {
  console.log(
    'Usage: node compare.mjs <id-or-name> <id-or-name> [... up to 6] [--file catalog.json] [--format table|json] [--offline] [--refresh]\n' +
      NOTE,
  );
  process.exit(o.help ? 0 : 1);
}

const { payload, tools, source, warnings } = await loadCatalog(o);
for (const w of warnings) console.error(`warning: ${w}`);

const found = names.map((n) => ({ asked: n, tool: findOne(tools, n) }));
const missing = found.filter((f) => !f.tool).map((f) => f.asked);
const picked = found.filter((f) => f.tool).map((f) => f.tool);

const rows = [
  ['Category', (t) => t.categoryName || t.category],
  ['Subcategory', (t) => subName(t)],
  ['Pricing', (t) => t.pricing],
  ['Open source', (t) => t.openSource],
  ['Tags', (t) => (t.tags?.length ? t.tags.join(', ') : null)],
  ['Entity type', (t) => t.entityType, 'optional'],
  ['Capabilities', (t) => (t.capabilities?.length ? t.capabilities.join(', ') : null), 'optional'],
  ['Status', (t) => t.status],
  ['Last checked', (t) => t.lastChecked],
  ['Metadata source', (t) => t.metadataSourceUrl],
  ['Added', addedOf],
  ['Record origin', originOf],
  ['Description', (t) => t.description, 'text'],
  ['Official link', (t) => t.url, 'text'],
];

function differs(vals, kind) {
  if (kind === 'text') return 'n/a';
  const rec = vals.filter((v) => v !== null && v !== undefined);
  if (!rec.length) return NR;
  const distinct = new Set(rec.map(String));
  if (distinct.size > 1) return 'differs';
  return rec.length === vals.length ? 'same' : 'unknown';
}

// Fields most records lack get a row only when a compared tool records them, as on the site.
const table = rows
  .map(([label, get, kind]) => {
    const vals = picked.map(get);
    return { label, kind, values: vals, differs: differs(vals, kind) };
  })
  .filter((r) => r.kind !== 'optional' || r.values.some((v) => v !== null && v !== undefined));

if (o.format === 'json') {
  console.log(
    JSON.stringify(
      {
        note: NOTE,
        source,
        dataVersion: payload.dataVersion ?? payload.updatedAt ?? null,
        notInCatalog: missing,
        tools: picked.map((t) => ({ id: t.id, name: t.name })),
        rows: table.map((r) => ({ field: r.label, values: r.values, differs: r.differs })),
      },
      null,
      2,
    ),
  );
} else {
  const esc = (s) => String(s).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
  const head = `| Field | ${picked.map((t) => `[${esc(t.name)}](${t.url})`).join(' | ')} | Differs |`;
  const sep = `| --- | ${picked.map(() => '---').join(' | ')} | --- |`;
  const body = table.map(
    (r) => `| ${r.label} | ${r.values.map((v) => esc(show(v))).join(' | ')} | ${r.differs} |`,
  );
  console.log([head, sep, ...body].join('\n'));
  if (missing.length)
    console.log(`\nNot in the catalog (no record, nothing to compare): ${missing.join(', ')}.`);
  console.log(
    `\nSource: ${source}${(payload.dataVersion ?? payload.updatedAt) ? ` (dataVersion ${payload.dataVersion ?? payload.updatedAt})` : ''}.`,
  );
  console.log(NOTE);
}
if (missing.length) process.exitCode = 3;
