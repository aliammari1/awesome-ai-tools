import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alternativesFor, toolsWithAlternatives } from '../src/lib/alternatives.ts';
import { dimensionsFor, NOT_RECORDED } from '../src/lib/compare-dimensions.ts';

const make = (id, over = {}) => ({
  id,
  name: id,
  url: 'https://example.com/' + id,
  description: 'A tool used for testing alternatives.',
  category: 'c',
  subcategory: { id: 's', name: 'Sub' },
  order: 1,
  openSource: null,
  pricing: null,
  tags: [],
  lastChecked: null,
  metadataSourceUrl: null,
  status: 'listed',
  source: { kind: 'community', addedAt: '2026-01-01' },
  ...over,
});

test('no page for a tool with fewer than two same-type alternatives', () => {
  const tools = [make('a'), make('b')];
  assert.equal(alternativesFor(tools, tools[0]), null);
  assert.equal(toolsWithAlternatives(tools).length, 0);
});

test('no page without a recorded subcategory or for non-listed tools', () => {
  const tools = [make('a', { subcategory: null }), make('b'), make('c')];
  assert.equal(alternativesFor(tools, tools[0]), null);
  const dep = [make('a', { status: 'deprecated' }), make('b'), make('c')];
  assert.equal(alternativesFor(dep, dep[0]), null);
});

test('alternatives group by recorded distinction, never rank, and list gaps', () => {
  const tools = [
    make('a', { order: 1, pricing: 'paid' }),
    make('b', { order: 3, openSource: true, pricing: 'free' }),
    make('c', { order: 2 }),
    make('d', { category: 'other', order: 4 }),
    make('e', { order: 5, status: 'discontinued' }),
  ];
  const result = alternativesFor(tools, tools[0]);
  assert.equal(result.total, 2);
  assert.deepEqual(
    result.groups.map((g) => g.id),
    ['open-source', 'other'],
  );
  const b = result.groups[0].items[0];
  assert.ok(b.reasons.includes('Same type: Sub'));
  assert.ok(b.reasons.some((r) => r.startsWith('Pricing recorded as Free')));
  assert.ok(result.subjectNotRecorded.includes('tags'));
  assert.ok(result.commonlyMissing.includes('last checked date'));
});

test('compare dimensions show Not recorded and only tags that appear', () => {
  const a = make('a', { tags: ['cli'] });
  const b = make('b');
  const dims = dimensionsFor([a, b]);
  const labels = dims.map((d) => d.label);
  assert.ok(labels.includes('CLI'));
  assert.ok(!labels.includes('Local'));
  const pricing = dims.find((d) => d.label === 'Pricing');
  assert.equal(pricing.value(a), NOT_RECORDED);
  const open = dims.find((d) => d.label === 'Open source');
  assert.equal(open.value(make('x', { openSource: false })), 'No');
});
