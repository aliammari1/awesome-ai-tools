import {
  MAX_COMPARE,
  dimensionsFor,
  isUnknownValue,
  type CompareTool,
  type DimensionDetail,
} from '../lib/compare-dimensions';
import { STORAGE_KEYS, formatCompareMarkdown, rowHasDifferences } from '../lib/workspace';

const KEY = STORAGE_KEYS.COMPARE;

const readStored = () => {
  try {
    const parsed = JSON.parse(localStorage.getItem(KEY) || '[]');
    return Array.isArray(parsed)
      ? parsed.filter((value) => typeof value === 'string').slice(0, MAX_COMPARE)
      : [];
  } catch {
    return [];
  }
};

const writeStored = (ids: string[]) => {
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(0, MAX_COMPARE)));
  } catch {
    /* localStorage can be unavailable in private or locked-down contexts */
  }
};

const td = (value: string, detail: DimensionDetail | null) => {
  const cell = document.createElement('td');
  cell.textContent = value;
  if (isUnknownValue(value)) cell.className = 'compare-unknown';
  if (detail) {
    const note = document.createElement('small');
    note.className = 'compare-source';
    const safe = detail.href && /^https?:\/\//i.test(detail.href) ? detail.href : null;
    if (safe) {
      const link = document.createElement('a');
      link.href = safe;
      link.target = '_blank';
      link.rel = 'noopener noreferrer nofollow';
      link.textContent = detail.text;
      note.append(link);
    } else {
      note.textContent = detail.text;
    }
    cell.append(note);
  }
  return cell;
};

export function initComparePage() {
  const dataNode = document.querySelector<HTMLScriptElement>('#compare-data');
  if (!dataNode) return;

  const allTools = JSON.parse(dataNode.textContent || '[]') as CompareTool[];
  const byId = new Map(allTools.map((tool) => [tool.id, tool]));
  const params = new URLSearchParams(location.search);
  const fromUrl = (params.get('ids') || '')
    .split(',')
    .filter((id) => byId.has(id))
    .slice(0, MAX_COMPARE);

  let currentIds: string[] = fromUrl.length
    ? fromUrl
    : readStored()
        .filter((id) => byId.has(id))
        .slice(0, MAX_COMPARE);

  if (fromUrl.length) writeStored(fromUrl);

  const locale = document.body.dataset.locale || 'en';
  const toolHref = (id: string) => '/' + locale + '/tools/' + encodeURIComponent(id) + '/';

  const flashButtonLabel = (button: HTMLButtonElement, message: string) => {
    button.dataset.defaultLabel ??= button.textContent ?? '';
    const existingTimer = Number(button.dataset.resetTimer || '0');
    if (existingTimer) window.clearTimeout(existingTimer);
    button.textContent = message;
    const timer = window.setTimeout(() => {
      button.textContent = button.dataset.defaultLabel ?? '';
      delete button.dataset.resetTimer;
    }, 2000);
    button.dataset.resetTimer = String(timer);
  };

  const render = () => {
    const ids = currentIds.filter((id) => byId.has(id)).slice(0, MAX_COMPARE);
    const tools = ids.map((id) => byId.get(id)).filter(Boolean) as CompareTool[];

    const empty = document.querySelector<HTMLElement>('#compare-empty');
    const content = document.querySelector<HTMLElement>('#compare-content');
    const grid = document.querySelector<HTMLElement>('#compare-grid');
    const head = document.querySelector<HTMLElement>('#compare-head');
    const body = document.querySelector<HTMLElement>('#compare-body');

    if (!empty || !content || !grid || !head || !body) return;

    empty.hidden = tools.length > 0;
    content.hidden = tools.length === 0;
    grid.style.setProperty('--n', String(tools.length));
    grid.replaceChildren();
    head.replaceChildren();
    body.replaceChildren();

    if (!tools.length) {
      history.replaceState(null, '', location.pathname);
      return;
    }

    tools.forEach((tool) => {
      const card = document.createElement('article');
      card.className = 'tool';
      card.dataset.slot = 'card';
      card.dataset.variant = 'default';
      card.dataset.size = 'md';

      const mark = document.createElement('div');
      mark.className = 'tool-mark';
      mark.setAttribute('aria-hidden', 'true');
      mark.textContent = tool.name
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part[0])
        .join('');

      const body = document.createElement('div');
      body.className = 'tool-body';
      const heading = document.createElement('h3');
      heading.className = 'tool-name';
      const titleLink = document.createElement('a');
      titleLink.href = toolHref(tool.id);
      titleLink.textContent = tool.name;
      heading.append(titleLink);
      const description = document.createElement('p');
      description.className = 'tool-desc';
      description.textContent = tool.description;
      const meta = document.createElement('div');
      meta.className = 'tool-meta';
      meta.textContent = tool.subcategory || tool.category;
      body.append(heading, description, meta);

      const actions = document.createElement('div');
      actions.className = 'tool-actions';

      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'action';
      remove.dataset.slot = 'button';
      remove.dataset.variant = 'secondary';
      remove.dataset.size = 'sm';
      remove.textContent = 'Remove';
      remove.setAttribute('aria-label', 'Remove ' + tool.name + ' from comparison');
      remove.addEventListener('click', () => {
        currentIds = currentIds.filter((id) => id !== tool.id);
        writeStored(currentIds);
        document.dispatchEvent(new CustomEvent('awt:compare-changed'));
        render();
      });

      const visit = document.createElement('a');
      visit.className = 'action action-visit';
      visit.dataset.slot = 'button';
      visit.dataset.variant = 'primary';
      visit.dataset.size = 'sm';
      visit.href = tool.url;
      visit.target = '_blank';
      visit.rel = 'noopener noreferrer nofollow';
      visit.textContent = 'Visit ↗';
      visit.setAttribute('aria-label', 'Visit ' + tool.name + ' (opens in a new tab)');

      actions.append(remove, visit);
      card.append(mark, body, actions);
      grid.append(card);
    });

    const headerRow = document.createElement('tr');
    const blank = document.createElement('th');
    blank.scope = 'col';
    blank.textContent = 'Attribute';
    headerRow.append(blank);
    tools.forEach((tool) => {
      const header = document.createElement('th');
      header.scope = 'col';
      const headerLink = document.createElement('a');
      headerLink.href = toolHref(tool.id);
      headerLink.textContent = tool.name;
      header.append(headerLink);
      headerRow.append(header);
    });
    head.append(headerRow);

    const rows = dimensionsFor(tools);

    const markdownRows: Array<{ label: string; values: string[] }> = [];
    let differing = 0;
    rows.forEach((dimension) => {
      const { label } = dimension;
      const values = tools.map((tool) => dimension.value(tool));
      const details = tools.map((tool) => dimension.detail?.(tool) ?? null);
      // Source and date travel with the value in the Markdown export too.
      markdownRows.push({
        label,
        values: values.map((value, i) => {
          const detail = details[i];
          return detail ? value + ' (' + detail.text + ')' : value;
        }),
      });
      const row = document.createElement('tr');
      const header = document.createElement('th');
      header.scope = 'row';
      header.textContent = label;
      if (rowHasDifferences(values)) {
        differing += 1;
        row.className = 'compare-diff';
        const flag = document.createElement('span');
        flag.className = 'compare-flag';
        flag.textContent = 'Differs';
        header.append(flag);
      }
      row.append(header);
      values.forEach((cell, i) => row.append(td(cell, details[i] ?? null)));
      body.append(row);
    });

    const summary = document.querySelector<HTMLElement>('#compare-summary');
    if (summary) {
      summary.textContent =
        tools.length < 2
          ? 'Add one more tool to see what differs.'
          : differing + ' of ' + rows.length + ' rows differ.';
    }

    const copy = document.querySelector<HTMLButtonElement>('#compare-copy');
    if (copy) {
      copy.onclick = async () => {
        const markdown = formatCompareMarkdown(tools, markdownRows);
        try {
          await navigator.clipboard.writeText(markdown);
          flashButtonLabel(copy, 'Copied');
        } catch {
          flashButtonLabel(copy, 'Copy failed');
        }
      };
    }

    const next = new URLSearchParams();
    next.set('ids', ids.join(','));
    history.replaceState(null, '', location.pathname + '?' + next.toString());
  };

  const picker = document.querySelector<HTMLFormElement>('#compare-picker');
  const input = document.querySelector<HTMLInputElement>('#compare-add');
  const status = document.querySelector<HTMLElement>('#compare-status');
  picker?.addEventListener('submit', (event) => {
    event.preventDefault();
    const wanted = (input?.value || '').trim().toLowerCase();
    const match = wanted
      ? (allTools.find(
          (tool) => tool.name.toLowerCase() === wanted || tool.id.toLowerCase() === wanted,
        ) ??
        allTools.find(
          (tool) =>
            tool.name.toLowerCase().startsWith(wanted) || tool.id.toLowerCase().startsWith(wanted),
        ) ??
        allTools.find(
          (tool) =>
            tool.name.toLowerCase().includes(wanted) || tool.id.toLowerCase().includes(wanted),
        ))
      : undefined;
    const say = (message: string) => {
      if (status) status.textContent = message;
    };
    if (!match) return say('No catalog tool matches that name or ID.');
    if (currentIds.includes(match.id)) return say(match.name + ' is already selected.');
    if (currentIds.length >= MAX_COMPARE)
      return say('Up to ' + MAX_COMPARE + ' tools can be compared.');
    currentIds = [...currentIds, match.id];
    writeStored(currentIds);
    document.dispatchEvent(new CustomEvent('awt:compare-changed'));
    if (input) input.value = '';
    say(match.name + ' added.');
    render();
  });
  const onlyDiff = document.querySelector<HTMLInputElement>('#compare-only-diff');
  const wrap = document.querySelector<HTMLElement>('.table-wrap');
  onlyDiff?.addEventListener('change', () => {
    if (wrap) wrap.dataset.onlyDiff = String(onlyDiff.checked);
  });
  document
    .querySelector<HTMLButtonElement>('#compare-link')
    ?.addEventListener('click', async (event) => {
      const button = event.currentTarget as HTMLButtonElement;
      try {
        await navigator.clipboard.writeText(location.href);
        flashButtonLabel(button, 'Link copied');
      } catch {
        flashButtonLabel(button, 'Copy failed');
      }
    });

  document.addEventListener('awt:compare-changed', () => {
    const stored = readStored()
      .filter((id) => byId.has(id))
      .slice(0, MAX_COMPARE);
    try {
      if (localStorage.getItem(KEY) !== null || stored.length > 0) {
        currentIds = stored;
      }
    } catch {
      /* localStorage blocked, preserve in-memory currentIds */
    }
    render();
  });
  render();
}
