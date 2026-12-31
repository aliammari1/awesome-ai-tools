import assert from 'node:assert/strict';
import test from 'node:test';
import { checkCatalogRules, checkTaxonomies, SUPERLATIVES } from '../src/lib/catalog-rules.ts';
import { directoryQuery, matchTool, parseIntent, tokenize } from '../src/lib/find-intent.ts';
import {
  exportListCsv,
  exportListJson,
  exportListMarkdown,
  formatCompareMarkdown,
  parseImportedListJson,
  rowHasDifferences,
} from '../src/lib/workspace.ts';
import {
  factRows,
  NO_CONSTRAINTS,
  NOT_RECORDED,
  passesConstraints,
  rowIsEmpty,
  slotIdFor,
  slotsFor,
  stackJson,
  stackMarkdown,
  whyLine,
} from '../src/lib/builder.ts';

// --- catalog-rules.ts -------------------------------------------------------

test('catalog-rules: repo taxonomies are clean and cross-field rules catch violations', () => {
  assert.deepEqual(checkTaxonomies(), []);
  assert.equal(SUPERLATIVES.test('The best AI assistant'), true);
  assert.equal(SUPERLATIVES.test('Generates SQL queries from schema files.'), false);

  const valid = {
    id: 'alpha',
    url: 'https://alpha.example.com',
    category: 'ai-agents',
    status: 'listed',
    openSource: true,
    source: { kind: 'community', addedAt: '2026-01-01' },
    provenance: { origin: 'community-submission', addedAt: '2026-01-01' },
    openness: { kind: 'open-source', license: 'MIT', selfHostable: true },
    deployment: { selfHosted: true },
    evidence: [{ field: 'openness', method: 'manual', status: 'reviewed' }],
    verification: { scope: ['openness'] },
  };
  const ok = checkCatalogRules([valid]);
  assert.deepEqual(ok.errors, []);

  const broken = {
    id: 'beta',
    url: 'https://beta.example.com',
    category: 'ai-agents',
    status: 'archived',
    openSource: true,
    source: { kind: 'community', addedAt: '2026-01-01' },
    awesomePick: {
      reviewer: '@editor',
      reviewedAt: '2026-01-02',
      reason: 'A valid length editorial note.',
    },
    openness: { kind: 'proprietary', license: 'MIT', selfHostable: true },
    deployment: { selfHosted: false },
    lifecycle: { status: 'deprecated' },
    verification: { scope: ['pricing'] },
  };
  const res = checkCatalogRules([broken]);
  assert.ok(res.errors.some((e) => e.includes('awesomePick requires status "listed"')));
  assert.ok(
    res.errors.some((e) => e.includes('openSource is true but openness.kind is "proprietary"')),
  );
  assert.ok(res.errors.some((e) => e.includes('openness.license is set on a proprietary record')));
  assert.ok(
    res.errors.some((e) => e.includes('selfHostable conflicts with deployment.selfHosted')),
  );
  assert.ok(
    res.errors.some((e) => e.includes('lifecycle "deprecated" requires lifecycle.sourceUrl')),
  );
  assert.ok(res.errors.some((e) => e.includes('verification covers "pricing"')));
});

// --- find-intent.ts ---------------------------------------------------------

const SAMPLE_TAXONOMY = {
  categories: [
    { id: 'code-generation-and-development', name: 'Code Generation & Development' },
    { id: 'audio-and-music', name: 'Audio & Music' },
  ],
  subcategories: [
    {
      id: 'ai-coding-assistants',
      name: 'AI Coding Assistants',
      category: 'code-generation-and-development',
    },
  ],
  tags: [
    { id: 'local', label: 'Local', count: 12 },
    { id: 'offline', label: 'Offline', count: 0 },
  ],
  pricing: [
    { id: 'free', label: 'Free', count: 20 },
    { id: 'paid', label: 'Paid', count: 10 },
  ],
  total: 100,
  openSourceRecorded: 40,
};

test('privacy search only filters when the catalog has recorded claims', () => {
  for (const privacyRecorded of [undefined, 0, 1]) {
    const result = parseIntent('privacy', { ...SAMPLE_TAXONOMY, privacyRecorded });
    assert.equal(
      result.constraints.some((c) => c.kind === 'privacy'),
      privacyRecorded === 1,
    );
    assert.equal(result.ignored.length, privacyRecorded === 1 ? 0 : 1);
  }
});

test('find-intent: parses constraints, flags unsupported phrases, and matches records', () => {
  assert.deepEqual(tokenize('Café Assistants!'), ['cafe', 'assistant']);

  const parsed = parseIntent(
    'free open source coding assistant locally with MCP $20',
    SAMPLE_TAXONOMY,
  );
  const ids = parsed.constraints.map((c) => c.id);
  assert.ok(ids.includes('pricing:free'));
  assert.ok(ids.includes('openSource:true'));
  assert.ok(ids.includes('subcategory:ai-coding-assistants'));
  assert.ok(ids.includes('tag:local'));
  assert.ok(parsed.ignored.some((i) => i.phrase === 'mcp'));
  assert.ok(parsed.ignored.some((i) => i.phrase === '$20'));
  assert.ok(parsed.notes.length >= 2);

  const query = directoryQuery(parsed.constraints);
  assert.ok(query.includes('oss:yes'));
  assert.ok(query.includes('tag:local'));
  assert.ok(query.includes('type:ai-coding-assistants'));

  const matchingTool = {
    name: 'LocalCoder',
    description: 'Open source coding assistant.',
    category: 'code-generation-and-development',
    subcategory: 'ai-coding-assistants',
    pricing: 'free',
    tags: ['local'],
    openSource: 'true',
  };
  const m1 = matchTool(matchingTool, parsed.constraints);
  assert.equal(m1.full, true);

  const nonMatching = { ...matchingTool, openSource: 'false' };
  const m2 = matchTool(nonMatching, parsed.constraints);
  assert.equal(m2.full, false);
  assert.equal(m2.unmet[0].id, 'openSource:true');
});

// --- workspace.ts -----------------------------------------------------------

test('workspace: exports Markdown/CSV/JSON, parses imports, and formats comparisons', () => {
  const tools = [
    {
      id: 'tool-a',
      name: 'Tool A',
      url: 'https://a.example.com',
      description: 'Writes "clean", fast code.',
      category: 'code-generation-and-development',
      tags: ['cli', 'local'],
      note: 'Great for terminal use',
    },
  ];

  const md = exportListMarkdown('My Stack', tools);
  assert.ok(md.startsWith('# My Stack\n'));
  assert.ok(md.includes('[Tool A](https://a.example.com)'));
  assert.ok(md.includes('Tags: `cli`, `local`'));
  assert.ok(md.includes('Note: Great for terminal use'));

  const csv = exportListCsv(tools);
  assert.ok(csv.startsWith('id,name,url,category,description,tags,note\n'));
  assert.ok(csv.includes('"Writes ""clean"", fast code."'));

  const json = exportListJson('My Stack', tools, { 'tool-a': 'Note A' }, { 'tool-a': ['cli'] });
  const imported = parseImportedListJson(json, new Set(['tool-a']));
  assert.equal(imported?.name, 'My Stack');
  assert.deepEqual(imported?.ids, ['tool-a']);
  assert.deepEqual(imported?.notes, { 'tool-a': 'Note A' });
  assert.deepEqual(imported?.tags, { 'tool-a': ['cli'] });

  assert.deepEqual(parseImportedListJson('["tool-a", "unknown"]', new Set(['tool-a']))?.ids, [
    'tool-a',
  ]);
  assert.equal(parseImportedListJson('{bad json'), null);

  assert.equal(rowHasDifferences(['Yes', 'Yes']), false);
  assert.equal(rowHasDifferences(['Yes', 'No']), true);
  assert.equal(rowHasDifferences(['Only']), false);

  const cmp = formatCompareMarkdown(
    [
      { name: 'A', url: 'https://a.example.com' },
      { name: 'B', url: 'https://b.example.com' },
    ],
    [{ label: 'Pricing', values: ['Free | OSS', 'Paid'] }],
  );
  assert.ok(
    cmp.includes('| Attribute | [A](https://a.example.com) | [B](https://b.example.com) |'),
  );
  assert.ok(cmp.includes('Free \\| OSS'));
});

// --- builder.ts -------------------------------------------------------------

test('builder: groups slots, filters constraints, and renders stack exports', () => {
  assert.equal(slotIdFor('ai-agents', 'coding-agents'), 'ai-agents:coding-agents');
  assert.equal(slotIdFor('ai-agents', null), 'ai-agents:_');

  const slots = slotsFor(
    [
      {
        id: 't1',
        category: 'ai-agents',
        subcategory: { id: 'coding-agents', name: 'Coding Agents' },
      },
      {
        id: 't2',
        category: 'ai-agents',
        subcategory: { id: 'coding-agents', name: 'Coding Agents' },
      },
      { id: 't3', category: 'ai-agents', subcategory: null },
    ],
    { 'ai-agents': 'AI Agents' },
  );
  assert.equal(slots.length, 2);
  assert.equal(slots[0].id, 'ai-agents:coding-agents');
  assert.deepEqual(slots[0].toolIds, ['t1', 't2']);
  assert.equal(slots[1].label, 'AI Agents (no subcategory)');

  const ossFree = {
    id: 't1',
    name: 'AgentOne',
    url: 'https://agentone.example.com',
    c: 'ai-agents',
    s: 'coding-agents',
    pricing: 'free',
    openSource: true,
    license: 'Apache-2.0',
  };
  const unknownTool = {
    id: 't2',
    name: 'UnknownTwo',
    url: 'https://unknowntwo.example.com',
    c: 'ai-agents',
    s: null,
  };

  assert.equal(passesConstraints(ossFree, NO_CONSTRAINTS), true);
  assert.equal(passesConstraints(ossFree, { openSourceOnly: true, pricing: 'free' }), true);
  assert.equal(passesConstraints(unknownTool, { openSourceOnly: true, pricing: '' }), false);
  assert.equal(passesConstraints(unknownTool, { openSourceOnly: false, pricing: 'free' }), false);

  const licenseRow = factRows.find((r) => r.label === 'License');
  assert.equal(licenseRow.value(ossFree), 'Apache-2.0');
  assert.equal(licenseRow.value(unknownTool), NOT_RECORDED);
  assert.equal(rowIsEmpty(licenseRow, [unknownTool]), true);
  assert.equal(rowIsEmpty(licenseRow, [ossFree, unknownTool]), false);

  assert.equal(
    whyLine('Coding Agents', 'AI Agents'),
    'Offered because the catalog records it under Coding Agents in AI Agents.',
  );

  const picks = [{ slotId: 'ai-agents:coding-agents', slotLabel: 'Coding Agents', tool: ossFree }];
  const md = stackMarkdown('Dev Stack', picks, 'https://docs.aliammari.dev');
  assert.ok(md.includes('# Dev Stack'));
  assert.ok(md.includes('**Coding Agents:** [AgentOne](https://agentone.example.com)'));
  assert.ok(md.includes('| License | Apache-2.0 |'));

  const json = JSON.parse(stackJson('build-agents', 'Dev Stack', picks));
  assert.equal(json.goal, 'build-agents');
  assert.deepEqual(json.slots, [{ slot: 'Coding Agents', id: 't1' }]);
});

test('saved CSV protects notes with whitespace before a formula', () => {
  const csv = exportListCsv([
    {
      id: 'example',
      name: 'Example',
      url: 'https://example.org',
      category: 'coding',
      description: 'Tool',
      note: ' \t=1+1',
    },
  ]);
  assert.ok(csv.includes("' \t=1+1"));
});

test('hyphenated taxonomy aliases resolve using the same tokens as queries', async () => {
  const { createAliasExpander } = await import('../src/lib/taxonomy-search.ts');
  const expand = createAliasExpander({
    aliases: [['no-code', 'useCases:app-building']],
    labels: {},
  });
  assert.deepEqual(expand('no-code'), ['useCases:app-building']);
  assert.deepEqual(expand('no code'), ['useCases:app-building']);
});

test('editorial picks require a disclosure when a conflict is declared', async () => {
  const { validateEntries } = await import('../scripts/validate-editorial.mjs');
  const pick = {
    week: '2026-W47',
    toolId: 'aider',
    reviewer: 'reviewer',
    reason: 'A terminal interface for working with a repository.',
    conflictOfInterest: 'declared',
  };
  const ids = new Set(['aider']);
  assert.match(validateEntries([pick], ids).join(' '), /disclosure/);
  assert.deepEqual(validateEntries([{ ...pick, disclosure: 'I work on this tool.' }], ids), []);
});

test('remote connector URLs are only put in commands when safe as a single token', async () => {
  const { buildInstallActions } = await import('../src/lib/install.ts');
  const actions = (install) =>
    buildInstallActions({ id: 'demo', protocols: [{ kind: 'mcp-server', install }] });
  assert.ok(actions('https://example.org/mcp').some((a) => a.syntax === 'shell'));
  const url = 'https://example.org/mcp?team=one&project=two';
  assert.ok(actions(url).every((a) => a.syntax !== 'shell'));
  assert.ok(actions(url).some((a) => a.text === url));
});

test('MCP action labels distinguish execution from installation', async () => {
  const { buildInstallActions } = await import('../src/lib/install.ts');
  const action = (install) =>
    buildInstallActions({ id: 'demo', protocols: [{ kind: 'mcp-server', install }] })[0];
  for (const cmd of ['npm exec pkg', 'docker run -d img', 'ollama run model']) {
    assert.equal(action(cmd).id, 'run-mcp-server', cmd);
    assert.doesNotMatch(action(cmd).note, /in your terminal/);
  }
  for (const cmd of ['npm i pkg', 'docker pull img', 'ollama pull model']) {
    assert.equal(action(cmd).id, 'install-mcp-server', cmd);
  }
});

test('docker MCP servers get client configs only when run with -i', async () => {
  const { buildInstallActions } = await import('../src/lib/install.ts');
  const ids = (install) =>
    buildInstallActions({ id: 'demo', protocols: [{ kind: 'mcp-server', install }] }).map(
      (a) => a.id,
    );
  assert.ok(ids('docker run -i --rm ghcr.io/acme/mcp').includes('mcp-claude-code'));
  assert.ok(ids('docker run --rm -it ghcr.io/acme/mcp').includes('mcp-claude-code'));
  assert.ok(!ids('docker run --rm ghcr.io/acme/mcp').includes('mcp-claude-code'));
  assert.ok(!ids('docker pull ghcr.io/acme/mcp').includes('mcp-claude-code'));
});

test('docker stdio detection reads only the options before the image', async () => {
  const { dockerServesStdio } = await import('../src/lib/install.ts');
  const cases = {
    'docker run -i --rm img': true,
    'docker run -it img': true,
    'docker run --interactive=true img': true,
    'docker run --interactive=false img': false,
    'docker run --rm img -i': false,
    'docker run -e A=1 -i img': true,
    'docker run -e -i img': false,
    'docker run --name x --rm img --interactive': false,
    'docker run -- -i': false,
    'docker run --sig-proxy -i img': true,
    'docker run --disable-content-trust --interactive img': true,
    'docker run -iv /data:/data img': true,
    'docker run -ve /x img': false,
    'docker run -di img': false,
    'docker run -i --detach=1 img': false,
    'docker run -i --detach=TRUE img': false,
    'docker run -i=false img': false,
    'docker run -i=1 -d=0 img': true,
    'docker run -i --detach=invalid img': false,
    'docker run -i': false,
    'docker run -i --detach img': false,
    'docker run -i --detach=false img': true,
  };
  for (const [cmd, want] of Object.entries(cases)) {
    const tokens = cmd.split(' ');
    assert.equal(dockerServesStdio(tokens), want, cmd);
  }
});
