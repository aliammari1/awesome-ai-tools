import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readStacks } from '../scripts/validate-stacks.mjs';
import { readCatalog } from '../scripts/catalog.mjs';

const base = {
  schemaVersion: 1,
  slug: 'demo-stack',
  title: 'Demo stack',
  summary: 'Three catalog entries combined for a documented demonstration workflow.',
  author: { name: 'Tester' },
  toolIds: ['a', 'b', 'c'],
  createdAt: '2026-11-22',
};
const known = new Set(['a', 'b', 'c']);

async function run(files, knownIds = known) {
  const dir = await mkdtemp(path.join(tmpdir(), 'stacks-'));
  try {
    for (const [name, data] of Object.entries(files))
      await writeFile(path.join(dir, name), typeof data === 'string' ? data : JSON.stringify(data));
    return await readStacks({ dir: pathToFileURL(dir + '/'), knownIds });
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

test('real catalog/stacks files are valid and reference real tools', async () => {
  const stacks = await readStacks();
  assert.ok(stacks.length >= 3);
  const ids = new Set((await readCatalog()).tools.map((t) => t.id));
  for (const stack of stacks) for (const id of stack.toolIds) assert.ok(ids.has(id), id);
});

test('accepts a valid stack', async () => {
  assert.equal((await run({ 'demo-stack.json': base })).length, 1);
});

test('rejects unknown tool ids', async () => {
  await assert.rejects(
    run({ 'demo-stack.json': { ...base, toolIds: ['a', 'b', 'zzz'] } }),
    /unknown tool id "zzz"/,
  );
});

test('rejects duplicate slugs and filename mismatch', async () => {
  await assert.rejects(
    run({ 'demo-stack.json': base, 'other.json': base }),
    /file name must match slug|duplicate slug/,
  );
});

test('rejects fewer than 3 tools and duplicate tool ids', async () => {
  await assert.rejects(run({ 'demo-stack.json': { ...base, toolIds: ['a', 'b'] } }), /toolIds/);
  await assert.rejects(
    run({ 'demo-stack.json': { ...base, toolIds: ['a', 'a', 'b'] } }),
    /duplicates/,
  );
});

test('rejects ranking and promotional wording', async () => {
  for (const summary of [
    'The best set of tools for building anything you can imagine today.',
    'A sponsored selection of three tools for demonstration purposes only.',
  ])
    await assert.rejects(run({ 'demo-stack.json': { ...base, summary } }), /factual/);
});

test('rejects unknown fields and invalid JSON', async () => {
  await assert.rejects(run({ 'demo-stack.json': { ...base, rank: 1 } }), /demo-stack/);
  await assert.rejects(run({ 'demo-stack.json': '{nope' }), /invalid JSON/);
});
