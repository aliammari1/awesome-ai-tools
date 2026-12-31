import assert from 'node:assert/strict';
import { readdir, readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  buildStartGoals,
  cutoffDate,
  goalBySlug,
  hubs,
  isHubIndexable,
  toolsForGoal,
} from '../src/lib/hubs.ts';

const dir = new URL('../catalog/tools/', import.meta.url);
const tools = [];
for (const f of (await readdir(dir)).filter((x) => x.endsWith('.json'))) {
  tools.push({
    id: f.slice(0, -5),
    tags: [],
    ...JSON.parse(await readFile(new URL(f, dir), 'utf8')),
  });
}
const guided = [
  { id: 'code-faster', label: 'x', description: 'x', category: 'code-generation-and-development' },
  { id: 'oss-stack', label: 'x', description: 'x', openSource: true },
];
const startGoals = buildStartGoals(guided);
const ctx = { tools, retired: [], newest: '2026-11-07' };

test('hub slugs and goal ids are unique and kebab-case', () => {
  for (const list of [hubs.map((h) => h.slug), startGoals.map((g) => g.id)]) {
    assert.equal(new Set(list).size, list.length);
    for (const s of list) assert.match(s, /^[a-z0-9]+(-[a-z0-9]+)*$/);
  }
});

test('every hub states gaps, a rule, and only links to existing hubs', () => {
  const slugs = new Set(hubs.map((h) => h.slug));
  for (const hub of hubs) {
    assert.ok(hub.gaps.length > 0 && hub.rule && hub.intro.length > 0, hub.slug);
    for (const r of hub.related) assert.ok(slugs.has(r), `${hub.slug} -> ${r}`);
    assert.doesNotMatch(JSON.stringify(hub), /\bbest\b|\btop\b|verified by/i, hub.slug);
  }
});

test('open-source hub equals recorded openSource === true; unknown hub is null only', () => {
  const os = hubs.find((h) => h.slug === 'open-source').select(ctx);
  assert.equal(os.length, tools.filter((t) => t.openSource === true).length);
  const unk = hubs.find((h) => h.slug === 'source-unknown').select(ctx);
  assert.ok(unk.every((t) => t.openSource === null));
});

test('recent hub excludes migrated entries and respects the window', () => {
  const since = cutoffDate('2026-11-07');
  for (const t of hubs.find((h) => h.slug === 'recent').select(ctx)) {
    assert.equal(t.source.kind, 'community');
    assert.ok(t.source.addedAt >= since);
  }
});

test('hubs without backing data stay empty and non-indexable instead of inventing claims', () => {
  const noData = {
    tools: tools.map((t) => {
      // Strip every field a hub can read, v1 and v2, so only an empty catalog remains.
      const rest = { ...t };
      for (const key of [
        'protocols',
        'interfaces',
        'deployment',
        'lifecycle',
        'verification',
        'evidence',
        'openness',
      ]) {
        delete rest[key];
      }
      return { ...rest, status: 'listed', tags: [], lastChecked: null };
    }),
    retired: [],
    newest: '2026-11-07',
  };
  for (const slug of ['agent-ready', 'self-hosted', 'local-ai', 'checked', 'changed', 'retired']) {
    const n = hubs.find((h) => h.slug === slug).select(noData).length;
    assert.equal(n, 0, slug);
    assert.equal(isHubIndexable(n), false);
  }
});

test('tag hubs populate from tags when present; indexable threshold is 5', () => {
  const tagged = { ...ctx, tools: tools.map((t, i) => ({ ...t, tags: i < 5 ? ['local'] : [] })) };
  assert.equal(hubs.find((h) => h.slug === 'local-ai').select(tagged).length, 5);
  assert.equal(isHubIndexable(4), false);
  assert.equal(isHubIndexable(5), true);
});

test('goals reference real categories and are non-empty', async () => {
  const cats = new Set(tools.map((t) => t.category));
  for (const g of startGoals) {
    for (const c of g.categories) assert.ok(cats.has(c), `${g.id}: ${c}`);
    assert.ok(toolsForGoal(tools, g).length >= 5, g.id);
  }
  assert.ok(goalBySlug(startGoals, 'oss-stack').openSource);
});
