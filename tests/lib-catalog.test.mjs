import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// catalog.ts imports the virtual `astro:content` module, which only exists inside Astro.
// The pure helpers under test never call it, so resolve it to an empty stub.
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === 'astro:content') {
      return { url: 'data:text/javascript,export const getCollection=()=>[]', shortCircuit: true };
    }
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      // Astro/Vite resolve extensionless TypeScript imports; Node does not.
      if (specifier.startsWith('.') && !/\.\w+$/.test(specifier)) {
        return nextResolve(specifier + '.ts', context);
      }
      throw error;
    }
  },
});

const {
  toolDate,
  newestCatalogDate,
  recentTools,
  similarTools,
  changelogGroups,
  additionsByMonth,
  countByCategory,
} = await import('../src/lib/catalog.ts');

const community = (d) => ({ kind: 'community', addedAt: d });
const migrated = (d) => ({ kind: 'readme-migration', migratedAt: d });
const tool = (id, over = {}) => ({
  id,
  name: id.toUpperCase(),
  description: 'generic helper',
  category: 'a',
  subcategory: null,
  order: 1,
  source: migrated('2026-01-01'),
  ...over,
});

test('toolDate reads the date matching the provenance kind', () => {
  assert.equal(toolDate({ source: community('2026-03-02') }), '2026-03-02');
  assert.equal(toolDate({ source: migrated('2026-01-05') }), '2026-01-05');
});

test('newestCatalogDate never goes below the baseline and picks the max', () => {
  assert.equal(newestCatalogDate([]), '2026-09-21');
  assert.equal(newestCatalogDate([{ source: migrated('2026-01-01') }]), '2026-09-21');
  assert.equal(
    newestCatalogDate([{ source: migrated('2026-01-01') }, { source: community('2026-10-02') }]),
    '2026-10-02',
  );
});

test('recentTools sorts newest first with deterministic tie-breaks and does not mutate input', () => {
  const input = [
    tool('b', { order: 2, source: community('2026-05-01') }),
    tool('a', { order: 2, source: community('2026-05-01') }),
    tool('c', { order: 1, source: community('2026-05-01') }),
    tool('old', { source: migrated('2025-01-01') }),
    tool('new', { source: community('2026-06-01') }),
  ];
  const copy = input.map((t) => t.id);
  assert.deepEqual(
    recentTools(input).map((t) => t.id),
    ['new', 'c', 'a', 'b', 'old'],
  );
  assert.deepEqual(
    recentTools(input, 2).map((t) => t.id),
    ['new', 'c'],
  );
  assert.deepEqual(
    input.map((t) => t.id),
    copy,
  );
});

test('similarTools stays in category, excludes self, and prefers same subcategory then overlap', () => {
  const sub = { id: 's1', name: 'S1' };
  const current = tool('cur', {
    description: 'video generation studio',
    subcategory: sub,
  });
  const pool = [
    current,
    tool('sameSub', { description: 'unrelated words', subcategory: sub, order: 9 }),
    tool('overlap', { description: 'video studio generation', order: 1 }),
    tool('none', { description: 'zzz', order: 2 }),
    tool('otherCat', { category: 'b', description: 'video generation studio' }),
  ];
  assert.deepEqual(
    similarTools(pool, current).map((t) => t.id),
    ['sameSub', 'overlap', 'none'],
  );
  assert.deepEqual(
    similarTools(pool, current, 1).map((t) => t.id),
    ['sameSub'],
  );
});

test('changelogGroups groups by date, newest group first, names sorted', () => {
  const groups = changelogGroups([
    tool('x', { name: 'Zed', source: community('2026-02-01') }),
    tool('y', { name: 'Alpha', source: community('2026-02-01') }),
    tool('z', { name: 'Mid', source: migrated('2026-03-01') }),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.date, g.tools.map((t) => t.name)]),
    [
      ['2026-03-01', ['Mid']],
      ['2026-02-01', ['Alpha', 'Zed']],
    ],
  );
  assert.deepEqual(changelogGroups([]), []);
});

test('additionsByMonth counts per month in ascending order', () => {
  assert.deepEqual(
    additionsByMonth([
      tool('a', { source: community('2026-02-10') }),
      tool('b', { source: community('2026-01-31') }),
      tool('c', { source: community('2026-02-01') }),
    ]),
    [
      { month: '2026-01', count: 1 },
      { month: '2026-02', count: 2 },
    ],
  );
});

test('countByCategory tallies and handles empty input', () => {
  assert.deepEqual(countByCategory([]), {});
  assert.deepEqual(countByCategory([{ category: 'a' }, { category: 'b' }, { category: 'a' }]), {
    a: 2,
    b: 1,
  });
});
