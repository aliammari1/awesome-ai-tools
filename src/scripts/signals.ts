// Reader-chosen sorting for the Signals table. The server-rendered order is alphabetical and is
// restored whenever the reader sorts by name. Missing values always stay at the end.

const root = document.querySelector<HTMLElement>('[data-signals]');
if (root) init(root);

function init(page: HTMLElement) {
  const body = page.querySelector<HTMLElement>('[data-signals-body]');
  const status = page.querySelector<HTMLElement>('[data-signals-status]');
  const buttons = [...page.querySelectorAll<HTMLButtonElement>('[data-sort]')];
  if (!body || !status) return;
  const rows = [...body.querySelectorAll<HTMLTableRowElement>('tr')];
  let key = 'name';
  let dir: 'asc' | 'desc' = 'asc';

  const value = (row: HTMLElement, k: string): string => row.dataset[k] ?? '';
  const numeric = (k: string) => k === 'stars' || k === 'npmWeekly';

  function apply() {
    const sign = dir === 'asc' ? 1 : -1;
    const sorted = [...rows].sort((a, b) => {
      const av = value(a, key);
      const bv = value(b, key);
      if (!av && !bv) return value(a, 'name').localeCompare(value(b, 'name'), 'en');
      if (!av) return 1;
      if (!bv) return -1;
      const cmp = numeric(key) ? Number(av) - Number(bv) : av.localeCompare(bv, 'en');
      return cmp * sign || value(a, 'name').localeCompare(value(b, 'name'), 'en');
    });
    body!.replaceChildren(...sorted);
    for (const b of buttons) {
      const th = b.closest('th');
      th?.setAttribute(
        'aria-sort',
        b.dataset.sort === key ? (dir === 'asc' ? 'ascending' : 'descending') : 'none',
      );
    }
    const active = buttons.find((b) => b.dataset.sort === key);
    const label = active?.dataset.label ?? 'tool name';
    const observed = active?.dataset.observed;
    status!.textContent =
      key === 'name' && dir === 'asc'
        ? 'Sorted alphabetically by tool name.'
        : `Sorted by ${label}, ${dir === 'asc' ? 'lowest' : 'highest'} first${observed ? `, observed ${observed}` : ''}. This is your sort, not a ranking.`;
  }

  for (const b of buttons) {
    b.addEventListener('click', () => {
      const next = b.dataset.sort ?? 'name';
      if (next === key) dir = dir === 'asc' ? 'desc' : 'asc';
      else {
        key = next;
        dir = next === 'name' ? 'asc' : 'desc';
      }
      apply();
    });
  }
}
