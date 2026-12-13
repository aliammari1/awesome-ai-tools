#!/usr/bin/env node
// Read-only triage of the open submission backlog (ALI-258).
// Classifies open PRs/issues and writes a private .maintainer/inbox report and issue snapshot.
// It never closes, labels or comments; it only runs read-only `gh` list/diff/view commands.
//
//   node scripts/triage-backlog.mjs [--stale-days 60]
//        [--prs prs.json --issues issues.json --diffs diffs.json]   (offline inputs)
//        [--out .maintainer/inbox.md]
//
// Classes: duplicate (URL host or catalog file already listed), malformed (missing required fields or
// legacy README-only path), promotional (one author or one host flooding the queue, promotional
// patterns), stale (> N days without activity), needs-evidence (no official URL / pricing evidence),
// unflagged (none of the above). A submission may carry several flags; `class` is the highest priority one.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { checkSubmission, productKey } from '../src/lib/submission.ts';
import { parseIssueBody } from './issue-to-record.mjs';
import { batchOptions } from './prepare-batch.mjs';
import { contributorReplied, renderInbox } from './maintainer-inbox.mjs';
const { sharedHosts } = JSON.parse(
  readFileSync(new URL('../.github/duplicate-allowlist.json', import.meta.url)),
);
const normalizeHost = (value) => productKey(value, sharedHosts);

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function parseCliArgs(argv = process.argv.slice(2)) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    options: {
      help: { type: 'boolean' },
      'stale-days': { type: 'string' },
      prs: { type: 'string' },
      issues: { type: 'string' },
      diffs: { type: 'string' },
      out: { type: 'string' },
    },
  });
  return values;
}

export async function main(argv = process.argv.slice(2)) {
  const args = parseCliArgs(argv);
  if (args.help)
    return console.log(
      'bun run inbox [--stale-days 60] [--prs prs.json --issues issues.json --diffs diffs.json] [--out .maintainer/inbox.md]',
    );
  if (Boolean(args.prs) !== Boolean(args.issues))
    throw new Error('Pass both --prs and --issues for offline use.');
  const STALE_DAYS = Number(args['stale-days'] ?? 60);
  if (!Number.isSafeInteger(STALE_DAYS) || STALE_DAYS < 1)
    throw new Error('--stale-days must be a positive integer.');
  const NOW = Date.now();
  const gh = (...a) =>
    execFileSync('gh', a, { encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, cwd: root });
  const repoArgs = ['--repo', 'aliammari1/awesome-ai-tools'];

  const load = (file, fallback) => (file ? JSON.parse(readFileSync(file, 'utf8')) : fallback());
  const prs = load(args.prs, () =>
    JSON.parse(
      gh(
        'pr',
        'list',
        ...repoArgs,
        '--state',
        'open',
        '--limit',
        '300',
        '--json',
        'number,title,author,createdAt,updatedAt,body,files,labels,isDraft,comments,reviews',
      ),
    ),
  );
  const issues = load(args.issues, () =>
    JSON.parse(
      gh(
        'issue',
        'list',
        ...repoArgs,
        '--state',
        'open',
        '--limit',
        '300',
        '--json',
        'number,title,author,state,createdAt,updatedAt,labels,body,comments',
      ),
    ),
  );

  // Catalog index: host -> tool slugs, plus slug set.
  const toolsDir = path.join(root, 'catalog/tools');
  const hostToSlugs = new Map();
  const slugs = new Set();
  const names = new Map();
  for (const f of readdirSync(toolsDir).filter((n) => n.endsWith('.json'))) {
    const slug = f.replace(/\.json$/, '');
    slugs.add(slug);
    try {
      const rec = JSON.parse(readFileSync(path.join(toolsDir, f), 'utf8'));
      names.set(String(rec.name ?? '').toLowerCase(), slug);
      const host = normalizeHost(rec.url);
      if (host) hostToSlugs.set(host, [...(hostToSlugs.get(host) ?? []), slug]);
    } catch {
      /* skip unreadable record */
    }
  }

  const diffs =
    args.diffs && existsSync(args.diffs) ? JSON.parse(readFileSync(args.diffs, 'utf8')) : {};
  function prUrls(pr) {
    if (args.prs && !diffs[pr.number]) {
      return (pr.body?.match(/https?:\/\/[^\s)>"`]+/gi) ?? []).filter(
        (url) => !/cubic\.dev|github\.com\/aliammari1/i.test(url),
      );
    }
    if (!diffs[pr.number]) {
      try {
        diffs[pr.number] = gh('pr', 'diff', String(pr.number), ...repoArgs);
      } catch {
        diffs[pr.number] = '';
      }
    }
    const urls = new Set();
    for (const line of diffs[pr.number]
      .split('\n')
      .filter((l) => l.startsWith('+') && !l.startsWith('+++'))) {
      for (const m of line.matchAll(/"url"\s*:\s*"(https?:[^"]+)"|\]\((https?:[^)\s]+)\)/g))
        urls.add(m[1] ?? m[2]);
    }
    return [...urls].filter((u) => !/github\.com\/aliammari1/.test(u));
  }

  const PROMO =
    /\b(best|#1|number one|revolutionary|game[- ]chang|ultimate|free trial|discount|coupon|affiliate|referral|seo|backlink|guest post)\b|[?&](ref|aff|utm_[a-z]+)=/i;

  const submissions = [];
  for (const pr of prs) {
    const flags = [];
    const files = (pr.files ?? []).map((f) => f.path);
    const added = (pr.files ?? []).filter(
      (f) => f.changeType === 'ADDED' && /^catalog\/tools\/.+\.json$/.test(f.path),
    );
    const proposal = added.length > 0 || /^(?:\[?add\]?|submit|new)\b/i.test(pr.title);
    const urls = proposal ? prUrls(pr) : [];
    if (!diffs[pr.number]) flags.push('inspect-diff:diff unavailable, inspect on GitHub');
    const hosts = [...new Set(urls.map(normalizeHost).filter(Boolean))];
    const hit = hosts.filter((h) => hostToSlugs.has(h));
    if (hit.length)
      flags.push(
        `duplicate:host ${hit.join(',')} already listed as ${hit.flatMap((h) => hostToSlugs.get(h)).join(',')}`,
      );
    for (const f of added) {
      if (slugs.has(path.basename(f.path, '.json')))
        flags.push(`duplicate:${f.path} already exists on main`);
    }
    const addMatch = pr.title.match(/^Add\s+(.+?)\s+to\s+/i);
    if (addMatch && names.has(addMatch[1].toLowerCase()))
      flags.push(`duplicate:name "${addMatch[1]}" already listed`);
    if (!proposal) {
      flags.push('not-a-submission');
    } else if (!added.length && pr.files) {
      const touchesReadmeOnly = files.length > 0 && files.every((f) => /^README\.md$/.test(f));
      flags.push(
        touchesReadmeOnly
          ? 'malformed:README-only edit (legacy path, needs catalog/tools record)'
          : 'malformed:no catalog/tools record added',
      );
    }
    if (diffs[pr.number] && !urls.length) flags.push('needs-evidence:no URL found in diff');
    if (PROMO.test(pr.title)) flags.push('promotional:promotional title');
    if (files.some((f) => !/^(README\.md|catalog\/tools\/.+\.json)$/.test(f)))
      flags.push('malformed:touches files outside README/catalog tools');
    if (flags.includes('not-a-submission')) flags.splice(0, flags.length, 'not-a-submission');
    submissions.push({
      kind: 'pr',
      number: pr.number,
      title: pr.title,
      author: pr.author?.login ?? 'ghost',
      created: pr.createdAt,
      updated: pr.updatedAt ?? pr.createdAt,
      hosts: flags.includes('not-a-submission') ? [] : hosts,
      flags,
      draft: !!pr.isDraft,
    });
  }
  for (const is of issues) {
    const flags = [];
    const fields = parseIssueBody(is.body);
    const url = fields.url ?? '';
    const host = checkSubmission(url, sharedHosts).key;
    const labels = (is.labels ?? []).map((l) => l.name);
    const looksLikeSubmission =
      !labels.some((l) =>
        ['help-verify', 'owner-claim', 'tool-update', 'broken-link'].includes(l),
      ) &&
      (labels.includes('tool-submission') ||
        /### Official URL/i.test(is.body ?? '') ||
        /^(add|submit|new)\b/i.test(is.title));
    if (!looksLikeSubmission) {
      submissions.push({
        kind: 'issue',
        number: is.number,
        title: is.title,
        author: is.author?.login ?? 'ghost',
        created: is.createdAt,
        updated: is.updatedAt ?? is.createdAt,
        hosts: [],
        flags: ['not-a-submission'],
        draft: false,
      });
      continue;
    }
    const sameName = names.get(fields.name?.toLowerCase());
    if (sameName) flags.push(`duplicate:name already listed as ${sameName}`);
    if (host && hostToSlugs.has(host))
      flags.push(`duplicate:host ${host} already listed as ${hostToSlugs.get(host).join(',')}`);
    for (const [h, label] of [
      ['name', 'name'],
      ['url', 'official URL'],
      ['category', 'category'],
      ['description', 'description'],
    ]) {
      if (!fields[h] || /^_no response_$/i.test(fields[h]))
        flags.push(`malformed:missing ${label}`);
    }
    if (!fields.affiliation || /^_no response_$/i.test(fields.affiliation))
      flags.push('needs-evidence:no structured affiliation, check the discussion');
    if (labels.includes('needs-evidence')) flags.push('needs-evidence:awaiting contributor');
    if (!url) flags.push('needs-evidence:no official URL');
    else if (!host) flags.push('malformed:official URL not parsable');
    if (PROMO.test(is.title) || PROMO.test(`${url} ${fields.description ?? ''}`))
      flags.push('promotional:promotional wording or tracking parameters');
    submissions.push({
      kind: 'issue',
      number: is.number,
      title: is.title,
      author: is.author?.login ?? 'ghost',
      created: is.createdAt,
      updated: is.updatedAt ?? is.createdAt,
      hosts: host ? [host] : [],
      flags,
      draft: false,
    });
  }

  // Cross-item signals: bulk authors and several open items for one host.
  const byAuthor = new Map();
  const byHost = new Map();
  for (const it of submissions.filter((i) => !i.flags.includes('not-a-submission'))) {
    byAuthor.set(it.author, [...(byAuthor.get(it.author) ?? []), it]);
    for (const h of it.hosts) byHost.set(h, [...(byHost.get(h) ?? []), it]);
  }
  for (const [author, list] of byAuthor) {
    if (list.length >= 3)
      for (const it of list)
        it.flags.push(`bulk-submitter:author ${author} has ${list.length} open submissions`);
  }
  for (const [host, list] of byHost) {
    if (list.length >= 2)
      for (const it of list)
        it.flags.push(
          `duplicate:${list.length} open submissions for ${host} (#${list.map((l) => l.number).join(', #')})`,
        );
  }

  const PRIORITY = [
    'not-a-submission',
    'duplicate',
    'bulk-submitter',
    'promotional',
    'malformed',
    'needs-evidence',
    'inspect-diff',
    'stale',
    'unflagged',
  ];
  const discussions = new Map([...prs, ...issues].map((item) => [item.number, item]));
  const items = submissions.map((it) => {
    const age = Math.floor((NOW - Date.parse(it.created)) / 86400000);
    const idle = Math.floor((NOW - Date.parse(it.updated)) / 86400000);
    if (it.kind === 'issue') {
      const issue = discussions.get(it.number);
      const waiting = issue.labels?.some((l) => l.name === 'needs-evidence');
      if (waiting && idle >= 7 && !it.flags.includes('not-a-submission'))
        it.flags.push(
          'needs-evidence:' +
            (idle >= 14
              ? 'check for response before closing'
              : 'check before sending one reminder'),
        );
    }
    if (idle > STALE_DAYS) it.flags.push(`stale:no activity for ${idle} days`);
    const kinds = new Set(it.flags.map((f) => f.split(':')[0]));
    if (!it.flags.length) kinds.add('unflagged');
    return {
      ...it,
      ageDays: age,
      idleDays: idle,
      kinds: [...kinds],
      class: PRIORITY.find((p) => kinds.has(p)),
      replied: contributorReplied(discussions.get(it.number)),
    };
  });
  items.sort((a, b) => Number(b.replied) - Number(a.replied));
  const counts = {};
  for (const it of items) counts[it.class] = (counts[it.class] ?? 0) + 1;
  const ages = items
    .filter((i) => i.class !== 'not-a-submission')
    .map((i) => i.ageDays)
    .sort((a, b) => a - b);
  const pct = (p) => ages[Math.min(ages.length - 1, Math.floor(ages.length * p))] ?? 0;

  const q = (s) =>
    `"${String(s)
      .replace(/^(\s*[=+@-]|[\t\r])/, "'$1")
      .replace(/"/g, '""')}"`;
  const csv = ['kind,number,class,all_classes,age_days,idle_days,author,title,hosts,flags'].concat(
    items.map((i) =>
      [
        i.kind,
        i.number,
        i.class,
        i.kinds.join('|'),
        i.ageDays,
        i.idleDays,
        i.author,
        q(i.title),
        q(i.hosts.join(' ')),
        q(i.flags.join(' ; ')),
      ].join(','),
    ),
  );
  const md = [];
  md.push('# Open submission backlog triage', '');
  md.push(
    `Generated by \`scripts/triage-backlog.mjs\` on ${new Date(NOW).toISOString().slice(0, 10)} (read-only; nothing was closed, labelled or commented).`,
  );
  md.push(
    'Heuristic classification for a human maintainer: every item needs a person to confirm before any action.',
    '',
  );
  md.push(
    `Open PRs: ${prs.length}. Open issues: ${issues.length}. Stale threshold: ${STALE_DAYS} days without activity.`,
    '',
  );
  md.push(
    '## Summary (highest-priority class per item)',
    '',
    '| Class | Items |',
    '| --- | ---: |',
  );
  for (const p of PRIORITY) if (counts[p]) md.push(`| ${p} | ${counts[p]} |`);
  const flagTotals = {};
  for (const it of items) for (const k of it.kinds) flagTotals[k] = (flagTotals[k] ?? 0) + 1;
  md.push(
    '',
    'Items carrying each flag (an item can have several): ' +
      Object.entries(flagTotals)
        .map(([k, v]) => `${k} ${v}`)
        .join(', ') +
      '.',
    '',
  );
  md.push(
    `Backlog age (days since opened, submissions only): median ${pct(0.5)}, p90 ${pct(0.9)}, oldest ${ages.at(-1) ?? 0}.`,
    '',
  );
  for (const cls of PRIORITY) {
    const list = items.filter((i) => i.class === cls).sort((a, b) => b.ageDays - a.ageDays);
    if (!list.length) continue;
    md.push(
      `## ${cls} (${list.length})`,
      '',
      '| # | Type | Age | Author | Title | Reasons |',
      '| --- | --- | ---: | --- | --- | --- |',
    );
    for (const i of list)
      md.push(
        `| ${i.number} | ${i.kind} | ${i.ageDays}d | ${i.author} | ${i.title.replace(/\|/g, '\\|').slice(0, 70)} | ${i.flags.join('; ').replace(/\|/g, '\\|') || 'none'} |`,
      );
    md.push('');
  }
  md.push(
    '## Suggested maintainer actions',
    '',
    '- duplicate: confirm that both entries are the same product before consolidating.',
    '- malformed: request missing information on one listing issue.',
    '- promotional: review the author history; one record per product, no feature splitting.',
    '- stale: check who owes a response. Never expire a submission awaiting a maintainer.',
    '- unflagged: inspect the product and primary evidence before deciding.',
    '',
  );

  const out = path.resolve(root, typeof args.out === 'string' ? args.out : '.maintainer/inbox.md');
  if (!out.endsWith('.md')) throw new Error('--out must end in .md');
  // Load the catalog first: if it is invalid, fail before any output is written.
  const options = await batchOptions(root);
  process.umask(0o077);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out.slice(0, -3) + '.issues.json', JSON.stringify(issues, null, 2) + '\n', {
    mode: 0o600,
  });
  writeFileSync(out.slice(0, -3) + '.html', renderInbox(items, issues, options));
  writeFileSync(out, md.join('\n'));
  writeFileSync(out.replace(/\.md$/, '.csv'), csv.join('\n') + '\n');
  console.log(`Wrote ${path.relative(root, out)} and .csv`);
  console.log(
    JSON.stringify({ prs: prs.length, issues: issues.length, counts, flagTotals }, null, 2),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  await main();
}
