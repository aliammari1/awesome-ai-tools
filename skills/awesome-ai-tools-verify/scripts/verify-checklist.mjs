#!/usr/bin/env node
// verify-checklist.mjs - for one catalog record, print what is recorded, what is not, and which
// primary source settles each field. Read-only: it checks nothing on the web
// and writes nothing. The person (or agent) doing the check fills in the findings.
//
// Usage: node verify-checklist.mjs <id-or-name> [--file catalog.json] [--today YYYY-MM-DD] [--format md|json]

let hub;
try {
  hub = await import('../../awesome-ai-tools/scripts/catalog-query.mjs');
} catch {
  console.error(
    'error: this script needs the hub skill installed next to it (../awesome-ai-tools/scripts/catalog-query.mjs).',
  );
  process.exit(2);
}
const { loadCatalog, parseArgs, findOne, subName, show, originOf, addedOf, NR } = hub;

const argv = process.argv.slice(2);
const name = argv[0] && !argv[0].startsWith('--') ? argv.shift() : null;
const o = parseArgs(argv);
if (!name || o.help) {
  console.log(
    'Usage: node verify-checklist.mjs <id-or-name> [--file catalog.json] [--today YYYY-MM-DD] [--format md|json]',
  );
  process.exit(o.help ? 0 : 1);
}
if (o.format !== undefined && o.format !== 'md' && o.format !== 'json') {
  console.error(`error: --format must be md or json (got "${o.format}").`);
  process.exit(1);
}
const isDay = (v) => {
  const d = new Date(`${v}T00:00:00Z`);
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && d.toISOString().startsWith(v)
  );
};
if (o.today !== undefined && !isDay(o.today)) {
  console.error(`error: --today must be a real date as YYYY-MM-DD (got "${o.today}").`);
  process.exit(1);
}
const { payload, tools, warnings } = await loadCatalog(o);
for (const w of warnings) console.error(`warning: ${w}`);
const t = findOne(tools, name);
if (!t) {
  console.error(
    `No catalog record for "${name}". Nothing to verify; if the tool should be listed, use the "Tool Addition Request" issue form.`,
  );
  process.exit(3);
}

const today = o.today || new Date().toISOString().slice(0, 10);
const days = t.lastChecked
  ? Math.floor((Date.parse(today) - Date.parse(t.lastChecked)) / 86400000)
  : null;

const fields = [
  [
    'Official URL (url)',
    t.url,
    'The URL loads over HTTPS and describes this tool. A parked page or a redirect to another product fails.',
  ],
  [
    'Pricing (pricing)',
    t.pricing,
    "The vendor's own pricing page. Review sites and affiliate pages do not count. Free, freemium, paid or contact-sales; write 'could not determine' if no public pricing.",
  ],
  [
    'Open source (openSource)',
    t.openSource,
    'A licence file in the official repository. A README badge, source-available or open weights alone is not open source.',
  ],
  [
    'Openness (openness)',
    t.openness ? JSON.stringify(t.openness) : null,
    'Official repository licence file, source URL, and documented self-hosting/commercial terms.',
  ],
  [
    'Deployment (deployment)',
    t.deployment ? JSON.stringify(t.deployment) : null,
    'Official docs stating cloud, local, self-hosted, on-prem, or local-first availability.',
  ],
  [
    'Pricing detail (pricingDetail)',
    t.pricingDetail ? JSON.stringify(t.pricingDetail) : null,
    'Vendor pricing page confirming billing models, free tier, starting price, and pricing URL.',
  ],
  [
    'Lifecycle (lifecycle)',
    t.lifecycle ? JSON.stringify(t.lifecycle) : null,
    'Official announcement, changelog, or status page confirming active, beta, deprecated, acquired, rebranded, or discontinued status.',
  ],
  [
    'Privacy (privacy)',
    t.privacy ? JSON.stringify(t.privacy) : null,
    'Official privacy policy or security docs with quoted statement, policy URL, and retrieval date.',
  ],
  [
    'Model compatibility (modelCompatibility)',
    t.modelCompatibility ? JSON.stringify(t.modelCompatibility) : null,
    'Official docs confirming BYOK, BYOM, OpenAI-compatible endpoints, local models, or supported providers.',
  ],
  [
    'Verification (verification)',
    t.verification ? JSON.stringify(t.verification) : null,
    'Record of who verified which fields against which primary source URL and date.',
  ],
  [
    'Protocols (protocols)',
    t.protocols?.length ? JSON.stringify(t.protocols) : null,
    'Vendor docs or the repository. Marketing claims with no docs do not count.',
  ],
  [
    'Category / subcategory',
    `${t.categoryName || t.category} / ${subName(t) ?? NR}`,
    'Judgement against the category definitions; vendor preference is not a source.',
  ],
  [
    'Still offered (status)',
    t.status,
    'Not shut down, renamed or acquired. A rename or new URL goes through the update form.',
  ],
  [
    'Evidence link (metadataSourceUrl)',
    t.metadataSourceUrl,
    'One official page that supports the values above.',
  ],
];

const origin = originOf(t);
const added = addedOf(t);
const stale =
  days === null ? 'no check date recorded' : `${days} days since lastChecked ${t.lastChecked}`;
const rows = fields.map(([f, v, how]) => ({
  field: f,
  recorded: v === null || v === undefined ? null : v,
  how,
}));

if (o.format === 'json') {
  console.log(
    JSON.stringify(
      {
        id: t.id,
        name: t.name,
        recordPath: `catalog/tools/${t.id}.json`,
        dataVersion: payload.dataVersion ?? payload.updatedAt ?? null,
        freshness: stale,
        origin,
        added,
        fields: rows,
      },
      null,
      2,
    ),
  );
} else {
  console.log(`# Verify: ${t.name} (\`${t.id}\`)\n`);
  console.log(
    `Record: catalog/tools/${t.id}.json. Origin: ${show(origin)}${added ? ` (added ${added})` : ''}. Freshness: ${stale}.`,
  );
  if (origin === 'legacy-readme-import')
    console.log(
      'This record came from the one-off README import: no per-field evidence is attached to its values.',
    );
  console.log('\n| Field | Catalog says | How to verify |\n| --- | --- | --- |');
  for (const r of rows)
    console.log(
      `| ${r.field} | ${r.recorded === null ? NR : String(r.recorded).replace(/\|/g, '\\|')} | ${r.how} |`,
    );
  console.log(
    '\nRules: primary sources only, HTTPS, no tracking or affiliate parameters, write "could not determine" instead of guessing, record the day you actually looked, disclose any affiliation.',
  );
  console.log(
    'Next: fill assets/verification-report.md and file the "Help verify a record" form (a person submits it).',
  );
}
