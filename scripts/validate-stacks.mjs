import { readdir, readFile } from 'node:fs/promises';
import { readCatalog } from './catalog.mjs';
import { stackSchema } from '../src/lib/stacks-schema.ts';

const stacksDir = new URL('../catalog/stacks/', import.meta.url);

/** Reads and validates every catalog/stacks/*.json. Throws with all problems listed. */
export async function readStacks({ dir = stacksDir, knownIds } = {}) {
  const known = knownIds ?? new Set((await readCatalog()).tools.map((tool) => tool.id));
  const names = (await readdir(dir)).filter((name) => name.endsWith('.json')).sort();
  const errors = [];
  const stacks = [];
  const slugs = new Map();
  for (const name of names) {
    let data;
    try {
      data = JSON.parse(await readFile(new URL(name, dir), 'utf8'));
    } catch (error) {
      errors.push(`${name}: invalid JSON (${error.message})`);
      continue;
    }
    const parsed = stackSchema.safeParse(data);
    if (!parsed.success) {
      for (const issue of parsed.error.issues)
        errors.push(`${name}: ${issue.path.join('.') || '(root)'}: ${issue.message}`);
      continue;
    }
    const stack = parsed.data;
    if (name !== `${stack.slug}.json`)
      errors.push(`${name}: file name must match slug "${stack.slug}"`);
    if (slugs.has(stack.slug))
      errors.push(`${name}: duplicate slug also used by ${slugs.get(stack.slug)}`);
    slugs.set(stack.slug, name);
    for (const id of stack.toolIds)
      if (!known.has(id)) errors.push(`${name}: unknown tool id "${id}"`);
    stacks.push(stack);
  }
  if (errors.length) throw new Error(errors.join('\n'));
  return stacks;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    const stacks = await readStacks();
    console.log(`Stacks valid: ${stacks.length} stacks.`);
  } catch (error) {
    console.error(`Stack validation failed:\n${error.message}`);
    process.exitCode = 1;
  }
}
