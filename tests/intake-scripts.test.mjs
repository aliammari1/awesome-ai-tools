import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { diffCatalogs, diffFields, renderDiffMarkdown } from '../scripts/catalog-diff.mjs';
import {
  findDuplicates,
  normalizeName,
  normalizeUrl,
  registrableDomain,
} from '../scripts/find-duplicates.mjs';
import { code, loadToolDir } from '../scripts/intake-lib.mjs';
import {
  FORM_LABELS,
  buildRecord,
  checklistLabels,
  parseIssueBody,
  renderReport,
} from '../scripts/issue-to-record.mjs';
import {
  buildReport,
  detectProtocols,
  findMarketing,
  parseAffiliation,
  suggestCategory,
} from '../scripts/review-submission.mjs';

const tool = (over = {}) => ({
  name: 'Acme',
  url: 'https://acme.example.com/',
  description: 'Generates unit tests for Python code.',
  category: 'code-generation-and-development',
  subcategory: null,
  order: 9999,
  openSource: null,
  pricing: null,
  tags: [],
  lastChecked: null,
  metadataSourceUrl: null,
  status: 'listed',
  source: { kind: 'community', addedAt: '2026-11-01' },
  ...over,
});

function makeRoot(tools) {
  const root = mkdtempSync(join(tmpdir(), 'intake-'));
  mkdirSync(join(root, 'catalog', 'tools'), { recursive: true });
  for (const [id, value] of Object.entries(tools)) {
    writeFileSync(join(root, 'catalog', 'tools', `${id}.json`), JSON.stringify(value));
  }
  return root;
}

test('normalization helpers', () => {
  assert.equal(registrableDomain('app.example.co.uk'), 'example.co.uk');
  assert.equal(registrableDomain('www.example.com'), 'www.example.com'.slice(4));
  assert.equal(normalizeUrl('https://WWW.Example.com/Foo/?utm_source=x#top'), 'example.com/foo');
  assert.equal(normalizeName('Foo.io'), normalizeName('FOO AI'));
});

test('find-duplicates flags exact URL, similar names, and feature splitting', () => {
  const existing = [
    { id: 'acme', name: 'Acme', url: 'https://acme.com/' },
    { id: 'acme-two', name: 'Acme Two', url: 'https://acme.com/two' },
    { id: 'other', name: 'Other', url: 'https://other.io/' },
  ];
  const kinds = (candidate, config) =>
    findDuplicates({ candidates: [candidate], existing, config }).map((f) => f.kind);
  assert.ok(kinds({ id: 'x', name: 'X', url: 'http://www.acme.com' }).includes('duplicate-url'));
  assert.ok(kinds({ id: 'x', name: 'Other!', url: 'https://x.dev' }).includes('duplicate-name'));
  assert.ok(
    kinds({ id: 'x', name: 'Acme Chat', url: 'https://acme.com/chat' }).includes(
      'capability-vs-product',
    ),
  );
  assert.deepEqual(kinds({ id: 'x', name: 'Unrelated', url: 'https://unrelated.dev' }), []);
});

test('find-duplicates honours the allowlist and shared hosts', () => {
  const existing = [{ id: 'acme', name: 'Acme', url: 'https://acme.com/' }];
  const candidate = { id: 'acme-labs', name: 'Zeta', url: 'https://acme.com/zeta' };
  assert.ok(findDuplicates({ candidates: [candidate], existing }).length > 0);
  assert.equal(
    findDuplicates({
      candidates: [candidate],
      existing,
      config: { allowedPairs: [['acme', 'acme-labs']] },
    }).length,
    0,
  );
  assert.equal(
    findDuplicates({ candidates: [candidate], existing, config: { allowedDomains: ['acme.com'] } })
      .length,
    0,
  );
  const gh = [{ id: 'a', name: 'Alpha', url: 'https://github.com/o/alpha' }];
  const other = { id: 'b', name: 'Beta', url: 'https://github.com/p/beta' };
  assert.equal(
    findDuplicates({ candidates: [other], existing: gh, config: { sharedHosts: ['github.com'] } })
      .length,
    0,
  );
});

test('find-duplicates detects several candidates on one domain', () => {
  const candidates = [
    { id: 'a', name: 'Alpha', url: 'https://vendor.com/a' },
    { id: 'b', name: 'Beta', url: 'https://vendor.com/b' },
  ];
  const kinds = findDuplicates({ candidates, existing: [] }).map((f) => f.kind);
  assert.ok(kinds.some((kind) => kind.includes('same-domain')));
});

test('catalog-diff summarizes added, changed, and removed entries field by field', () => {
  const base = new Map([
    ['a', tool({ name: 'A', pricing: 'free' })],
    ['gone', tool({ name: 'Gone' })],
  ]);
  const head = new Map([
    ['a', tool({ name: 'A', pricing: 'paid', status: 'discontinued' })],
    ['new', tool({ name: 'New' })],
  ]);
  const md = renderDiffMarkdown(diffCatalogs(base, head), { readmeDrift: 'yes' });
  assert.match(md, /1 added, 1 changed, 1 removed/);
  assert.match(md, /`pricing` \(pricing\): `"?free"?`.*→.*paid/);
  assert.match(md, /status/);
  assert.match(md, /out of sync/);
  assert.match(renderDiffMarkdown(diffCatalogs(base, base)), /No `catalog\/tools/);
});

test('untrusted values cannot inject markdown, mentions, or html', () => {
  const rendered = code('@owner `x` <img src=x onerror=1>\n| a |');
  assert.ok(rendered.startsWith('`') && rendered.endsWith('`'));
  assert.ok(!rendered.slice(1, -1).includes('`'));
  assert.ok(!rendered.includes('\n'));
  assert.ok(code('a'.repeat(500)).length < 130);
});

test('review heuristics', () => {
  assert.ok(findMarketing('The best revolutionary AI assistant!').length >= 2);
  assert.deepEqual(findMarketing('Generates unit tests for Python code.'), []);
  assert.deepEqual(detectProtocols({ name: 'X MCP Server', description: 'Supports A2A.' }), [
    'MCP',
    'A2A',
  ]);
  assert.equal(parseAffiliation('').state, 'missing');
  assert.equal(parseAffiliation('Affiliation: none').state, 'disclosed');
  assert.equal(parseAffiliation('Affiliation: I am the founder').state, 'affiliated');
  assert.equal(
    suggestCategory({
      name: 'Tune',
      description: 'Music and audio generation with speech',
      category: 'productivity',
    }),
    'audio-and-music',
  );
});

test('buildReport reviews a PR from base and head directories', async () => {
  const base = makeRoot({ acme: tool() });
  const head = makeRoot({
    acme: tool(),
    fresh: tool({
      name: 'Fresh',
      url: 'https://fresh.dev/',
      description: 'The best tool ever!',
      pricing: 'free',
    }),
    dup: tool({ name: 'Dup', url: 'https://acme.example.com' }),
    broken: { name: 'Broken' },
  });
  try {
    const { markdown, summary } = await buildReport({
      baseRoot: base,
      headRoot: head,
      allowlistFile: join(head, 'none.json'),
      prBody: 'Affiliation: none',
      readmeDrift: 'no',
    });
    assert.equal(summary.catalogChanged, true);
    assert.equal(summary.reviewed, 3);
    assert.ok(summary.errors >= 2);
    assert.match(markdown, /^<!-- awesome-ai-tools:pr-report -->/);
    assert.match(markdown, /marketing language/);
    assert.match(markdown, /metadataSourceUrl/);
    assert.match(markdown, /Duplicate/);
    assert.match(markdown, /maintainer always makes the editorial decision/);
    assert.ok(markdown.length < 20000);
  } finally {
    rmSync(base, { recursive: true, force: true });
    rmSync(head, { recursive: true, force: true });
  }
});

test('buildReport is quiet when the catalog is unchanged', async () => {
  const root = makeRoot({ acme: tool() });
  try {
    const { summary } = await buildReport({
      baseRoot: root,
      headRoot: root,
      allowlistFile: join(root, 'x.json'),
    });
    assert.equal(summary.catalogChanged, false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('loadToolDir skips symlinks and reports them', async () => {
  const root = makeRoot({ ok: tool() });
  try {
    symlinkSync('/etc/hostname', join(root, 'catalog', 'tools', 'link.json'));
    const { tools, problems } = await loadToolDir(root);
    assert.deepEqual([...tools.keys()], ['ok']);
    assert.match(problems[0].message, /symlink/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

const issueBody = (over = {}) => {
  const fields = {
    'Tool name': 'Fresh Tool',
    'Official URL': 'https://fresh.dev/',
    Category: 'productivity',
    'Capabilities (optional)': 'api, cli',
    'One-sentence description': 'Schedules meetings from chat messages',
    'Why this is a distinct product': 'Different vendor and codebase.',
    'Pricing model (optional)': 'Unknown / Unsure',
    'Open source (optional)': 'Unknown / Unsure',
    'Source repository URL (optional)': '_No response_',
    'Pricing or license evidence URL (optional)': '_No response_',
    'Evidence last checked (optional)': '_No response_',
    'Affiliation disclosure': 'No affiliation with this tool or its vendor',
    'Affiliation details (optional)': '_No response_',
    'Quality checklist':
      '- [x] The tool is publicly reachable and not behind a private waitlist.\n- [x] The project appears actively maintained.\n- [x] I searched `catalog/tools/` and this URL and name are not already listed.\n- [x] The links contain no tracking or affiliate parameters.\n- [x] I understand that listing is editorial, not guaranteed, and carries no payment or ranking.',
    ...over,
  };
  return Object.entries(fields)
    .map(([k, v]) => `### ${k}\n\n${v}\n`)
    .join('\n');
};

test('issue-to-record builds a schema-valid record and keeps unknown metadata null', () => {
  const result = buildRecord(parseIssueBody(issueBody()), { existing: [], today: '2026-11-22' });
  assert.equal(result.ok, true, result.errors.join(';'));
  assert.equal(result.slug, 'fresh-tool');
  assert.equal(result.record.pricing, null);
  assert.equal(result.record.openSource, null);
  assert.equal(result.record.metadataSourceUrl, null);
  assert.deepEqual(result.record.tags, ['api', 'cli']);
  assert.equal(result.record.description.endsWith('.'), true);
  assert.deepEqual(result.record.source, { kind: 'community', addedAt: '2026-11-22' });
});

test('issue-to-record rejects tracking URLs, unchecked boxes, duplicates, and hidden affiliation', () => {
  const bad = (over, existing = []) =>
    buildRecord(parseIssueBody(issueBody(over)), { existing, categories: ['productivity'] });
  assert.equal(bad({ 'Official URL': 'https://fresh.dev/?utm_source=x' }).ok, false);
  // Every exact label present, one left unticked: rejected for the unticked box alone.
  const unticked = bad({
    'Quality checklist': checklistLabels
      .map((label, i) => `- [${i === 1 ? ' ' : 'x'}] ${label}`)
      .join('\n'),
  });
  assert.equal(unticked.ok, false);
  assert.equal(unticked.errors.length, 1, unticked.errors.join('; '));
  assert.match(unticked.errors[0], /checklist|tick|box/i);
  assert.equal(
    bad({ 'Affiliation disclosure': 'I work on, own, or am paid by this tool or its vendor' }).ok,
    false,
  );
  assert.equal(bad({}, [{ id: 'other', name: 'Other', url: 'https://fresh.dev' }]).ok, false);
  assert.equal(bad({ Category: 'not-a-category' }).ok, false);
});

test('issue report never echoes raw untrusted markdown', () => {
  const result = buildRecord(parseIssueBody(issueBody({ 'Tool name': '@everyone <script>' })), {
    existing: [],
  });
  const report = renderReport({ ...result, ok: false, errors: ['@everyone [x](http://evil)'] });
  assert.match(report, /`@everyone \[x\]\(http:\/\/evil\)`/);
});

test('issue form labels stay in sync with FORM_LABELS and the catalog', () => {
  const form = readFileSync('.github/ISSUE_TEMPLATE/tool_addition.yml', 'utf8');
  // Field labels only: checkbox options are written `- label:` and are checked separately.
  const labels = [...form.matchAll(/^\s+label: (.+)$/gm)].map((match) =>
    match[1].trim().replace(/^'|'$/g, ''),
  );
  const options = [...form.matchAll(/^\s+- label: (.+)$/gm)].map((match) =>
    match[1].trim().replace(/^'|'$/g, ''),
  );
  assert.deepEqual(options, checklistLabels, 'Quality checklist options match checklistLabels');
  for (const label of Object.keys(FORM_LABELS))
    assert.ok(labels.includes(label), `form lacks "${label}"`);
  for (const label of labels) assert.ok(label in FORM_LABELS, `FORM_LABELS lacks "${label}"`);
  const categories = readFileSync('src/lib/tags.ts', 'utf8'); // tags checked below
  const tagKeys = [...categories.matchAll(/^\s+'?([a-z-]+)'?: '/gm)].map((m) => m[1]);
  for (const tag of tagKeys) assert.ok(form.includes(`- ${tag}\n`), `form lacks tag ${tag}`);
});

test('issue form category options match catalog/categories', async () => {
  const { readdirSync } = await import('node:fs');
  const ids = readdirSync('catalog/categories')
    .map((name) => name.replace(/\.json$/, ''))
    .sort();
  const form = readFileSync('.github/ISSUE_TEMPLATE/tool_addition.yml', 'utf8');
  const block = form.split('id: category')[1].split('validations:')[0];
  const options = [...block.matchAll(/^\s+- ([a-z0-9-]+)$/gm)].map((m) => m[1]).sort();
  assert.deepEqual(options, ids);
});

test('invalid replacements are reported separately from removals', async () => {
  const base = makeRoot({ acme: tool() });
  const head = makeRoot({ acme: null });
  try {
    const { markdown, summary } = await buildReport({
      baseRoot: base,
      headRoot: head,
      allowlistFile: join(head, 'none.json'),
    });
    assert.equal(summary.errors, 1);
    assert.match(markdown, /Expected a JSON object/);
    assert.doesNotMatch(markdown, /1 removed/);
  } finally {
    for (const root of [base, head]) rmSync(root, { recursive: true, force: true });
  }
});
test('provenance is highlighted and reordering fields is ignored', () => {
  const base = new Map([['a', { name: 'A', provenance: { origin: 'legacy' } }]]);
  const head = new Map([['a', { provenance: { origin: 'legacy' }, name: 'A' }]]);
  assert.equal(diffCatalogs(base, head).changed.length, 0);
  head.get('a').provenance.origin = 'community-submission';
  assert.match(
    renderDiffMarkdown(diffCatalogs(base, head)),
    /Provenance or evidence fields changed/,
  );
});

test('catalog diff ignores key order and unknown --readme-drift values', () => {
  const a = { provenance: { origin: 'community-submission', addedAt: '2026-01-01' } };
  const b = { provenance: { addedAt: '2026-01-01', origin: 'community-submission' } };
  assert.deepEqual(diffFields(a, b), []);
  const md = renderDiffMarkdown(diffCatalogs(new Map(), new Map()), { readmeDrift: 'constructor' });
  assert.match(md, /README sync was not checked\./);
  assert.doesNotMatch(md, /function/);
});
