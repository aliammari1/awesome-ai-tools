import {
  directoryQuery,
  matchTool,
  parseIntent,
  type Constraint,
  type Taxonomy,
  type ToolRecord,
} from '../lib/find-intent';

const MAX_SHOWN = 60;
const MAX_NEAR = 12;

const root = document.querySelector<HTMLElement>('[data-find]');
if (root) init(root);

function init(page: HTMLElement) {
  const q = <T extends HTMLElement>(sel: string) => page.querySelector<T>(sel)!;
  const taxonomy = JSON.parse(
    document.getElementById('find-taxonomy')?.textContent || '{}',
  ) as Taxonomy;
  const prefix = page.dataset.prefix ?? '/en';

  const form = q<HTMLFormElement>('[data-find-form]');
  const input = q<HTMLInputElement>('[data-find-input]');
  const understood = q('[data-find-understood]');
  const chips = q('[data-find-chips]');
  const notes = q('[data-find-notes]');
  const ignoredBox = q('[data-find-ignored]');
  const ignoredList = q('[data-find-ignored-list]');
  const count = q('[data-find-count]');
  const directory = q<HTMLAnchorElement>('[data-find-directory]');
  const results = q('[data-find-results]');
  const nearWrap = q('[data-find-near-wrap]');
  const near = q('[data-find-near]');
  const pool = q('[data-find-pool]');

  const cards = [...pool.querySelectorAll<HTMLElement>('[data-tool-card]')].map((el) => ({
    el,
    record: {
      name: el.querySelector('[data-tool-title]')?.textContent?.trim() ?? '',
      description: el.querySelector('[data-tool-desc]')?.textContent?.trim() ?? '',
      category: el.dataset.category ?? '',
      subcategory: el.dataset.subcategory ?? '',
      pricing: el.dataset.pricing ?? 'unknown',
      tags: (el.dataset.tags ?? '').split(/\s+/).filter(Boolean),
      openSource: (el.dataset.openSource ?? 'unknown') as ToolRecord['openSource'],
      protocols: (el.dataset.protocols ?? '').split(/\s+/).filter(Boolean),
      platforms: (el.dataset.platforms ?? '').split(/\s+/).filter(Boolean),
      hasPrivacy: el.dataset.hasPrivacy === 'true',
    } satisfies ToolRecord,
  }));

  let query = '';
  const removed = new Set<string>();
  const extra: Constraint[] = [];

  const el = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  const returnToPool = (container: HTMLElement) => {
    for (const card of [...container.querySelectorAll<HTMLElement>('[data-tool-card]')]) {
      card.querySelector('.find-why')?.remove();
      pool.append(card);
    }
  };

  const explain = (card: HTMLElement, met: Constraint[], unmet: Constraint[]) => {
    const body = card.querySelector('.tool-body');
    if (!body) return;
    const why = el('p', 'find-why');
    if (met.length)
      why.append(el('span', undefined, 'Matches: ' + met.map((c) => c.label).join(', ')));
    if (unmet.length) {
      why.append(el('span', 'find-unmet', 'Not met: ' + unmet.map((c) => c.label).join(', ')));
    }
    body.append(why);
  };

  const syncUrl = () => {
    const url = new URL(window.location.href);
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    window.history.replaceState(null, '', url);
  };

  function render() {
    returnToPool(results);
    returnToPool(near);
    chips.replaceChildren();
    ignoredList.replaceChildren();
    notes.textContent = '';
    nearWrap.hidden = true;

    const parse = parseIntent(query, taxonomy);
    const active = [...parse.constraints.filter((c) => !removed.has(c.id)), ...extra];
    const shownIgnored = parse.ignored.filter(
      (item) => !extra.some((c) => c.value === item.searchable),
    );

    understood.hidden = active.length === 0;
    for (const c of active) {
      const item = el('li');
      const button = el('button', 'find-chip', c.label);
      button.type = 'button';
      button.title = 'From “' + c.phrase + '”. Remove this filter.';
      button.setAttribute('aria-label', 'Remove filter: ' + c.label);
      button.append(el('span', 'find-chip-x', '×'));
      button.addEventListener('click', () => {
        const at = extra.findIndex((x) => x.id === c.id);
        if (at >= 0) extra.splice(at, 1);
        else removed.add(c.id);
        render();
      });
      item.append(button);
      chips.append(item);
    }
    notes.textContent = parse.notes.join(' ');

    ignoredBox.hidden = shownIgnored.length === 0;
    for (const item of shownIgnored) {
      const li = el('li');
      li.append(el('span', undefined, item.reason + ' '));
      if (item.searchable) {
        const button = el('button', 'find-link', 'Search names and descriptions for it instead');
        button.type = 'button';
        button.addEventListener('click', () => {
          for (const word of item.searchable!.split(' ')) {
            const id = 'text:' + word;
            if (!extra.some((c) => c.id === id))
              extra.push({
                id,
                kind: 'text',
                value: word,
                label: `Mentions “${word}”`,
                phrase: word,
              });
          }
          render();
        });
        li.append(button);
      }
      ignoredList.append(li);
    }

    if (active.length === 0) {
      directory.hidden = true;
      count.textContent = query.trim()
        ? 'I could not map any words to a recorded field. Try a domain (video, coding), “open source”, a price type (free, paid) or a tag.'
        : 'Type a sentence above. Matching uses only the catalog’s recorded fields: domain, type, open source, pricing and tags, plus words in names and descriptions.';
      syncUrl();
      return;
    }

    const full: Array<{ el: HTMLElement; met: Constraint[]; unmet: Constraint[] }> = [];
    const close: typeof full = [];
    for (const card of cards) {
      const m = matchTool(card.record, active);
      if (m.full) full.push({ el: card.el, ...m });
      else if (m.unmet.length === 1 && m.met.length > 0) close.push({ el: card.el, ...m });
    }
    for (const entry of full.slice(0, MAX_SHOWN)) {
      explain(entry.el, entry.met, entry.unmet);
      results.append(entry.el);
    }
    if (full.length < MAX_NEAR) {
      for (const entry of close.slice(0, MAX_NEAR)) {
        explain(entry.el, entry.met, entry.unmet);
        near.append(entry.el);
      }
      nearWrap.hidden = close.length === 0;
    }

    const noun = full.length === 1 ? 'tool matches' : 'tools match';
    count.textContent =
      full.length === 0
        ? 'No tool in the catalog meets every filter. Remove a chip to widen the search.'
        : `${full.length} ${noun} every filter` +
          (full.length > MAX_SHOWN ? `, showing the first ${MAX_SHOWN}` : '') +
          '. Different values of the same filter count as alternatives.';

    const dq = directoryQuery(active);
    directory.hidden = !dq;
    if (dq) directory.href = prefix + '/?q=' + encodeURIComponent(dq) + '#directory';
    syncUrl();
  }

  const run = (value: string) => {
    query = value.trim();
    removed.clear();
    extra.length = 0;
    input.value = value;
    render();
  };

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    run(input.value);
  });
  input.addEventListener('input', () => {
    // Live as you type, without resetting chips the person already removed for this sentence.
    query = input.value.trim();
    render();
  });
  for (const button of page.querySelectorAll<HTMLElement>('[data-find-example]'))
    button.addEventListener('click', () => run(button.dataset.findExample ?? ''));

  const initial = new URLSearchParams(window.location.search).get('q');
  if (initial) run(initial);
}
