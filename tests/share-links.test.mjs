import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildShareFragment,
  parseShareFragment,
  sanitizeTitle,
  looksLikeShare,
  MAX_SHARE_IDS,
  MAX_SHARE_FRAGMENT,
} from '../src/lib/share.ts';

const known = new Set(['ollama', 'aider', 'continue-dev']);

test('round-trips a list and title', () => {
  const hash = buildShareFragment('My stack', ['ollama', 'aider']);
  assert.match(hash, /^#v=1&t=My\+stack&i=ollama,aider$/);
  const parsed = parseShareFragment(hash, known);
  assert.deepEqual(parsed, {
    ok: true,
    version: '1',
    title: 'My stack',
    ids: ['ollama', 'aider'],
    ignored: 0,
  });
});

test('drops unknown, malformed and duplicate ids', () => {
  const parsed = parseShareFragment('#v=1&i=ollama,ollama,nope,<script>,..%2F..,aider', known);
  assert.equal(parsed.ok, true);
  assert.deepEqual(parsed.ids, ['ollama', 'aider']);
  assert.equal(parsed.ignored, 3);
});

test('rejects bad versions, garbage, empty and oversize fragments', () => {
  assert.deepEqual(parseShareFragment('', known), { ok: false, error: 'empty' });
  assert.deepEqual(parseShareFragment('#v=2&i=ollama', known), {
    ok: false,
    error: 'unsupported-version',
  });
  assert.deepEqual(parseShareFragment('#i=ollama', known), { ok: false, error: 'malformed' });
  assert.deepEqual(parseShareFragment('#v=1', known), { ok: false, error: 'malformed' });
  assert.deepEqual(parseShareFragment('#%%%garbage', known), { ok: false, error: 'malformed' });
  assert.deepEqual(parseShareFragment('#v=1&i=' + 'a'.repeat(MAX_SHARE_FRAGMENT), known), {
    ok: false,
    error: 'too-long',
  });
});

test('caps the number of ids', () => {
  const ids = Array.from({ length: MAX_SHARE_IDS + 20 }, (_, i) => `tool-${i}`);
  const all = new Set(ids);
  const parsed = parseShareFragment('#v=1&i=' + ids.join(','), all);
  assert.equal(parsed.ok && parsed.ids.length, MAX_SHARE_IDS);
  assert.equal(parsed.ok && parsed.ignored, 20);
  assert.equal(buildShareFragment('x', ids).split(',').length, MAX_SHARE_IDS);
});

test('sanitizes titles', () => {
  assert.equal(sanitizeTitle('a‮b\u0000c   d'), 'a b c d');
  assert.equal(sanitizeTitle('x'.repeat(200)).length, 60);
  assert.equal(sanitizeTitle(42), '');
  const parsed = parseShareFragment(
    '#v=1&t=' + encodeURIComponent('<img src=x onerror=alert(1)>') + '&i=ollama',
    known,
  );
  // Text is returned verbatim as data; the page renders it with textContent only.
  assert.equal(parsed.title, '<img src=x onerror=alert(1)>');
});

test('looksLikeShare ignores unrelated fragments', () => {
  assert.equal(looksLikeShare('#directory'), false);
  assert.equal(looksLikeShare('#v=1&i=a'), true);
});
