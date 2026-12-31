import assert from 'node:assert/strict';
import test from 'node:test';
import { createDirectorySearch } from '../src/lib/directory-search.ts';

const docs = [
  {
    id: 'cursor',
    name: 'Cursor',
    text: 'cursor ai code editor',
    category: 'coding',
    openSource: 'false',
  },
  {
    id: 'aider',
    name: 'Aider',
    text: 'aider terminal pair programming',
    category: 'coding',
    openSource: 'true',
  },
  {
    id: 'runway',
    name: 'Runway',
    text: 'runway video generation',
    category: 'video',
    openSource: 'false',
  },
];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fakePagefind = (idsInOrder) => ({
  search: async () => ({
    results: idsInOrder.map((toolId) => ({ data: async () => ({ meta: { toolId } }) })),
  }),
});

test('without an index it falls back to local prefix matching', () => {
  const search = createDirectorySearch(docs);
  assert.deepEqual([...search('cur').keys()], ['cursor']);
  assert.equal(search('zzz').size, 0);
  assert.equal(search('').size, 0);
});

test('pagefind ranking replaces the fallback and triggers onUpdate', async () => {
  let updates = 0;
  const search = createDirectorySearch(docs, {
    loadPagefind: async () => fakePagefind(['runway', 'cursor']),
    onUpdate: () => (updates += 1),
    debounceMs: 0,
  });
  search('editor'); // schedules the lookup, answers from the fallback meanwhile
  await wait(30);
  assert.equal(updates, 1);
  const ranked = [...search('editor').entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  assert.deepEqual(ranked, ['runway', 'cursor']);
  assert.equal(updates, 1, 'a cached query must not re-trigger a lookup');
});

test('unknown ids from the index are ignored', async () => {
  const search = createDirectorySearch(docs, {
    loadPagefind: async () => fakePagefind(['ghost', 'aider']),
    debounceMs: 0,
  });
  search('pair');
  await wait(30);
  assert.deepEqual([...search('pair').keys()], ['aider']);
});

test('a missing index (null module) degrades to local search and still updates', async () => {
  let updates = 0;
  const search = createDirectorySearch(docs, {
    loadPagefind: async () => null,
    onUpdate: () => (updates += 1),
    debounceMs: 0,
  });
  search('video');
  await wait(30);
  assert.equal(updates, 1);
  assert.deepEqual([...search('video').keys()], ['runway']);
});

test('operators filter the ranked result on the client', async () => {
  const search = createDirectorySearch(docs, {
    loadPagefind: async () => fakePagefind(['cursor', 'aider', 'runway']),
    debounceMs: 0,
  });
  search('oss:yes code');
  await wait(30);
  assert.deepEqual([...search('oss:yes code').keys()], ['aider']);
  assert.deepEqual([...search('domain:video').keys()], ['runway']);
  search('code -terminal');
  await wait(30);
  assert.deepEqual(
    [...search('code -terminal').keys()].sort(),
    ['cursor', 'runway'],
    'excludes drop only the matching record',
  );
});

test('suggest finds near-miss names and autocomplete completes operators', () => {
  const search = createDirectorySearch(docs);
  assert.deepEqual(search.suggest('cursr'), ['Cursor']);
  assert.deepEqual(search.autocomplete('oss:'), ['oss:yes', 'oss:no']);
  assert.ok(search.autocomplete('cu').includes('Cursor'));
});
