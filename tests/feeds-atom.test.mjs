import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import {
  buildFeedSet,
  escapeXml,
  parseHistory,
  readHistory,
  renderAtom,
  tagId,
} from '../src/lib/feeds.ts';

const tool = (id, extra = {}) => ({
  id,
  name: id.toUpperCase(),
  url: `https://${id}.example.com/`,
  description: `Description of ${id} & more <b>`,
  category: 'a',
  openSource: null,
  lastChecked: null,
  source: { kind: 'community', addedAt: '2026-11-01' },
  ...extra,
});
const categories = [
  { id: 'a', name: 'A', description: 'Cat A' },
  { id: 'b', name: 'B', description: 'Cat B' },
];
const noHistory = { available: false, reason: 'Shallow clone', bulkCommitsSkipped: 0, events: [] };

test('tag ids are stable and escaped', () => {
  assert.equal(tagId('tool', 'x'), 'tag:docs.aliammari.dev,2026-09-21:tool/x');
  assert.equal(escapeXml('a&b<c>"\u0001'), 'a&amp;b&lt;c&gt;&quot;');
});

test('one feed per category, and no changes are invented without history', () => {
  const { feeds } = buildFeedSet({
    tools: [tool('x'), tool('y', { category: 'b', openSource: true })],
    categories,
    history: noHistory,
  });
  const slugs = feeds.map((f) => f.slug);
  for (const s of ['all', 'new', 'updated', 'checked', 'open-source', 'category-a', 'category-b'])
    assert.ok(slugs.includes(s), s);
  const updated = feeds.find((f) => f.slug === 'updated');
  assert.equal(updated.entries.length, 0);
  assert.match(updated.subtitle, /not available/);
  assert.equal(feeds.find((f) => f.slug === 'checked').entries.length, 0);
  assert.deepEqual(
    feeds.find((f) => f.slug === 'open-source').entries.map((e) => e.id),
    ['https://docs.aliammari.dev/en/tools/y/'],
  );
  assert.equal(feeds.find((f) => f.slug === 'category-b').entries.length, 1);
});

test('updated feed comes from history events with unique stable ids', () => {
  const history = {
    available: true,
    reason: '',
    bulkCommitsSkipped: 0,
    events: [
      { sha: 'a'.repeat(40), date: '2026-11-10T10:00:00Z', subject: 's', status: 'M', id: 'x' },
      { sha: 'b'.repeat(40), date: '2026-11-11T10:00:00Z', subject: 's', status: 'M', id: 'gone' },
    ],
  };
  const { feeds } = buildFeedSet({
    tools: [tool('x')],
    categories,
    history,
    diff: () => [{ field: 'pricing', from: null, to: 'free' }],
  });
  const updated = feeds.find((f) => f.slug === 'updated');
  assert.equal(updated.entries.length, 1);
  assert.equal(updated.entries[0].id, tagId('tool', 'x', 'change', 'a'.repeat(12)));
  assert.match(updated.entries[0].summary, /pricing \(unknown to free\)/);
  assert.equal(updated.updated, '2026-11-10T10:00:00Z');
});

test('rendered Atom is well formed and has required elements', () => {
  const { feeds } = buildFeedSet({ tools: [tool('x')], categories, history: noHistory });
  const xml = renderAtom(feeds[0], 'https://docs.aliammari.dev/');
  assert.match(
    xml,
    /^<\?xml version="1.0" encoding="UTF-8"\?>\n<feed xmlns="http:\/\/www.w3.org\/2005\/Atom"/,
  );
  assert.match(xml, /<id>tag:docs\.aliammari\.dev,2026-09-21:feed\/all<\/id>/);
  assert.match(
    xml,
    /rel="self" type="application\/atom\+xml" href="https:\/\/docs\.aliammari\.dev\/feed\.xml"/,
  );
  assert.match(xml, /&lt;b&gt;/);
  try {
    execFileSync('xmllint', ['--noout', '-'], { input: xml, stdio: ['pipe', 'ignore', 'pipe'] });
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
});

test('bulk commits are skipped when parsing history', () => {
  const files = Array.from({ length: 3 }, (_, i) => `M\tcatalog/tools/t${i}.json`).join('\n');
  const raw = `\x1eabc\x1f2026-11-01T00:00:00+01:00\x1fsubj\n${files}\n`;
  assert.equal(parseHistory(raw, 2).events.length, 0);
  assert.equal(parseHistory(raw, 2).bulkCommitsSkipped, 1);
  assert.equal(parseHistory(raw, 5).events.length, 3);
});

test('readHistory degrades outside a repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'feeds-nogit-'));
  try {
    const history = readHistory({ cwd: dir });
    assert.equal(history.available, false);
    assert.deepEqual(history.events, []);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('readHistory reads real adds and modifications from a repository', () => {
  const dir = mkdtempSync(join(tmpdir(), 'feeds-git-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  try {
    git('init', '-q');
    git('config', 'user.email', 't@example.com');
    git('config', 'user.name', 'T');
    mkdirSync(join(dir, 'catalog/tools'), { recursive: true });
    writeFileSync(join(dir, 'catalog/tools/x.json'), '{"name":"x"}');
    git('add', '.');
    git('commit', '-qm', 'add');
    writeFileSync(join(dir, 'catalog/tools/x.json'), '{"name":"x","pricing":"free"}');
    git('commit', '-qam', 'edit');
    const history = readHistory({ cwd: dir });
    assert.equal(history.available, true);
    assert.deepEqual(history.events.map((e) => e.status).sort(), ['A', 'M']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
