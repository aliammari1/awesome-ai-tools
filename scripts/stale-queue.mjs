// Rolling stale-verification queue. Usage:
//   bun scripts/stale-queue.mjs [--limit 25] [--stale-days 180] [--today YYYY-MM-DD]
//                               [--format md|json|both] [--out-dir DIR]
// Without --out-dir the markdown (or JSON with --format json) goes to stdout.
// The queue is a maintenance list ordered by age, NOT a quality ranking of tools.
import { mkdir, writeFile } from 'node:fs/promises';
import { readCatalog } from './catalog.mjs';
import { QUEUE_NOTE, STALE_DAYS, buildQueue, todayIso } from '../src/lib/health.ts';

const REPO = 'https://github.com/aliammari1/awesome-ai-tools';

function parseArgs(argv) {
  const opts = { limit: 25, staleDays: STALE_DAYS, today: todayIso(), format: 'md', outDir: null };
  for (let i = 0; i < argv.length; i++) {
    const [flag, inline] = argv[i].split('=');
    const value = () => inline ?? argv[++i];
    if (flag === '--limit') opts.limit = Number(value());
    else if (flag === '--stale-days') opts.staleDays = Number(value());
    else if (flag === '--today') opts.today = value();
    else if (flag === '--format') opts.format = value();
    else if (flag === '--out-dir') opts.outDir = value();
    else throw new Error(`Unknown option ${flag}`);
  }
  if (!Number.isInteger(opts.limit) || opts.limit < 1)
    throw new Error('--limit must be a positive integer');
  if (!Number.isInteger(opts.staleDays) || opts.staleDays < 1)
    throw new Error('--stale-days must be a positive integer');
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(opts.today) ||
    !Number.isFinite(Date.parse(opts.today)) ||
    new Date(opts.today).toISOString().slice(0, 10) !== opts.today
  )
    throw new Error('--today must be YYYY-MM-DD');
  if (!['md', 'json', 'both'].includes(opts.format))
    throw new Error('--format must be md, json or both');
  return opts;
}

export function renderMarkdown(queue, opts) {
  const lines = [
    `# Verification queue (${opts.today})`,
    '',
    `> ${QUEUE_NOTE}`,
    '',
    `Threshold: a record is in the queue when it has no recorded check date or its check date is more than ${opts.staleDays} days old. ` +
      `${queue.total} records qualify; this batch lists the ${queue.items.length} oldest. ` +
      'Pricing changes fastest, so treat it as the most important re-check. Records have a single `lastChecked` date, so one verification pass covers every field below.',
    '',
  ];
  for (const item of queue.items) {
    const age = item.lastChecked
      ? `last checked ${item.lastChecked} (${item.daysSinceCheck} days ago)`
      : `never checked, added ${item.added}`;
    lines.push(`- [ ] **${item.name}** (\`${item.id}\`, ${item.category}): ${age}`);
    lines.push(
      `  - Official site: ${item.url} | [Edit record](${REPO}/edit/main/${item.recordPath})`,
    );
    for (const task of item.tasks) lines.push(`  - [ ] ${task}`);
  }
  lines.push(
    '',
    'When you verify a record, update `lastChecked` (and `metadataSourceUrl` when you have evidence). See CONTRIBUTING.md.',
    '',
  );
  return lines.join('\n');
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const { tools } = await readCatalog();
  const queue = buildQueue(tools, opts);
  const json =
    JSON.stringify(
      { generated: opts.today, staleDays: opts.staleDays, note: QUEUE_NOTE, ...queue },
      null,
      2,
    ) + '\n';
  const md = renderMarkdown(queue, opts);
  if (opts.outDir) {
    await mkdir(opts.outDir, { recursive: true });
    if (opts.format !== 'json') await writeFile(`${opts.outDir}/stale-queue.md`, md);
    if (opts.format !== 'md') await writeFile(`${opts.outDir}/stale-queue.json`, json);
  } else {
    process.stdout.write(
      opts.format === 'json' ? json : opts.format === 'both' ? md + '\n' + json : md,
    );
  }
}

if (import.meta.main ?? process.argv[1]?.endsWith('stale-queue.mjs')) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
