// Shared helpers for the intake scripts (review-submission, catalog-diff, find-duplicates).
// Everything here treats catalog and PR text as untrusted data: nothing is executed or fetched.
import { isDeepStrictEqual } from 'node:util';
import { lstat, readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

const MAX_FILE_BYTES = 64 * 1024;
const MAX_FILES = 5000;

/**
 * Read every catalog/tools/*.json under `root` into a Map(id -> parsed JSON).
 * Only regular files are read (symlinks are skipped) and unparsable files are reported, not thrown.
 */
export async function loadToolDir(root) {
  const dir = path.join(root, 'catalog', 'tools');
  const tools = new Map();
  const problems = [];
  const entries = await readdir(dir, { withFileTypes: true });
  if (entries.length > MAX_FILES) throw new Error('Catalog exceeds duplicate scan limit');
  for (const entry of entries) {
    if (!entry.name.endsWith('.json')) continue;
    const id = entry.name.slice(0, -5);
    const file = path.join(dir, entry.name);
    const stat = await lstat(file);
    if (!stat.isFile()) {
      problems.push({ id, message: 'not a regular file (symlinks are not allowed)' });
      continue;
    }
    if (stat.size > MAX_FILE_BYTES) {
      problems.push({ id, message: `file larger than ${MAX_FILE_BYTES} bytes` });
      continue;
    }
    try {
      const tool = JSON.parse(await readFile(file, 'utf8'));
      if (!tool || typeof tool !== 'object' || Array.isArray(tool))
        problems.push({ id, message: 'Expected a JSON object' });
      else tools.set(id, tool);
    } catch (error) {
      problems.push({ id, message: `invalid JSON: ${error.message}` });
    }
  }
  return { tools, problems };
}

/** Compare two tool maps. Returns { added, removed, changed } of ids (sorted). */
export function compareToolMaps(base, head) {
  const added = [];
  const removed = [];
  const changed = [];
  for (const [id, tool] of head) {
    if (!base.has(id)) added.push(id);
    else if (!isDeepStrictEqual(base.get(id), tool)) changed.push(id);
  }
  for (const id of base.keys()) if (!head.has(id)) removed.push(id);
  return { added: added.sort(), removed: removed.sort(), changed: changed.sort() };
}

/**
 * Render an untrusted value as a safe inline code span: no backticks, no newlines,
 * bounded length. Code spans never trigger @mentions, autolinks, HTML, or issue refs.
 */
export function code(value, max = 120) {
  if (value === undefined) return '_unset_';
  if (value === null) return '`null`';
  let text = typeof value === 'string' ? value : JSON.stringify(value);
  text = text
    // eslint-disable-next-line no-control-regex -- strip control characters from untrusted text
    .replace(/[\u0000-\u001f\u007f`|]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (text.length > max) text = `${text.slice(0, max - 1)}…`;
  return `\`${text}\``;
}

export const COMMENT_MARKER = '<!-- awesome-ai-tools:pr-report -->';
export const MAX_COMMENT_CHARS = 20000;

/** Hard cap for any generated markdown. */
export function capMarkdown(text, max = MAX_COMMENT_CHARS) {
  if (text.length <= max) return text;
  return `${text.slice(0, max - 60)}\n\n_Report truncated to keep this comment short._\n`;
}

export function parseArgs(argv) {
  const options = { _: [] };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith('--')) {
      const [key, inline] = arg.slice(2).split(/=(.*)/s);
      if (inline !== undefined) options[key] = inline;
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) options[key] = argv[++i];
      else options[key] = true;
    } else options._.push(arg);
  }
  return options;
}
