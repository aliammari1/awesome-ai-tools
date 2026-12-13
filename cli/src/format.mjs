export const NOT_RECORDED = 'not recorded';
export const NOTE =
  'Catalog records, not endorsements. Results are unranked (alphabetical); order is not a quality signal. Unknown stays unknown.';

export const useColor = (env = process.env, isTTY = process.stdout.isTTY) =>
  Boolean(isTTY) && !('NO_COLOR' in env && env.NO_COLOR !== '') && env.TERM !== 'dumb';

export const bold = (s, color) => (color ? `\u001b[1m${s}\u001b[22m` : s);
export const dim = (s, color) => (color ? `\u001b[2m${s}\u001b[22m` : s);

/** Catalog text with terminal control characters removed, so a record cannot drive the terminal. */
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
export const clean = (value) => String(value).replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ');

export function show(value) {
  if (value === null || value === undefined || value === '') return NOT_RECORDED;
  if (Array.isArray(value)) return value.length ? clean(value.join(', ')) : NOT_RECORDED;
  if (typeof value === 'boolean') return value ? 'yes' : 'no';
  return clean(value);
}

export function table(rows, columns, { color = false, width = 0 } = {}) {
  const cells = rows.map((r) => columns.map((c) => show(c.get(r))));
  const widths = columns.map((c, i) =>
    Math.min(c.max ?? 40, Math.max(c.label.length, ...cells.map((r) => r[i].length))),
  );
  const cut = (s, w) => (s.length > w ? `${s.slice(0, w - 1)}…` : s.padEnd(w));
  const line = (r) =>
    r
      .map((s, i) => cut(s, widths[i]))
      .join('  ')
      .trimEnd();
  const head = bold(line(columns.map((c) => clean(c.label))), color);
  const out = [head, ...cells.map(line)];
  return width ? out.map((l) => l.slice(0, width)) : out;
}

export function csvEscape(v) {
  let s = Array.isArray(v) ? v.join('|') : v === null || v === undefined ? '' : String(v);
  // A cell a spreadsheet would read as a formula is prefixed so it stays text.
  if (/^\s*[=+\-@]/.test(s) || /^[\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
}
