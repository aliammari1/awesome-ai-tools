import assert from 'node:assert/strict';
import test from 'node:test';
import { pricingLabels, pricingValues } from '../src/lib/pricing.ts';
import { tagLabels, tagValues } from '../src/lib/tags.ts';
import { DIRECTORY_BATCH_SIZE, visibleResultCount } from '../src/lib/directory-pagination.ts';
import {
  explainMatch,
  normalizeTerm,
  parseSearchQuery,
  splitHighlightParts,
} from '../src/lib/directory-search.ts';
import { isLocale, localizedPath, matchLocale, englishCanonicalPath } from '../src/lib/locales.ts';
import { format } from '../src/lib/i18n.ts';
import { listedTools, toolSchema } from '../src/lib/catalog-schema.ts';

test('pricing and tag enums mirror their label maps and have labels for every value', () => {
  assert.deepEqual(pricingValues, Object.keys(pricingLabels));
  assert.deepEqual(tagValues, Object.keys(tagLabels));
  for (const label of [...Object.values(pricingLabels), ...Object.values(tagLabels)]) {
    assert.ok(label.trim().length > 0);
  }
  // Unknown stays unknown: there is deliberately no "unknown" pricing value.
  assert.ok(!pricingValues.includes('unknown'));
  assert.equal(new Set(tagValues).size, tagValues.length);
});

test('visibleResultCount pages in fixed batches and clamps to the total', () => {
  assert.equal(visibleResultCount(1000), DIRECTORY_BATCH_SIZE);
  assert.equal(visibleResultCount(1000, 3), DIRECTORY_BATCH_SIZE * 3);
  assert.equal(visibleResultCount(5, 3), 5);
  assert.equal(visibleResultCount(0), 0);
  assert.equal(visibleResultCount(1000, 0), DIRECTORY_BATCH_SIZE);
  assert.equal(visibleResultCount(1000, -4), DIRECTORY_BATCH_SIZE);
});

test('normalizeTerm lowercases, trims and strips diacritics', () => {
  assert.equal(normalizeTerm('  Café Ünï  '), 'cafe uni');
});

test('parseSearchQuery understands every operator', () => {
  const q = parseSearchQuery(
    'video "exact phrase" -draft domain:code type:agent tag:local oss:yes',
  );
  assert.ok(q.terms.includes('video'));
  assert.ok(!q.terms.includes('domain:code'));
  assert.deepEqual(q.phrases, ['exact phrase']);
  assert.deepEqual(q.excludes, ['draft']);
  assert.deepEqual(q.domains, ['code']);
  assert.deepEqual(q.types, ['agent']);
  assert.deepEqual(q.tags, ['local']);
  assert.equal(q.oss, 'true');
  assert.equal(q.hasConstraints, true);
});

test('parseSearchQuery treats plain and empty input without constraints', () => {
  const empty = parseSearchQuery('   ');
  assert.equal(empty.hasConstraints, false);
  assert.equal(empty.oss, null);
  assert.deepEqual(empty.terms, []);
  assert.equal(parseSearchQuery('oss:no').oss, 'false');
});

test('splitHighlightParts highlights safely, longest term first, escaping regex characters', () => {
  assert.deepEqual(splitHighlightParts('Hello World', ['world']), [
    { text: 'Hello ', match: false },
    { text: 'World', match: true },
  ]);
  assert.deepEqual(splitHighlightParts('a.b (c)', ['(c)', 'a.']).filter((p) => p.match).length, 2);
  assert.deepEqual(splitHighlightParts('plain', ['x']), [{ text: 'plain', match: false }]);
  assert.deepEqual(splitHighlightParts('', ['abc']), [{ text: '', match: false }]);
  // Terms are returned as text, never as markup.
  assert.equal(splitHighlightParts('<b>x</b>', ['<b>'])[0].text, '<b>');
});

test('explainMatch only explains active constraints', () => {
  const doc = { id: 'x', name: 'Cursor', text: 'cursor ai code editor' };
  assert.equal(explainMatch(doc, parseSearchQuery('')), '');
  assert.match(explainMatch(doc, parseSearchQuery('cursor oss:yes')), /Matched name/);
  assert.match(explainMatch(doc, parseSearchQuery('cursor oss:yes')), /Open source/);
  assert.match(explainMatch(doc, parseSearchQuery('editor')), /Matched: editor/);
});

test('locale helpers swap, validate and negotiate locales', () => {
  assert.equal(isLocale('ja'), true);
  assert.equal(isLocale('xx'), false);
  assert.equal(isLocale(undefined), false);
  assert.equal(localizedPath('/fr/tools/x/', 'es'), '/es/tools/x/');
  assert.equal(localizedPath('/en', 'ar'), '/ar');
  assert.equal(localizedPath('/tools/x/', 'de'), '/de/tools/x/');
  assert.equal(englishCanonicalPath('/ja/saved/', 'ja'), '/en/saved/');
  assert.equal(englishCanonicalPath('/en/saved/', 'en'), '/en/saved/');
  assert.equal(matchLocale(['xx-YY', 'FR-ca']), 'fr');
  assert.equal(matchLocale(['xx']), null);
});

test('i18n format interpolates known params', () => {
  assert.equal(format('{n} tools in {c}', { n: 3, c: 'AI' }), '3 tools in AI');
  assert.equal(format('no params'), 'no params');
});

test('listedTools keeps only listed records', () => {
  const tools = [{ status: 'listed' }, { status: 'deprecated' }, { status: 'discontinued' }];
  assert.deepEqual(listedTools(tools), [{ status: 'listed' }]);
});

const base = {
  name: 'Tool',
  url: 'https://example.com/',
  description: 'A sufficiently long description',
  category: 'cat',
  source: { kind: 'community', addedAt: '2026-01-01' },
};

test('toolSchema defaults keep unknown fields unknown (null), never invented', () => {
  const parsed = toolSchema.parse(base);
  assert.equal(parsed.pricing, null);
  assert.equal(parsed.openSource, null);
  assert.equal(parsed.lastChecked, null);
  assert.equal(parsed.status, 'listed');
  assert.deepEqual(parsed.tags, []);
});

test('toolSchema rejects unknown keys, bad pricing, duplicate tags and tracking params', () => {
  assert.equal(toolSchema.safeParse({ ...base, rank: 1 }).success, false);
  assert.equal(toolSchema.safeParse({ ...base, pricing: 'cheap' }).success, false);
  assert.equal(toolSchema.safeParse({ ...base, tags: ['api', 'api'] }).success, false);
  assert.equal(
    toolSchema.safeParse({ ...base, url: 'https://example.com/?utm_source=x' }).success,
    false,
  );
  assert.equal(toolSchema.safeParse({ ...base, url: 'http://example.com/' }).success, false);
  assert.equal(toolSchema.safeParse({ ...base, url: 'https://localhost/' }).success, false);
  assert.equal(toolSchema.safeParse({ ...base, description: 'short' }).success, false);
});
