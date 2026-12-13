// Validate the complete selection before staging any records. No GitHub writes.
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadToolDir } from './intake-lib.mjs';
import { loadAllowlist } from './find-duplicates.mjs';
import { buildRecord, parseIssueBody, renderPrBody } from './issue-to-record.mjs';

export function prepareBatch(ids, issues, options) {
  if (
    !ids.length ||
    ids.some((i) => !Number.isSafeInteger(i) || i < 1) ||
    new Set(ids).size !== ids.length
  )
    throw new Error('Select unique positive issue numbers.');
  const existing = [...options.existing];
  const entries = [];
  const failures = [];
  for (const number of ids) {
    const issue = issues.find((i) => i.number === number);
    if (
      !issue ||
      typeof issue.author?.login !== 'string' ||
      issue.state === 'CLOSED' ||
      !/^[a-z0-9-]{1,39}$/i.test(issue.author?.login)
    ) {
      failures.push('#' + number + ' is missing, closed or has no eligible author.');
      continue;
    }
    const result = buildRecord(parseIssueBody(issue.body), { ...options, existing, issue: number });
    if (!result.ok) {
      failures.push('#' + number + ' ' + result.errors.join(' '));
      continue;
    }
    existing.push({ id: result.slug, ...result.record });
    entries.push({ number, author: issue.author.login, result });
  }
  if (failures.length) throw new Error(failures.join('\n'));
  return entries;
}

// Paths resolve from `root`; pass the repository root when not running from it.
export async function batchOptions(root = '.') {
  const { tools, problems } = await loadToolDir(root);
  if (problems.length) throw new Error('Resolve catalog errors before staging.');
  return {
    existing: [...tools].map(([id, t]) => ({ ...t, id })),
    categories: readdirSync(join(root, 'catalog/categories'))
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5)),
    config: await loadAllowlist(join(root, '.github/duplicate-allowlist.json')),
  };
}
async function main() {
  // The repository root, so `bun scripts/prepare-batch.mjs` works from any directory.
  const root = fileURLToPath(new URL('..', import.meta.url));
  const issues = JSON.parse(readFileSync(join(root, '.maintainer/inbox.issues.json'), 'utf8'));
  const entries = prepareBatch(process.argv.slice(2).map(Number), issues, await batchOptions(root));
  const dir = mkdtempSync(join(root, '.maintainer/batch-'));
  mkdirSync(join(dir, 'tools'));
  const body = [];
  for (const { number, author, result } of entries) {
    writeFileSync(
      join(dir, 'tools', result.slug + '.json'),
      JSON.stringify(result.record, null, 2) + '\n',
      { flag: 'wx' },
    );
    body.push(
      renderPrBody(result, { issue: number, author }).replace(' (credited via Co-authored-by)', ''),
    );
    for (const warning of result.warnings) console.warn('#' + number, warning);
  }
  writeFileSync(join(dir, 'description.md'), body.join('\n\n'));
  console.log(
    'Staged ' +
      entries.length +
      ' records in ' +
      dir +
      '. Review before copying. The catalog and GitHub are unchanged.',
  );
}
if (process.argv[1] === fileURLToPath(import.meta.url))
  main().catch((e) => {
    console.error(e.message);
    process.exitCode = 1;
  });
