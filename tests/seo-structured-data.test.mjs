import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSoftwareApplicationJsonLd } from '../src/lib/structured-data.ts';

const origin = 'https://docs.aliammari.dev';
const base = {
  id: 'example',
  name: 'Example',
  url: 'https://example.com/',
  description: 'A tool used for tests.',
  category: 'testing',
  subcategory: null,
  openSource: null,
  pricing: null,
  tags: [],
  lastChecked: null,
  status: 'listed',
};

test('unknown fields are omitted, never guessed', () => {
  const data = buildSoftwareApplicationJsonLd(origin, 'en', base, 'Testing');
  assert.equal(data['@type'], 'SoftwareApplication');
  assert.equal(data.url, `${origin}/en/tools/example/`);
  for (const key of [
    'isAccessibleForFree',
    'offers',
    'keywords',
    'applicationSubCategory',
    'dateModified',
  ]) {
    assert.ok(!(key in data), `${key} must be absent`);
  }
});

test('never emits ratings or reviews', () => {
  const data = buildSoftwareApplicationJsonLd(
    origin,
    'en',
    { ...base, pricing: 'free', lastChecked: '2026-10-01', tags: ['api'] },
    'Testing',
  );
  const text = JSON.stringify(data);
  assert.ok(!/aggregateRating|ratingValue|review/i.test(text));
});

test('free is only asserted when recorded and verified; open source alone is not free', () => {
  const free = (extra) => buildSoftwareApplicationJsonLd(origin, 'en', { ...base, ...extra }, 'T');
  assert.equal(free({ pricing: 'free', lastChecked: '2026-10-01' }).isAccessibleForFree, true);
  assert.ok(!('isAccessibleForFree' in free({ pricing: 'free' })));
  assert.ok(!('isAccessibleForFree' in free({ openSource: true })));
  assert.ok(!('isAccessibleForFree' in free({ pricing: 'freemium', lastChecked: '2026-10-01' })));
});

test('deprecated and discontinued tools get no application markup', () => {
  for (const status of ['deprecated', 'discontinued']) {
    assert.equal(buildSoftwareApplicationJsonLd(origin, 'en', { ...base, status }, 'T'), undefined);
  }
});
