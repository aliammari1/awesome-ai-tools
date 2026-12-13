import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CliError, loadCatalog } from '../src/catalog.mjs';
import { run } from '../src/cli.mjs';
import { pick } from '../src/commands.mjs';
import {
  canPick,
  copySequence,
  fuzzyFilter,
  fuzzyScore,
  initialState,
  openUrl,
  reduce,
  render,
} from '../src/pick.mjs';

const file = fileURLToPath(new URL('./fixtures/catalog.json', import.meta.url));
const exec = async (...args) => {
  const lines = [];
  await run([...args, '--file', file], { env: {}, out: (s) => lines.push(s) });
  return lines.join('\n');
};

test('human output strips terminal controls while JSON keeps recorded text', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-output-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const input = path.join(dir, 'catalog.json');
  const name = 'Demo\x1b[31m';
  await writeFile(input, JSON.stringify([{ id: 'demo', name, description: 'test\x9b31m' }]));
  const read = async (...args) => {
    let output;
    await run([...args, '--no-color', '--file', input], { out: (s) => (output = s) });
    return output;
  };
  for (const command of ['show', 'search', 'install']) {
    const text = await read(command, 'demo');
    assert.ok(text.includes('Demo'));
    assert.ok(!text.includes('\x1b') && !text.includes('\x9b'));
  }
  assert.equal(JSON.parse(await read('show', 'demo', '--json')).tool.name, name);
});

test('search is unranked, filters, and carries the note', async () => {
  const out = await exec('search', 'text');
  assert.match(out, /Alpha Writer/);
  assert.ok(out.indexOf('Alpha') < out.indexOf('Beta'));
  assert.doesNotMatch(out, /Gamma/);
  assert.match(out, /not endorsements/);
  assert.match(out, /unranked/i);
});

test('nulls render as "not recorded"', async () => {
  const out = await exec('show', 'beta');
  assert.match(out, /Open source\s+not recorded/);
  assert.match(out, /Pricing\s+not recorded/);
  assert.match(out, /Tags\s+not recorded/);
});

test('--open-source keeps only verified true', async () => {
  const data = JSON.parse(await exec('search', '--open-source', '--json'));
  assert.deepEqual(
    data.results.map((t) => t.id),
    ['alpha'],
  );
  assert.match(data.note, /not endorsements/);
  assert.equal(data.results[0].openSource, true);
});

test('--json keeps nulls as null', async () => {
  const data = JSON.parse(await exec('show', 'beta', '--json'));
  assert.equal(data.tool.openSource, null);
  assert.equal(data.tool.pricing, null);
});

test('category filter by id and unknown category errors', async () => {
  const data = JSON.parse(await exec('search', '--category', 'code', '--json'));
  assert.deepEqual(
    data.results.map((t) => t.id),
    ['gamma'],
  );
  await assert.rejects(exec('search', '--category', 'nope'), /Unknown category/);
});

test('categories lists counts', async () => {
  const data = JSON.parse(await exec('categories', '--json'));
  assert.deepEqual(
    data.results.map((c) => [c.id, c.count]),
    [
      ['writing', 2],
      ['code', 1],
    ],
  );
});

test('alternatives = same category, excludes self, no scores', async () => {
  const data = JSON.parse(await exec('alternatives', 'alpha', '--json'));
  assert.deepEqual(
    data.results.map((t) => t.id),
    ['beta'],
  );
  assert.ok(!('score' in data.results[0]));
  assert.match(data.basis, /Same category/);
});

test('compare, recent and random work', async () => {
  assert.match(await exec('compare', 'alpha', 'beta'), /not recorded/);
  const recent = JSON.parse(await exec('recent', '--json'));
  assert.equal(recent.results[0].id, 'alpha');
  assert.match(await exec('random', '--category', 'code'), /Gamma Coder/);
});

test('export csv escapes and keeps unknown empty', async () => {
  const csv = await exec('export', '--format', 'csv');
  const lines = csv.split('\r\n');
  assert.match(lines[0], /^id,name,url/);
  assert.ok(csv.includes('"Writes code, with ""quotes""."'));
  assert.equal((await exec('export', '--format', 'ndjson')).split('\n').length, 3);
});

test('unknown tool and command give errors', async () => {
  await assert.rejects(exec('show', 'zzz'), /No tool/);
  await assert.rejects(exec('bogus'), /Unknown command/);
});

test('offline cache and network fallback', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-'));
  const env = { AITOOLS_CACHE_DIR: dir };
  await assert.rejects(loadCatalog({ offline: true }, env), /No cached/);
  const body = await (await import('node:fs/promises')).readFile(file, 'utf8');
  const fetchOk = async () => ({ ok: true, text: async () => body });
  const first = await loadCatalog({}, env, fetchOk);
  assert.equal(first.tools.length, 3);
  const offline = await loadCatalog({ offline: true }, env, async () => assert.fail('no network'));
  assert.equal(offline.tools.length, 3);
  const fetchBad = async () => {
    throw new Error('down');
  };
  const stale = await loadCatalog({ refresh: true }, env, fetchBad);
  assert.match(stale.meta.origin, /stale/);
  await writeFile(path.join(dir, 'x'), '');
});

test('--version reads dynamically from cli/package.json', async () => {
  const pkg = JSON.parse(
    await readFile(fileURLToPath(new URL('../package.json', import.meta.url)), 'utf8'),
  );
  const lines = [];
  await run(['--version'], { env: {}, out: (s) => lines.push(s) });
  assert.equal(lines.join('\n'), pkg.version);
});

test('URL-keyed cache prevents collisions between different URLs', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-url-'));
  const env = { AITOOLS_CACHE_DIR: dir };
  const makePayload = (id, name) =>
    JSON.stringify({
      dataVersion: id,
      categories: [{ id: 'c', name: 'C' }],
      tools: [{ id, name, url: `https://${id}.example`, description: 'desc', category: 'c' }],
    });
  const urlA = 'https://a.example/catalog.json';
  const urlB = 'https://b.example/catalog.json';
  const fetchImpl = async (u, init) => {
    assert.ok(init?.signal, 'AbortSignal timeout should be passed');
    return {
      ok: true,
      text: async () => (u === urlA ? makePayload('a', 'Tool A') : makePayload('b', 'Tool B')),
    };
  };
  await loadCatalog({ url: urlA }, env, fetchImpl);
  await loadCatalog({ url: urlB }, env, fetchImpl);

  const cachedA = await loadCatalog({ url: urlA, offline: true }, env, async () =>
    assert.fail('should read from cache'),
  );
  const cachedB = await loadCatalog({ url: urlB, offline: true }, env, async () =>
    assert.fail('should read from cache'),
  );
  assert.equal(cachedA.tools[0].id, 'a');
  assert.equal(cachedB.tools[0].id, 'b');
});

test('corrupt cache falls back to network; corrupt --file throws CliError', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-corrupt-'));
  const env = { AITOOLS_CACHE_DIR: dir };
  const url = 'https://corrupt.example/catalog.json';
  const key = createHash('sha256').update(url).digest('hex').slice(0, 16);
  await writeFile(path.join(dir, `catalog-${key}.json`), '{not valid json');

  const body = await readFile(file, 'utf8');
  const recovered = await loadCatalog({ url }, env, async () => ({
    ok: true,
    text: async () => body,
  }));
  assert.equal(recovered.tools.length, 3);
  assert.equal(recovered.meta.origin, url);

  const badFile = path.join(dir, 'bad.json');
  await writeFile(badFile, '{broken');
  await assert.rejects(
    loadCatalog({ file: badFile }, env),
    (err) => err instanceof CliError && /Invalid JSON/.test(err.message),
  );
});

test('--limit validates positive integers in search and recent', async () => {
  const ok = JSON.parse(await exec('search', '--limit', '1', '--json'));
  assert.equal(ok.results.length, 1);
  for (const bad of ['abc', '0', '-5', '1.5']) {
    await assert.rejects(exec('search', `--limit=${bad}`), /Invalid --limit/);
    await assert.rejects(exec('recent', `--limit=${bad}`), /Invalid --limit/);
  }
});

test('v2 records: --exclude-legacy, install, export csv, and compare', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-v2-'));
  const v2File = path.join(dir, 'v2.json');
  const v2Payload = {
    dataVersion: 'v2-test',
    categories: [{ id: 'code', name: 'Code' }],
    tools: [
      {
        id: 'mcp-tool',
        name: 'MCP Tool',
        url: 'https://mcp.example',
        description: 'Agentic MCP server',
        category: 'code',
        pricing: 'free',
        openSource: true,
        tags: ['cli'],
        entityType: 'agent',
        providerId: 'acme',
        openness: {
          kind: 'open-source',
          license: 'MIT',
          sourceUrl: 'https://github.com/acme/mcp-tool',
          selfHostable: true,
        },
        lifecycle: { status: 'active' },
        verification: {
          retrievedAt: '2026-04-01',
          checkedBy: 'maintainer',
          sourceUrl: 'https://mcp.example',
        },
        awesomePick: { reviewer: 'alice', reviewedAt: '2026-04-02', reason: 'Solid MCP support' },
        capabilities: ['code-generation', 'mcp-host'],
        protocols: [
          { kind: 'mcp-server', install: 'npx -y @acme/mcp-tool', url: 'https://mcp.example/docs' },
        ],
        relationships: [{ type: 'integrates-with', target: 'legacy-tool' }],
        provenance: { origin: 'community-submission', addedAt: '2026-04-01' },
      },
      {
        id: 'legacy-tool',
        name: 'Legacy Tool',
        url: 'https://legacy.example',
        description: 'Old README import',
        category: 'code',
        pricing: null,
        openSource: null,
        tags: [],
        entityType: 'product',
        capabilities: ['autocomplete'],
        provenance: { origin: 'legacy-readme-import', importedAt: '2026-01-01' },
        source: { kind: 'readme-migration', migratedAt: '2026-01-01' },
      },
    ],
  };
  await writeFile(v2File, JSON.stringify(v2Payload));
  const execV2 = async (...args) => {
    const lines = [];
    await run([...args, '--file', v2File], { env: {}, out: (s) => lines.push(s) });
    return lines.join('\n');
  };

  const noLegacy = JSON.parse(await execV2('search', '--exclude-legacy', '--json'));
  assert.deepEqual(
    noLegacy.results.map((t) => t.id),
    ['mcp-tool'],
  );

  const recentNoLegacy = JSON.parse(await execV2('recent', '--exclude-legacy', '--json'));
  assert.deepEqual(
    recentNoLegacy.results.map((t) => t.id),
    ['mcp-tool'],
  );

  const inst = JSON.parse(await execV2('install', 'mcp-tool', '--json'));
  assert.equal(inst.id, 'mcp-tool');
  assert.ok(inst.results.some((a) => a.id === 'run-mcp-server'));
  assert.ok(inst.results.some((a) => a.id === 'mcp-claude-code'));
  assert.ok(inst.results.some((a) => a.id === 'source'));

  const instText = await execV2('install', 'mcp-tool');
  assert.match(instText, /Recorded actions for MCP Tool/);
  const instEmpty = await execV2('install', 'legacy-tool');
  assert.match(instEmpty, /No install or connect actions are recorded/);

  const cmp = await execV2('compare', 'mcp-tool', 'legacy-tool');
  assert.match(cmp, /Entity type/);
  assert.match(cmp, /Openness/);
  assert.match(cmp, /Capabilities/);
  assert.match(cmp, /Protocols/);
  assert.match(cmp, /Relationships/);

  const csv = await execV2('export', '--format', 'csv');
  const header = csv.split('\r\n')[0];
  for (const col of [
    'entityType',
    'providerId',
    'openness',
    'lifecycle',
    'verification',
    'awesomePick',
    'capabilities',
    'protocols',
    'relationships',
  ]) {
    assert.ok(header.split(',').includes(col), `CSV header missing ${col}`);
  }
  assert.ok(csv.includes('code-generation|mcp-host'));
  assert.ok(csv.includes('mcp-server'));
});

test('pick helpers: fuzzyScore, fuzzyFilter, reduce, render, copySequence, openUrl, and interactive filter passthrough', async () => {
  assert.ok(fuzzyScore('aw', 'Alpha Writer') > 0);
  assert.equal(fuzzyScore('zzz', 'Alpha Writer'), -1);

  const catalog = await loadCatalog({ file }, {});
  const filtered = fuzzyFilter(catalog.tools, 'gamma');
  assert.equal(filtered[0].id, 'gamma');

  let state = initialState(catalog.tools);
  assert.equal(state.matches.length, 3);
  state = reduce(state, { name: 'down' });
  assert.equal(state.index, 1);
  state = reduce(state, { name: 'up' });
  assert.equal(state.index, 0);
  state = reduce(state, { sequence: 'g' });
  assert.equal(state.query, 'g');
  assert.equal(state.matches[0].id, 'gamma');
  state = reduce(state, { name: 'backspace' });
  assert.equal(state.query, '');
  const lines = render(state, { color: false, columns: 80 });
  assert.ok(lines.some((l) => l.includes('Alpha Writer')));
  const cancelled = reduce(state, { name: 'escape' });
  assert.equal(cancelled.done, 'cancel');

  assert.ok(copySequence('https://alpha.example').startsWith('\u001b]52;c;'));
  assert.equal(await openUrl('javascript:alert(1)'), false);
  let spawned = null;
  const fakeSpawn = (event) => (cmd, args) => {
    spawned = [cmd, args];
    const child = new EventEmitter();
    child.unref = () => {};
    queueMicrotask(() => child.emit(event, event === 'error' ? new Error('ENOENT') : undefined));
    return child;
  };
  assert.equal(await openUrl('https://alpha.example', 'linux', fakeSpawn('spawn')), true);
  assert.deepEqual(spawned, ['xdg-open', ['https://alpha.example']]);
  assert.equal(await openUrl('https://a.example/?x=1&y=2', 'win32', fakeSpawn('spawn')), true);
  assert.deepEqual(spawned, [
    'rundll32',
    ['url.dll,FileProtocolHandler', 'https://a.example/?x=1&y=2'],
  ]);
  assert.equal(await openUrl('https://alpha.example', 'linux', fakeSpawn('error')), false);

  const evil = { ...state.matches[0], description: 'hi\u001b]52;c;ZXZpbA==\u0007 there' };
  const shown = render({ ...state, matches: [evil], index: 0 }, { columns: 200 }).join('\n');
  assert.ok(!shown.includes('\u001b') && !shown.includes('\u0007'));

  assert.equal(canPick({ isTTY: false }, { isTTY: true }), false);

  // Verify pick() applies CLI filters before passing tools to interactivePick()
  const fakeStdin = Object.assign(new EventEmitter(), {
    isTTY: true,
    setRawMode() {},
    resume() {},
    pause() {},
  });
  let rendered = '';
  const fakeStdout = {
    isTTY: true,
    columns: 80,
    write(s) {
      rendered += String(s);
    },
  };
  const pickPromise = pick(
    { json: false, color: false },
    catalog,
    { positionals: [], values: { category: 'code' } },
    { stdin: fakeStdin, stdout: fakeStdout },
  );
  // Press Enter to select the only filtered tool (gamma)
  fakeStdin.emit('keypress', '\r', { name: 'return' });
  const result = await pickPromise;
  assert.match(rendered, /1 of 1 records/);
  assert.match(result, /Gamma Coder/);
});

test('find reads a plain-language need and reports what it could not check', async () => {
  const data = JSON.parse(
    await exec('find', 'free', 'tool', 'that', 'drafts', 'on', 'windows', '--json'),
  );
  assert.equal(data.match, 'all');
  assert.deepEqual(
    data.results.map((t) => t.id),
    ['alpha'],
  );
  assert.ok(data.ignored.some((i) => /window/.test(i.phrase)));
  assert.match(data.note, /not endorsements/);

  const near = JSON.parse(await exec('find', 'paid', 'text', '--json'));
  assert.equal(near.match, 'partial');
  assert.deepEqual(near.results.map((t) => t.id).sort(), ['alpha', 'beta']);

  const text = await exec('find', 'free', 'drafts');
  assert.match(text, /Understood:/);
  assert.match(text, /Alpha Writer/);
  await assert.rejects(exec('find'), CliError);
});

test('csv export neutralises spreadsheet formulas', async () => {
  const { csvEscape } = await import('../src/format.mjs');
  assert.equal(csvEscape('=HYPERLINK("x")'), `"'=HYPERLINK(""x"")"`);
  assert.equal(csvEscape('@SUM(A1)'), "'@SUM(A1)");
  assert.equal(csvEscape('Plain text'), 'Plain text');
});

test('a cache in the wrong shape is refetched, and a failed cache write still returns data', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-cache-'));
  const url = 'https://example.test/catalog.json';
  const key = createHash('sha256').update(url).digest('hex').slice(0, 16);
  const { mkdir } = await import('node:fs/promises');
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, `catalog-${key}.json`), JSON.stringify({ nope: true }));
  const body = await readFile(file, 'utf8');
  const fetchOk = async () => ({ ok: true, text: async () => body });
  const fresh = await loadCatalog({ url }, { AITOOLS_CACHE_DIR: dir }, fetchOk);
  assert.equal(fresh.tools.length, 3);
  await assert.rejects(
    loadCatalog({ url, offline: true }, { AITOOLS_CACHE_DIR: path.join(dir, 'none') }, fetchOk),
    CliError,
  );
  const blocked = path.join(dir, 'file-not-dir');
  await writeFile(blocked, 'x');
  const noCache = await loadCatalog(
    { url },
    { AITOOLS_CACHE_DIR: path.join(blocked, 'sub') },
    fetchOk,
  );
  assert.equal(noCache.tools.length, 3);
});

test('install-only MCP commands are not presented as running the server; show lists provider and protocols', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aitools-inst-'));
  const f = path.join(dir, 'c.json');
  await writeFile(
    f,
    JSON.stringify({
      categories: [{ id: 'c', name: 'C' }],
      tools: [
        {
          id: 'pkg',
          name: 'Pkg',
          url: 'https://pkg.example',
          description: 'd',
          category: 'c',
          providerId: 'acme',
          openness: { kind: 'proprietary', selfHostable: false },
          protocols: [{ kind: 'mcp-server', install: 'npm install @acme/pkg' }],
        },
      ],
    }),
  );
  const lines = [];
  await run(['install', 'pkg', '--json', '--file', f], { env: {}, out: (s) => lines.push(s) });
  const ids = JSON.parse(lines.join('\n')).results.map((a) => a.id);
  assert.ok(ids.includes('install-mcp-server'));
  assert.ok(!ids.includes('run-mcp-server'));
  const out = [];
  await run(['show', 'pkg', '--file', f], { env: {}, out: (s) => out.push(s) });
  const text = out.join('\n');
  assert.match(text, /Provider\s+acme/);
  assert.match(text, /Protocols\s+mcp-server/);
  assert.match(text, /not self-hostable/);
});
