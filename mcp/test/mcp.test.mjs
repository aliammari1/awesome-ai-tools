import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { loadLocalCatalog, loadRemoteCatalog } from '../src/catalog.ts';
import * as h from '../src/handlers.ts';
import { isCalendarDate } from '../src/server.ts';

const root = fileURLToPath(new URL('../../', import.meta.url));
const catalog = loadLocalCatalog(root);
const fixture = {
  origin: 'fixture',
  categories: [{ id: 'c', name: 'C', description: 'd', order: 0 }],
  tools: [
    {
      id: 'a',
      name: 'Alpha',
      url: 'https://a.example.com/',
      description: 'Alpha writer',
      category: 'c',
      categoryName: 'C',
      subcategory: { id: 's', name: 'S' },
      pricing: null,
      openSource: null,
      tags: [],
      lastChecked: null,
      metadataSourceUrl: null,
      status: 'listed',
      sourceKind: 'community',
      addedDate: '2026-01-02',
      order: 0,
    },
    {
      id: 'b',
      name: 'Beta',
      url: 'https://b.example.com/',
      description: 'Beta writer',
      category: 'c',
      categoryName: 'C',
      subcategory: { id: 's', name: 'S' },
      pricing: 'free',
      openSource: true,
      tags: ['api', 'self-hosted'],
      lastChecked: '2026-02-01',
      metadataSourceUrl: 'https://b.example.com/about',
      status: 'listed',
      sourceKind: 'community',
      addedDate: '2026-03-01',
      order: 1,
    },
    {
      id: 'd',
      name: 'Dead',
      url: 'https://d.example.com/',
      description: 'Dead writer',
      category: 'c',
      categoryName: 'C',
      subcategory: null,
      pricing: null,
      openSource: null,
      tags: [],
      lastChecked: null,
      metadataSourceUrl: null,
      status: 'discontinued',
      sourceKind: 'community',
      addedDate: null,
      order: 2,
    },
  ],
};

test('unknown metadata is shown as "not recorded"', () => {
  const r = h.getTool(fixture, { id: 'a' });
  assert.equal(r.tool.pricing, 'not recorded');
  assert.equal(r.tool.openSource, 'not recorded');
  assert.equal(r.tool.evidence.lastChecked, 'not recorded');
  assert.match(r.notice, /not endorsements/);
});

test('inactive records are excluded from search', () => {
  assert.deepEqual(
    h
      .searchTools(fixture, { query: 'writer' })
      .tools.map((t) => t.id)
      .sort(),
    ['a', 'b'],
  );
});

test('alternatives share the subcategory and exclude the tool itself', () => {
  const r = h.findAlternatives(fixture, { id: 'Alpha' });
  assert.deepEqual(
    r.tools.map((t) => t.id),
    ['b'],
  );
});

test('compare reports unresolved ids and no winner', () => {
  const r = h.compareTools(fixture, { ids: ['a', 'b', 'nope'] });
  assert.deepEqual(r.unresolved, ['nope']);
  assert.equal(r.tools.length, 2);
  assert.match(r.note, /No winner/);
});

test('filters: open source and recent', () => {
  assert.deepEqual(
    h.searchTools(fixture, { open_source: true }).tools.map((t) => t.id),
    ['b'],
  );
  assert.deepEqual(
    h.getRecentChanges(fixture, { since: '2026-02-01' }).tools.map((t) => t.id),
    ['b'],
  );
});

test('find_tools reads a plain-language request and says what it could not check', () => {
  const r = h.findTools(fixture, { request: 'free open source writer for windows' });
  assert.equal(r.match, 'all');
  assert.deepEqual(
    r.tools.map((t) => t.id),
    ['b'],
  );
  assert.deepEqual(r.understood.map((c) => c.kind).sort(), ['openSource', 'pricing', 'text']);
  assert.ok(r.ignored.some((i) => /window/i.test(i.phrase)));
  assert.equal('tags' in r.tools[0], false, 'result lists use the compact summary');
});

test('find_tools falls back to the closest records when nothing meets every constraint', () => {
  const r = h.findTools(fixture, { request: 'paid writer' });
  assert.equal(r.match, 'partial');
  assert.deepEqual(r.tools.map((t) => t.id).sort(), ['a', 'b']);
  assert.equal(h.findTools(fixture, { request: 'zzzz' }).match, 'none');
});

test('build_ai_stack lists candidates per need without recommending', () => {
  const r = h.buildAiStack(fixture, { needs: ['writer', 'zzz'] });
  assert.equal(r.slots[0].total, 2);
  assert.equal(r.slots[1].total, 0);
  assert.match(r.basis, /does not choose/);
});

test('find_tools finds a coding assistant in the real catalog', () => {
  const r = h.findTools(catalog, { request: 'open source coding assistant' });
  assert.notEqual(r.match, 'none');
  assert.ok(r.tools.some((t) => t.id === 'aider'));
});

test('real catalog loads and has categories', () => {
  assert.ok(catalog.tools.length > 100);
  const cats = h.listCategories(catalog).categories;
  assert.ok(cats.length > 3);
  assert.equal(
    cats.reduce((n, c) => n + c.toolCount, 0),
    catalog.tools.filter((t) => t.status === 'listed').length,
  );
});

test('remote loader maps published static JSON and uses disk cache with stale fallback', async () => {
  const cacheDir = mkdtempSync(join(tmpdir(), 'mcp-cache-'));
  const env = { AAT_CACHE_DIR: cacheDir };
  let calls = 0;
  const fake = async (url, init) => {
    calls++;
    assert.ok(init?.signal, 'AbortSignal timeout should be passed');
    return {
      ok: true,
      json: async () =>
        String(url).endsWith('tools.json')
          ? {
              tools: [
                {
                  id: 'x',
                  name: 'X',
                  url: 'https://x.example.com/',
                  description: 'ten chars+',
                  category: 'c',
                  pricing: null,
                  openSource: null,
                  source: { kind: 'community', addedAt: '2026-01-01' },
                },
              ],
            }
          : { categories: [{ id: 'c', name: 'C', description: 'd' }] },
    };
  };
  const c = await loadRemoteCatalog('https://example.test', fake, env);
  assert.equal(c.tools[0].addedDate, '2026-01-01');
  assert.equal(c.tools[0].pricing, null);
  assert.ok(calls >= 1);

  // Second call hits fresh disk cache without network
  const cached = await loadRemoteCatalog(
    'https://example.test',
    async () => assert.fail('should not hit network when cache is fresh'),
    env,
  );
  assert.equal(cached.tools[0].id, 'x');
  assert.match(cached.origin, /^cache:/);

  // Refresh with failing network falls back to stale cache
  const stale = await loadRemoteCatalog(
    'https://example.test',
    async () => {
      throw new Error('offline');
    },
    { ...env, AAT_REFRESH: '1' },
  );
  assert.equal(stale.tools[0].id, 'x');
  assert.match(stale.origin, /stale cache/);
});

test('v2 records: install actions, compare fields, build_ai_stack pricing', () => {
  const v2Fixture = {
    origin: 'v2-fixture',
    categories: [{ id: 'code', name: 'Code', description: 'Code tools', order: 0 }],
    tools: [
      {
        id: 't1',
        name: 'Tool One',
        url: 'https://t1.example.com/',
        description: 'Code assistant with MCP',
        category: 'code',
        categoryName: 'Code',
        subcategory: { id: 'assistants', name: 'Assistants' },
        pricing: 'free',
        openSource: true,
        tags: [],
        lastChecked: '2026-04-01',
        metadataSourceUrl: 'https://t1.example.com/docs',
        status: 'listed',
        sourceKind: 'community',
        addedDate: '2026-04-01',
        order: 0,
        entityType: 'agent',
        providerId: 'prov',
        openness: {
          kind: 'open-source',
          license: 'MIT',
          sourceUrl: 'https://github.com/org/t1',
          selfHostable: true,
        },
        lifecycle: { status: 'active' },
        verification: {
          retrievedAt: '2026-04-01',
          checkedBy: 'human',
          sourceUrl: 'https://t1.example.com/',
        },
        awesomePick: null,
        provenance: { origin: 'community-submission', addedAt: '2026-04-01' },
        capabilities: ['code-generation'],
        relationships: [{ type: 'integrates-with', target: 't2' }],
        protocols: [
          { kind: 'mcp-server', install: 'npx -y @org/t1', url: 'https://t1.example.com/mcp' },
        ],
        deployment: { cloud: false, selfHosted: false },
        legacyImport: false,
      },
      {
        id: 't2',
        name: 'Tool Two',
        url: 'https://t2.example.com/',
        description: 'Code runtime self-hosted via deployment',
        category: 'code',
        categoryName: 'Code',
        subcategory: { id: 'assistants', name: 'Assistants' },
        pricing: 'paid',
        openSource: false,
        tags: [],
        lastChecked: null,
        metadataSourceUrl: null,
        status: 'listed',
        sourceKind: 'community',
        addedDate: '2026-04-02',
        order: 1,
        entityType: 'infrastructure',
        providerId: null,
        openness: { kind: 'proprietary', selfHostable: false },
        lifecycle: null,
        verification: null,
        awesomePick: null,
        provenance: null,
        capabilities: ['sandbox'],
        relationships: null,
        protocols: [{ kind: 'rest-api', url: 'https://t2.example.com/api' }],
        deployment: { selfHosted: true },
        legacyImport: false,
      },
    ],
  };

  // get_tool carries recorded install actions
  const inst = h.getTool(v2Fixture, { id: 't1' });
  assert.equal(inst.found, true);
  assert.ok(inst.installActions.some((a) => a.id === 'run-mcp-server'));
  assert.ok(inst.installActions.some((a) => a.id === 'mcp-claude-code'));
  assert.ok(inst.installActions.some((a) => a.id === 'source'));
  assert.equal(h.getTool(v2Fixture, { id: 'missing' }).found, false);

  // compareTools includes v2 fields
  const cmp = h.compareTools(v2Fixture, { ids: ['t1', 't2'] });
  const fieldNames = cmp.table.map((row) => row.field);
  for (const f of [
    'entityType',
    'openness',
    'lifecycle',
    'verification',
    'capabilities',
    'protocols',
    'deployment',
    'relationships',
  ]) {
    assert.ok(fieldNames.includes(f), `compareTools missing field ${f}`);
  }

  // buildAiStack applies the pricing filter to each need's matches
  const stack = h.buildAiStack(v2Fixture, { needs: ['code'], pricing: 'free' });
  assert.deepEqual(
    stack.slots[0].candidates.map((t) => t.id),
    ['t1'],
  );
});

test('stdio server lists 8 read-only tools, resources, prompts, and dynamic package version', async () => {
  const pkg = JSON.parse(
    readFileSync(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
  );
  const client = new Client({ name: 'test', version: '0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: [
      '--experimental-strip-types',
      fileURLToPath(new URL('../src/index.ts', import.meta.url)),
    ],
    env: { ...process.env, AAT_CATALOG_DIR: root },
    stderr: 'ignore',
  });
  await client.connect(transport);
  try {
    assert.equal(client.getServerVersion()?.version, pkg.version);

    const { tools } = await client.listTools();
    assert.deepEqual(tools.map((t) => t.name).sort(), [
      'build_ai_stack',
      'compare_tools',
      'find_alternatives',
      'find_tools',
      'get_recent_changes',
      'get_tool',
      'list_categories',
      'search_tools',
    ]);
    const found = await client.callTool({
      name: 'find_tools',
      arguments: { request: 'open source coding assistant', limit: 5 },
    });
    assert.ok(found.structuredContent.returned > 0);
    assert.ok(tools.every((t) => t.annotations?.readOnlyHint === true));
    const res = await client.callTool({
      name: 'search_tools',
      arguments: { query: 'image', limit: 3 },
    });
    assert.ok(res.structuredContent.returned <= 3);
    assert.match(res.structuredContent.notice, /not endorsements/);

    // Resources
    const { resources } = await client.listResources();
    const uris = resources.map((r) => r.uri);
    assert.ok(uris.includes('catalog://meta'));
    assert.ok(uris.includes('catalog://categories'));

    const { resourceTemplates } = await client.listResourceTemplates();
    assert.ok(resourceTemplates.some((t) => t.uriTemplate === 'catalog://tools/{id}'));

    const metaRes = await client.readResource({ uri: 'catalog://meta' });
    const metaJson = JSON.parse(metaRes.contents[0].text);
    assert.equal(metaJson.version, pkg.version);
    assert.ok(metaJson.totalTools > 100);

    const catsRes = await client.readResource({ uri: 'catalog://categories' });
    const catsJson = JSON.parse(catsRes.contents[0].text);
    assert.ok(catsJson.categories.length > 3);

    const firstId = catalog.tools.find((t) => t.status === 'listed').id;
    const toolRes = await client.readResource({ uri: `catalog://tools/${firstId}` });
    const toolJson = JSON.parse(toolRes.contents[0].text);
    assert.equal(toolJson.found, true);
    assert.equal(toolJson.tool.id, firstId);

    // Prompts
    const { prompts } = await client.listPrompts();
    const promptNames = prompts.map((p) => p.name);
    assert.ok(promptNames.includes('find-tool'));
    assert.ok(promptNames.includes('compare-tools'));
    assert.ok(promptNames.includes('find-alternatives'));
    assert.ok(promptNames.includes('verify-record'));

    const p1 = await client.getPrompt({ name: 'compare-tools', arguments: { ids: 'a,b' } });
    assert.match(p1.messages[0].content.text, /compare_tools/);

    const p2 = await client.getPrompt({
      name: 'find-alternatives',
      arguments: { id: firstId, criteria: 'open-source' },
    });
    assert.match(p2.messages[0].content.text, /find_alternatives/);

    const p3 = await client.getPrompt({ name: 'verify-record', arguments: { id: firstId } });
    assert.match(p3.messages[0].content.text, /get_tool/);
  } finally {
    await client.close();
  }
});

test('since dates must be real calendar days', () => {
  assert.equal(isCalendarDate('2026-02-28'), true);
  assert.equal(isCalendarDate('2024-02-29'), true);
  assert.equal(isCalendarDate('2026-02-30'), false);
  assert.equal(isCalendarDate('2026-13-01'), false);
});

test('a remote MCP URL with shell operators is never offered as a command', () => {
  const tool = (install) => ({
    origin: 'x',
    categories: [{ id: 'c', name: 'C', description: '', order: 0 }],
    tools: [
      {
        ...fixture.tools[0],
        id: 'r',
        protocols: [{ kind: 'mcp-server', install }],
      },
    ],
  });
  const safe = h.getTool(tool('https://mcp.example.com/mcp'), { id: 'r' }).installActions;
  assert.ok(safe.some((a) => a.syntax === 'shell' && a.text.includes('claude mcp add')));
  const unsafe = h.getTool(tool('https://mcp.example.com/mcp;rm'), { id: 'r' }).installActions;
  assert.equal(
    unsafe.some((a) => a.syntax === 'shell'),
    false,
  );
  const desktop = unsafe.find((a) => a.id === 'mcp-claude-desktop');
  assert.ok(desktop, 'the unsafe URL is still offered as a desktop config');
  assert.equal(desktop.kind, 'config');
  assert.ok(desktop.text.includes('https://mcp.example.com/mcp;rm'));
});
