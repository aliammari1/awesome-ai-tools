import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { ageBucket, buildQueue, computeHealth } from '../src/lib/health.ts';

const t = (id, extra = {}) => ({
  id,
  name: id,
  url: `https://${id}.example.com/`,
  category: 'a',
  openSource: null,
  pricing: null,
  lastChecked: null,
  metadataSourceUrl: null,
  status: 'listed',
  source: { kind: 'community', addedAt: '2026-01-10' },
  ...extra,
});
const today = '2026-11-22';

test('age buckets', () => {
  assert.equal(ageBucket(null, today), 'never');
  assert.equal(ageBucket('2026-11-01', today), 'd90');
  assert.equal(ageBucket('2026-06-01', today), 'd180');
  assert.equal(ageBucket('2026-01-01', today), 'd365');
  assert.equal(ageBucket('2024-01-01', today), 'older');
});

test('queue puts never-checked first, then oldest check, and drops fresh records', () => {
  const tools = [
    t('fresh', { lastChecked: '2026-11-01' }),
    t('old', { lastChecked: '2025-01-01' }),
    t('older', { lastChecked: '2024-01-01' }),
    t('never-late', { source: { kind: 'community', addedAt: '2026-05-01' } }),
    t('never-early'),
    t('gone', { status: 'discontinued' }),
  ];
  const { total, items } = buildQueue(tools, { today });
  assert.equal(total, 4);
  assert.deepEqual(
    items.map((i) => i.id),
    ['never-early', 'never-late', 'older', 'old'],
  );
  assert.equal(buildQueue(tools, { today, limit: 2 }).items.length, 2);
});

test('health counts keep unknown as unknown and do not sort categories by score', () => {
  const tools = [
    t('x', { pricing: 'free', openSource: true, lastChecked: '2026-11-20' }),
    t('y', { category: 'b' }),
    t('z', { status: 'deprecated' }),
  ];
  const h = computeHealth(
    tools,
    [
      { id: 'b', name: 'B' },
      { id: 'a', name: 'A' },
    ],
    today,
  );
  assert.equal(h.total, 3);
  assert.equal(h.listed, 2);
  assert.equal(h.status.deprecated, 1);
  assert.equal(h.completeness.pricing, 1);
  assert.equal(h.ages.never, 1);
  assert.equal(h.needsCheck, 1);
  assert.deepEqual(
    h.categories.map((c) => c.id),
    ['b', 'a'],
  );
});

test('stale-queue script runs against the real catalog', () => {
  const run = spawnSync(
    'node',
    ['scripts/stale-queue.mjs', '--limit', '3', '--format', 'json', '--today', today],
    {
      encoding: 'utf8',
    },
  );
  assert.equal(run.status, 0, run.stderr);
  const data = JSON.parse(run.stdout);
  assert.equal(data.items.length, 3);
  assert.match(data.note, /not a quality ranking/);
  assert.equal(spawnSync('node', ['scripts/stale-queue.mjs', '--limit', '0']).status, 1);
});
