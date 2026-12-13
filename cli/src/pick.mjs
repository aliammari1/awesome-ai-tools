// `aitools pick`: optional interactive fuzzy picker. Zero dependencies (node:readline raw mode).
// Needs a TTY on stdin and stdout; otherwise it falls back to plain `search` output.
import { spawn } from 'node:child_process';
import { emitKeypressEvents, clearScreenDown, moveCursor, cursorTo } from 'node:readline';
import { bold, dim, show } from './format.mjs';

const byName = (a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id);
export const VISIBLE_ROWS = 10;

/** Subsequence score: higher is better, -1 means no match. Rewards runs and word starts. */
export function fuzzyScore(query, text) {
  const q = query.toLowerCase();
  const t = text.toLowerCase();
  if (!q) return 0;
  let score = 0;
  let from = 0;
  let run = 0;
  for (const ch of q) {
    const at = t.indexOf(ch, from);
    if (at === -1) return -1;
    run = at === from && from > 0 ? run + 1 : 0;
    score +=
      1 + run * 2 + (at === 0 || /[\s\-_/]/.test(t[at - 1]) ? 3 : 0) - Math.min(at - from, 3) * 0.1;
    from = at + 1;
  }
  return score;
}

/** Filter by the searchable text. An empty query keeps the alphabetical catalog order. */
export function fuzzyFilter(tools, query) {
  const q = query.trim();
  if (!q) return [...tools].sort(byName);
  return tools
    .map((tool) => {
      const name = fuzzyScore(q, tool.name);
      const hay = fuzzyScore(
        q,
        `${tool.id} ${tool.categoryName ?? ''} ${tool.subcategory?.name ?? ''}`,
      );
      return { tool, score: Math.max(name >= 0 ? name + 4 : -1, hay) };
    })
    .filter((entry) => entry.score >= 0)
    .sort((a, b) => b.score - a.score || byName(a.tool, b.tool))
    .map((entry) => entry.tool);
}

export function initialState(tools) {
  return { tools, query: '', index: 0, matches: fuzzyFilter(tools, '') };
}

/** Pure key reducer. Returns the next state, or { done: 'show'|'open'|'copy'|'cancel' }. */
export function reduce(state, key = {}) {
  const { name, ctrl, sequence } = key;
  if (name === 'escape' || (ctrl && (name === 'c' || name === 'd')))
    return { ...state, done: 'cancel' };
  const selectable = state.matches.length > 0;
  if (name === 'return' || name === 'enter') return selectable ? { ...state, done: 'show' } : state;
  if (ctrl && name === 'o') return selectable ? { ...state, done: 'open' } : state;
  if (ctrl && name === 'y') return selectable ? { ...state, done: 'copy' } : state;
  const last = Math.max(0, state.matches.length - 1);
  if (name === 'up' || (ctrl && (name === 'p' || name === 'k')))
    return { ...state, index: state.index <= 0 ? last : state.index - 1 };
  if (name === 'down' || (ctrl && (name === 'n' || name === 'j')))
    return { ...state, index: state.index >= last ? 0 : state.index + 1 };
  if (name === 'pageup') return { ...state, index: Math.max(0, state.index - VISIBLE_ROWS) };
  if (name === 'pagedown') return { ...state, index: Math.min(last, state.index + VISIBLE_ROWS) };
  let query = state.query;
  if (name === 'backspace') query = query.slice(0, -1);
  else if (ctrl && name === 'u') query = '';
  else if (!ctrl && sequence && sequence.length === 1 && sequence >= ' ' && sequence !== '\u007f')
    query += sequence;
  else return state;
  return { ...state, query, index: 0, matches: fuzzyFilter(state.tools, query) };
}

/** Catalog text with terminal control characters removed, so a record cannot drive the terminal. */
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const clean = (value) => String(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');

/** Screen lines for a state. Colour only decorates; the selected row is marked with "> ". */
export function render(state, { color = false, columns = 80, rows = VISIBLE_ROWS } = {}) {
  const fit = (raw) => {
    const s = clean(raw);
    return s.length > columns - 1 ? `${s.slice(0, Math.max(0, columns - 2))}…` : s;
  };
  const lines = [fit(`${bold('Search', color)} > ${state.query}`)];
  const total = state.matches.length;
  lines.push(
    dim(
      fit(
        `${total} of ${state.tools.length} records | enter show, ^o open site, ^y copy URL, esc quit`,
      ),
      color,
    ),
  );
  const start = Math.max(0, Math.min(state.index - Math.floor(rows / 2), total - rows));
  for (let i = start; i < Math.min(total, start + rows); i++) {
    const t = state.matches[i];
    const text = fit(
      `${i === state.index ? '> ' : '  '}${t.name}  ${dim(`(${t.categoryName})`, false)}`,
    );
    lines.push(i === state.index ? bold(text, color) : text);
  }
  if (total === 0) lines.push('  No matching records.');
  const current = state.matches[state.index];
  if (current) {
    lines.push('');
    lines.push(fit(dim(`${current.id}: ${current.url}`, color)));
    lines.push(fit(show(current.description)));
    lines.push(
      fit(
        `Open source: ${show(current.openSource)} | Pricing: ${show(current.pricing)} | Last checked: ${show(current.lastChecked)}`,
      ),
    );
  }
  return lines;
}

/**
 * Open a URL with the platform opener. Never rejects; resolves false when the opener could not
 * start. On Windows no shell is involved, so `&` in a query string stays part of the URL.
 */
export function openUrl(url, platform = process.platform, spawnImpl = spawn) {
  if (!/^https:\/\/[^\s"]+$/.test(url)) return Promise.resolve(false);
  const [cmd, args] =
    platform === 'darwin'
      ? ['open', [url]]
      : platform === 'win32'
        ? ['rundll32', ['url.dll,FileProtocolHandler', url]]
        : ['xdg-open', [url]];
  return new Promise((resolve) => {
    try {
      const child = spawnImpl(cmd, args, { stdio: 'ignore', detached: true });
      child.once('error', () => resolve(false));
      child.once('spawn', () => {
        child.unref?.();
        resolve(true);
      });
    } catch {
      resolve(false);
    }
  });
}

/** OSC 52 asks the terminal to set the clipboard. Terminals without support ignore it. */
export const copySequence = (text) => `\u001b]52;c;${Buffer.from(text).toString('base64')}\u0007`;

export const canPick = (stdin = process.stdin, stdout = process.stdout) =>
  Boolean(stdin.isTTY && stdout.isTTY && typeof stdin.setRawMode === 'function');

/** Runs the interactive loop. Resolves with { tool, action } or null when cancelled. */
export function interactivePick(
  tools,
  { stdin = process.stdin, stdout = process.stdout, color = false, query = '' } = {},
) {
  return new Promise((resolve) => {
    let state = initialState(tools);
    if (query) state = { ...state, query, matches: fuzzyFilter(tools, query) };
    let drawn = 0;
    const draw = () => {
      if (drawn) {
        moveCursor(stdout, 0, -drawn);
        cursorTo(stdout, 0);
        clearScreenDown(stdout);
      }
      // Header 2 + preview 4 lines; keep the whole screen inside the terminal so nothing scrolls.
      const rows = Math.max(1, Math.min(VISIBLE_ROWS, (stdout.rows || 24) - 7));
      const lines = render(state, { color, columns: stdout.columns || 80, rows });
      stdout.write(lines.join('\n'));
      drawn = lines.length - 1;
    };
    const finish = (value) => {
      stdin.off('keypress', onKey);
      stdin.setRawMode(false);
      stdin.pause();
      if (drawn) {
        moveCursor(stdout, 0, -drawn);
        cursorTo(stdout, 0);
        clearScreenDown(stdout);
      }
      resolve(value);
    };
    const onKey = (_str, key = {}) => {
      state = reduce(state, key);
      if (state.done)
        return finish(
          state.done === 'cancel' ? null : { tool: state.matches[state.index], action: state.done },
        );
      draw();
    };
    emitKeypressEvents(stdin);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.on('keypress', onKey);
    draw();
  });
}
