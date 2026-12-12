import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  cacheFileFor,
  loadCatalog,
  parseArgs,
  parseLimit,
  select,
  toTable,
} from '../awesome-ai-tools/scripts/catalog-query.mjs';
import { runAllEvals, validateEvalSpecs } from '../evals/run-evals.mjs';
import { validateSkill } from '../validate.mjs';

const skillsRoot = fileURLToPath(new URL('..', import.meta.url));

function runScript(relPath, args) {
  const script = path.join(skillsRoot, relPath);
  try {
    const stdout = execFileSync(process.execPath, [script, ...args], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return {
      status: err.status ?? 1,
      stdout: String(err.stdout ?? ''),
      stderr: String(err.stderr ?? ''),
    };
  }
}

test('validate.mjs passes on every skill in skills/', async () => {
  const names = [
    'awesome-ai-tools',
    'awesome-ai-tools-alternatives',
    'awesome-ai-tools-compare',
    'awesome-ai-tools-stack',
    'awesome-ai-tools-verify',
  ];
  for (const name of names) {
    const res = await validateSkill(path.join(skillsRoot, name));
    assert.deepEqual(res.errors, [], `unexpected errors in ${name}: ${res.errors.join('; ')}`);
  }
});

test('validate.mjs catches invalid frontmatter, name mismatch, and broken links', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'skill-val-'));
  const badSkill = path.join(dir, 'bad-skill');
  await mkdir(badSkill, { recursive: true });
  await writeFile(
    path.join(badSkill, 'SKILL.md'),
    `---\nname: wrong-name\ndescription: A <tag> description\nextra: nope\n---\n\nSee [missing](references/nope.md).\n`,
  );
  try {
    const res = await validateSkill(badSkill);
    assert.ok(res.errors.some((e) => /unknown frontmatter field "extra"/.test(e)));
    assert.ok(res.errors.some((e) => /must equal the directory name/.test(e)));
    assert.ok(res.errors.some((e) => /XML tags/.test(e)));
    assert.ok(res.errors.some((e) => /broken relative link/.test(e)));
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('catalog-query.mjs: URL-keyed cache, timeout signal, and --limit validation', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'skill-cache-'));
  try {
    const urlA = 'https://a.example/catalog.json';
    const urlB = 'https://b.example/catalog.json';
    assert.notEqual(cacheFileFor(dir, urlA), cacheFileFor(dir, urlB));

    const fetchImpl = async (u, init) => {
      assert.ok(init?.signal, 'AbortSignal timeout should be passed');
      const id = u === urlA ? 'tool-a' : 'tool-b';
      return {
        ok: true,
        json: async () => ({
          dataVersion: id,
          tools: [{ id, name: id, url: `https://${id}.example`, category: 'c' }],
        }),
      };
    };

    await loadCatalog({ url: urlA, 'cache-dir': dir }, fetchImpl);
    await loadCatalog({ url: urlB, 'cache-dir': dir }, fetchImpl);

    const fromA = await loadCatalog({ url: urlA, 'cache-dir': dir, offline: true }, async () =>
      assert.fail('should read cache A'),
    );
    const fromB = await loadCatalog({ url: urlB, 'cache-dir': dir, offline: true }, async () =>
      assert.fail('should read cache B'),
    );
    assert.equal(fromA.tools[0].id, 'tool-a');
    assert.equal(fromB.tools[0].id, 'tool-b');

    assert.equal(parseLimit(undefined), 25);
    assert.equal(parseLimit('0'), 0);
    assert.equal(parseLimit('10'), 10);
    for (const bad of ['abc', '-1', '1.5']) {
      assert.throws(() => parseLimit(bad), /Invalid --limit/);
    }
    assert.throws(() => parseArgs(['--limit']), /needs a value/);

    const sel = select(
      [
        {
          id: 'a',
          name: 'Alpha',
          url: 'https://a.example',
          category: 'c',
          openSource: true,
          pricing: null,
        },
        {
          id: 'b',
          name: 'Beta',
          url: 'https://b.example',
          category: 'c',
          openSource: null,
          pricing: 'free',
        },
      ],
      { 'open-source': 'true' },
    );
    assert.deepEqual(
      sel.rows.map((t) => t.id),
      ['a'],
    );
    assert.equal(sel.dropped.openSource, 1);
    assert.match(toTable(sel.rows), /not recorded/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('stack-slots.mjs validates --per-need, missing args, and passes --capability / --entity-type', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'skill-stack-'));
  const fixture = path.join(dir, 'catalog.json');
  await writeFile(
    fixture,
    JSON.stringify({
      dataVersion: 'test',
      tools: [
        {
          id: 'agent-1',
          name: 'Agent One',
          url: 'https://agent1.example',
          description: 'Coding agent',
          category: 'coding',
          subcategory: { id: 'agents', name: 'Agents' },
          entityType: 'agent',
          capabilities: ['code-generation'],
          openSource: true,
          pricing: 'free',
          status: 'listed',
        },
        {
          id: 'lib-1',
          name: 'Lib One',
          url: 'https://lib1.example',
          description: 'Coding library',
          category: 'coding',
          subcategory: { id: 'libs', name: 'Libraries' },
          entityType: 'library',
          capabilities: ['linting'],
          openSource: true,
          pricing: 'free',
          status: 'listed',
        },
      ],
    }),
  );

  try {
    const missingVal = runScript('awesome-ai-tools-stack/scripts/stack-slots.mjs', ['--need']);
    assert.equal(missingVal.status, 1);
    assert.match(missingVal.stderr, /--need needs a value/);

    const badPerNeed = runScript('awesome-ai-tools-stack/scripts/stack-slots.mjs', [
      '--need',
      'coding',
      '--per-need',
      '0',
      '--file',
      fixture,
    ]);
    assert.equal(badPerNeed.status, 1);
    assert.match(badPerNeed.stderr, /invalid --per-need/);

    const ok = runScript('awesome-ai-tools-stack/scripts/stack-slots.mjs', [
      '--need',
      'coding',
      '--capability',
      'code-generation',
      '--entity-type',
      'agent',
      '--file',
      fixture,
      '--format',
      'json',
    ]);
    assert.equal(ok.status, 0, ok.stderr);
    const data = JSON.parse(ok.stdout);
    assert.deepEqual(
      data.needs[0].candidates.map((c) => c.id),
      ['agent-1'],
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('verify-checklist.mjs includes v2/v2.1 fields in json and markdown output', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'skill-verify-'));
  const fixture = path.join(dir, 'catalog.json');
  await writeFile(
    fixture,
    JSON.stringify({
      dataVersion: 'test',
      tools: [
        {
          id: 'v2-tool',
          name: 'V2 Tool',
          url: 'https://v2.example',
          description: 'A v2 tool',
          category: 'code',
          openSource: true,
          pricing: 'freemium',
          status: 'listed',
          openness: { kind: 'open-source', license: 'Apache-2.0', selfHostable: true },
          deployment: { cloud: true, selfHosted: true },
          pricingDetail: { models: ['freemium'], freeTier: true },
          lifecycle: { status: 'active' },
          privacy: { policyUrl: 'https://v2.example/privacy', claims: [] },
          modelCompatibility: { byok: true, localModels: false },
          verification: {
            sourceUrl: 'https://v2.example',
            retrievedAt: '2026-04-01',
            checkedBy: 'qa',
          },
        },
      ],
    }),
  );

  try {
    const jsonOut = runScript('awesome-ai-tools-verify/scripts/verify-checklist.mjs', [
      'v2-tool',
      '--file',
      fixture,
      '--format',
      'json',
    ]);
    assert.equal(jsonOut.status, 0, jsonOut.stderr);
    const parsed = JSON.parse(jsonOut.stdout);
    const fields = new Map(parsed.fields.map((f) => [f.field, f.recorded]));
    for (const key of [
      'Openness (openness)',
      'Deployment (deployment)',
      'Pricing detail (pricingDetail)',
      'Lifecycle (lifecycle)',
      'Privacy (privacy)',
      'Model compatibility (modelCompatibility)',
      'Verification (verification)',
    ]) {
      assert.ok(fields.has(key), `missing ${key}`);
      assert.ok(fields.get(key) !== null, `${key} should be populated`);
    }

    const mdOut = runScript('awesome-ai-tools-verify/scripts/verify-checklist.mjs', [
      'v2-tool',
      '--file',
      fixture,
    ]);
    assert.equal(mdOut.status, 0, mdOut.stderr);
    assert.match(mdOut.stdout, /Openness \(openness\)/);
    assert.match(mdOut.stdout, /Model compatibility \(modelCompatibility\)/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('eval runner validates all skills/evals/*.json specs and passes deterministic checks', () => {
  const specs = validateEvalSpecs();
  assert.deepEqual(specs.errors, []);
  assert.ok(specs.files >= 5);
  assert.ok(specs.evalCount >= 15);

  const report = runAllEvals();
  assert.equal(report.ok, true, JSON.stringify(report.checks.filter((c) => !c.ok)));
});
