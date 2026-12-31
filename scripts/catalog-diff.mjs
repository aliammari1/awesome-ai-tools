#!/usr/bin/env node
// Human-readable catalog diff for pull requests (ALI-263).
// Compares catalog/tools/*.json between two directory roots (base vs PR head). Data only: no PR code is run.
// CLI: node scripts/catalog-diff.mjs --base-root <dir> --head-root <dir> [--readme-drift yes|no|unknown] [--md out.md] [--json out.json]
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { fileURLToPath } from 'node:url';
import { capMarkdown, code, compareToolMaps, loadToolDir, parseArgs } from './intake-lib.mjs';

/** Fields reviewers care about most, shown first and tagged. Others are still diffed. */
export const KEY_FIELDS = {
  url: 'destination',
  category: 'category',
  pricing: 'pricing',
  openSource: 'license',
  status: 'status',
  source: 'provenance',
  provenance: 'provenance',
  metadataSourceUrl: 'evidence',
  lastChecked: 'evidence',
  tags: 'capabilities',
};
const MAX_DETAILED = 40;

export function diffFields(before, after) {
  before ??= {};
  after ??= {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])];
  const rank = (key) => {
    const index = Object.keys(KEY_FIELDS).indexOf(key);
    return index === -1 ? 99 : index;
  };
  return keys
    .filter((key) => !isDeepStrictEqual(before[key], after[key]))
    .sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
    .map((key) => ({ field: key, before: before[key], after: after[key] }));
}

export function diffCatalogs(base, head) {
  const { added, removed, changed } = compareToolMaps(base, head);
  return {
    added: added.map((id) => ({ id, tool: head.get(id) })),
    removed: removed.map((id) => ({ id, tool: base.get(id) })),
    changed: changed
      .map((id) => ({ id, fields: diffFields(base.get(id), head.get(id)) }))
      .filter((change) => change.fields.length),
  };
}

const unset = (value) => (value === undefined ? '_unset_' : code(value));

export function renderDiffMarkdown(diff, { readmeDrift = 'unknown' } = {}) {
  const total = diff.added.length + diff.removed.length + diff.changed.length;
  const lines = ['### Catalog changes', ''];
  if (total === 0) lines.push('No `catalog/tools/*.json` changes in this PR.');
  else {
    lines.push(
      `${diff.added.length} added, ${diff.changed.length} changed, ${diff.removed.length} removed.`,
    );
  }

  const evidence = diff.changed.filter(({ fields }) =>
    fields.some(({ field }) =>
      ['source', 'provenance', 'metadataSourceUrl', 'lastChecked'].includes(field),
    ),
  );
  if (evidence.length) {
    lines.push(
      '',
      `Provenance or evidence fields changed on ${evidence.length} existing entr${evidence.length === 1 ? 'y' : 'ies'}; check they match the PR description.`,
    );
  }

  const drift = {
    yes: 'README.md is **out of sync** with `catalog/`. Run `bun run generate:readme` and commit the result.',
    no: 'README.md is in sync with `catalog/`.',
    unknown: 'README sync was not checked.',
  };
  lines.push(
    '',
    `**Generated files:** ${Object.hasOwn(drift, readmeDrift) ? drift[readmeDrift] : drift.unknown}`,
  );
  let budget = MAX_DETAILED;
  if (diff.added.length) {
    lines.push('', '**Added**', '');
    lines.push(
      '| Entry | Category | Pricing | Open source | Source |',
      '| --- | --- | --- | --- | --- |',
    );
    for (const { id, tool } of diff.added) {
      if (budget-- <= 0) break;
      lines.push(
        `| ${code(id, 60)} ${code(tool.name, 60)} (${code(tool.url, 80)}) | ${code(tool.category, 50)} | ${unset(tool.pricing)} | ${unset(tool.openSource)} | ${unset(tool.source?.kind)} |`,
      );
    }
    if (diff.added.length > MAX_DETAILED)
      lines.push('', `_…and ${diff.added.length - MAX_DETAILED} more added._`);
  }

  if (diff.changed.length) {
    lines.push('', '**Changed**', '');
    for (const { id, fields } of diff.changed) {
      if (budget-- <= 0) {
        lines.push(`_…more changed entries omitted._`);
        break;
      }
      lines.push(`- ${code(id, 60)}`);
      for (const { field, before, after } of fields.slice(0, 12)) {
        const tag = KEY_FIELDS[field] ? ` (${KEY_FIELDS[field]})` : '';
        lines.push(`  - ${code(field, 40)}${tag}: ${unset(before)} → ${unset(after)}`);
      }
      if (fields.length > 12) lines.push(`  - _…${fields.length - 12} more fields_`);
    }
  }

  if (diff.removed.length) {
    lines.push('', '**Removed**', '');
    for (const { id, tool } of diff.removed.slice(0, 20)) {
      lines.push(`- ${code(id, 60)} ${code(tool.name, 60)}`);
    }
    if (diff.removed.length > 20) lines.push(`- _…${diff.removed.length - 20} more removed._`);
  }

  return capMarkdown(lines.join('\n') + '\n');
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  if (['base-root', 'head-root'].some((key) => typeof options[key] !== 'string' || !options[key])) {
    console.error(
      'Usage: catalog-diff.mjs --base-root <dir> --head-root <dir> [--readme-drift yes|no|unknown] [--md file] [--json file]',
    );
    process.exit(2);
  }
  const [base, head] = await Promise.all([
    loadToolDir(path.resolve(options['base-root'])),
    loadToolDir(path.resolve(options['head-root'])),
  ]);
  if (base.problems.length || head.problems.length) {
    for (const [side, data] of Object.entries({ base, head }))
      for (const problem of data.problems) console.error(side, JSON.stringify(problem));
    process.exitCode = 1;
    return;
  }
  const diff = diffCatalogs(base.tools, head.tools);
  const markdown = renderDiffMarkdown(diff, { readmeDrift: options['readme-drift'] });
  if (options.md) await writeFile(options.md, markdown);
  if (options.json) await writeFile(options.json, JSON.stringify(diff, null, 2));
  if (!options.md) process.stdout.write(markdown);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
