import {
  DEFAULT_VISIBLE_SLOTS,
  NOT_RECORDED,
  factRows,
  passesConstraints,
  rowIsEmpty,
  slotIdFor,
  stackJson,
  stackMarkdown,
  whyLine,
  type BuilderGoal,
  type BuilderSlot,
  type BuilderTool,
  type Constraints,
  type Pick,
} from '../lib/builder';
import {
  MAX_SHARE_FRAGMENT,
  buildShareFragment,
  looksLikeShare,
  parseShareFragment,
  sanitizeTitle,
} from '../lib/share';
import { STORAGE_KEYS, type NamedList } from '../lib/workspace';

interface BuilderData {
  goals: BuilderGoal[];
  tools: BuilderTool[];
  categories: Record<string, string>;
}

// astrocraft Toaster observes appended [data-slot="toast"] nodes and arms the timer.
const toast = (message: string) => {
  const region = document.querySelector<HTMLElement>('[data-toast-region]');
  if (!region) return;
  const node = document.createElement('div');
  node.dataset.slot = 'toast';
  node.dataset.variant = 'info';
  node.dataset.duration = '2800';
  node.textContent = message;
  region.append(node);
};

const el = <T extends HTMLElement>(tag: string, className?: string, text?: string): T => {
  const node = document.createElement(tag) as T;
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function initBuilder() {
  const dataNode = document.querySelector<HTMLScriptElement>('#sb-data');
  const goalSelect = document.querySelector<HTMLSelectElement>('#sb-goal');
  const pricingSelect = document.querySelector<HTMLSelectElement>('#sb-pricing');
  const ossBox = document.querySelector<HTMLInputElement>('#sb-oss');
  const slotsEl = document.querySelector<HTMLElement>('#sb-slots');
  const addWrap = document.querySelector<HTMLElement>('#sb-add-slot');
  const addSelect = document.querySelector<HTMLSelectElement>('#sb-add-slot-select');
  if (!dataNode || !goalSelect || !pricingSelect || !ossBox || !slotsEl || !addWrap || !addSelect)
    return;

  const data = JSON.parse(dataNode.textContent || '{}') as BuilderData;
  const toolsById = new Map(data.tools.map((tool) => [tool.id, tool]));
  const goalsById = new Map(data.goals.map((goal) => [goal.id, goal]));
  const nameCollator = new Intl.Collator('en');
  const pageUrl = () => location.origin + location.pathname;

  let goal: BuilderGoal = data.goals[0]!;
  let visible: string[] = [];
  const picks = new Map<string, string>(); // slotId -> toolId

  const constraints = (): Constraints => ({
    openSourceOnly: ossBox.checked,
    pricing: (pricingSelect.value as Constraints['pricing']) || '',
  });
  const slotById = (id: string) => goal.slots.find((slot) => slot.id === id);

  const chosen = (): Pick[] =>
    visible.flatMap((slotId) => {
      const slot = slotById(slotId);
      const tool = toolsById.get(picks.get(slotId) ?? '');
      return slot && tool ? [{ slotId, slotLabel: slot.label, tool }] : [];
    });
  const title = () => sanitizeTitle(goal.label + ' stack');

  const optionsFor = (slot: BuilderSlot): BuilderTool[] => {
    const current = picks.get(slot.id);
    return slot.toolIds
      .map((id) => toolsById.get(id))
      .filter((tool): tool is BuilderTool => Boolean(tool))
      .filter((tool) => tool.id === current || passesConstraints(tool, constraints()))
      .sort((a, b) => nameCollator.compare(a.name, b.name));
  };

  const syncHash = () => {
    const picked = chosen();
    const hash = picked.length
      ? buildShareFragment(
          title(),
          picked.map((p) => p.tool.id),
        ) +
        '&g=' +
        encodeURIComponent(goal.id)
      : '';
    history.replaceState(null, '', location.pathname + location.search + hash);
  };

  const renderSlots = () => {
    // Re-rendering replaces the controls; put keyboard focus back on the same slot afterwards.
    const focusedSlot =
      document.activeElement instanceof HTMLSelectElement
        ? document.activeElement.dataset.slotId
        : undefined;
    slotsEl.replaceChildren();
    for (const slotId of visible) {
      const slot = slotById(slotId);
      if (!slot) continue;
      const options = optionsFor(slot);
      const item = el<HTMLLIElement>('li', 'sb-slot');
      const head = el('div', 'sb-slot-head');
      head.append(el('h3', 'sb-slot-title', slot.label));
      const remove = el<HTMLButtonElement>('button', 'sb-link', 'Remove slot');
      remove.type = 'button';
      remove.addEventListener('click', () => {
        visible = visible.filter((id) => id !== slotId);
        picks.delete(slotId);
        update();
      });
      head.append(remove);
      item.append(head);
      item.append(
        el(
          'p',
          'sb-slot-meta',
          options.length +
            ' of ' +
            slot.toolIds.length +
            ' recorded ' +
            (slot.toolIds.length === 1 ? 'tool' : 'tools') +
            ' · ' +
            slot.categoryName,
        ),
      );
      const label = el<HTMLLabelElement>('label', 'sb-field');
      label.append(el('span', 'sb-label', 'Tool for ' + slot.label));
      const wrap = el('div', 'sb-select');
      const select = el<HTMLSelectElement>('select');
      select.append(
        new Option(options.length ? 'Choose a tool' : 'No tool matches the filters', ''),
      );
      for (const tool of options) select.append(new Option(tool.name, tool.id));
      select.value = picks.get(slotId) ?? '';
      select.dataset.slotId = slotId;
      select.addEventListener('change', () => {
        if (select.value) picks.set(slotId, select.value);
        else picks.delete(slotId);
        update();
      });
      wrap.append(select);
      label.append(wrap);
      item.append(label);
      const tool = toolsById.get(picks.get(slotId) ?? '');
      if (tool) {
        const why = el('p', 'sb-why');
        why.append(document.createTextNode(whyLine(slot.label, slot.categoryName) + ' '));
        const link = el<HTMLAnchorElement>('a', undefined, 'Official site');
        link.href = tool.url;
        link.rel = 'noopener noreferrer';
        link.target = '_blank';
        why.append(link);
        item.append(why);
      }
      slotsEl.append(item);
    }
    if (focusedSlot) {
      slotsEl
        .querySelector<HTMLSelectElement>(`select[data-slot-id="${CSS.escape(focusedSlot)}"]`)
        ?.focus();
    }

    const hidden = goal.slots.filter((slot) => !visible.includes(slot.id));
    addWrap.hidden = hidden.length === 0;
    addSelect.replaceChildren(new Option('Choose a slot', ''));
    for (const slot of hidden) {
      addSelect.append(
        new Option(
          slot.label + ' (' + slot.toolIds.length + ' tools, ' + slot.categoryName + ')',
          slot.id,
        ),
      );
    }
    const summary = document.querySelector<HTMLElement>('#sb-slots-summary');
    if (summary) {
      summary.textContent =
        goal.slots.length === 0
          ? 'No tool in the catalog matches this goal yet.'
          : 'Showing ' +
            visible.length +
            ' of ' +
            goal.slots.length +
            ' slots recorded for this goal. One tool per slot; leave a slot empty to skip it.';
    }
  };

  const renderTable = () => {
    const picked = chosen();
    const empty = document.querySelector<HTMLElement>('#sb-empty');
    const result = document.querySelector<HTMLElement>('#sb-result');
    const thead = document.querySelector<HTMLElement>('#sb-thead');
    const tbody = document.querySelector<HTMLElement>('#sb-tbody');
    const hideEmpty = document.querySelector<HTMLInputElement>('#sb-hide-empty');
    if (!empty || !result || !thead || !tbody) return;
    empty.hidden = picked.length > 0;
    result.hidden = picked.length === 0;
    if (picked.length === 0) return;

    const headRow = el('tr');
    const corner = el<HTMLTableCellElement>('th', undefined, 'Slot');
    corner.scope = 'col';
    headRow.append(corner);
    for (const pick of picked) {
      const th = el<HTMLTableCellElement>('th');
      th.scope = 'col';
      th.append(el('span', 'sb-col-slot', pick.slotLabel));
      const link = el<HTMLAnchorElement>('a', 'sb-col-name', pick.tool.name);
      link.href = pick.tool.url;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      th.append(link);
      headRow.append(th);
    }
    thead.replaceChildren(headRow);

    const tools = picked.map((p) => p.tool);
    const rows = factRows.filter((row) => !(hideEmpty?.checked && rowIsEmpty(row, tools)));
    tbody.replaceChildren();
    for (const row of rows) {
      const tr = el('tr');
      const th = el<HTMLTableCellElement>('th', undefined, row.label);
      th.scope = 'row';
      tr.append(th);
      const values = tools.map((tool) => row.value(tool));
      const differs = new Set(values).size > 1;
      if (differs) tr.className = 'is-diff';
      for (const value of values) {
        const td = el(
          'td',
          value === NOT_RECORDED || value === 'Not verified' ? 'is-gap' : '',
          value,
        );
        tr.append(td);
      }
      tbody.append(tr);
    }
  };

  const update = () => {
    renderSlots();
    renderTable();
    syncHash();
  };

  const selectGoal = (next: BuilderGoal, keepPicks: boolean) => {
    goal = next;
    goalSelect.value = next.id;
    if (!keepPicks) picks.clear();
    const keep = [...picks.keys()].filter((id) => slotById(id));
    visible = [...new Set([...keep, ...goal.slots.map((s) => s.id)])].slice(
      0,
      Math.max(DEFAULT_VISIBLE_SLOTS, keep.length),
    );
    for (const id of [...picks.keys()]) if (!slotById(id)) picks.delete(id);
    const rule = document.querySelector<HTMLElement>('#sb-rule');
    if (rule) rule.textContent = goal.description + ' Selection rule: ' + goal.rule + '.';
  };

  // Restore from a share link. The fragment is untrusted: ids are checked against the catalog.
  const restore = () => {
    if (!looksLikeShare(location.hash)) return;
    const parsed = parseShareFragment(location.hash, new Set(toolsById.keys()));
    if (!parsed.ok) {
      toast('That share link could not be read.');
      return;
    }
    const wanted = new URLSearchParams(location.hash.slice(1)).get('g') ?? '';
    const slotKeys = parsed.ids.map((id) => {
      const tool = toolsById.get(id)!;
      return slotIdFor(tool.c, tool.s);
    });
    const coverage = (candidate: BuilderGoal) =>
      slotKeys.filter((key) => candidate.slots.some((slot) => slot.id === key)).length;
    const requested = goalsById.get(wanted);
    const best =
      requested && coverage(requested) > 0
        ? requested
        : data.goals.reduce((a, b) => (coverage(b) > coverage(a) ? b : a), data.goals[0]!);
    if (coverage(best) === 0) {
      toast('None of the tools in that link fit a builder goal.');
      return;
    }
    goal = best;
    for (const [index, id] of parsed.ids.entries()) {
      const key = slotKeys[index]!;
      if (goal.slots.some((slot) => slot.id === key) && !picks.has(key)) picks.set(key, id);
    }
    if (parsed.ignored > 0) toast(parsed.ignored + ' entries in the link were not recognised.');
  };

  restore();
  selectGoal(goal, picks.size > 0);
  update();

  goalSelect.addEventListener('change', () => {
    const next = goalsById.get(goalSelect.value);
    if (!next) return;
    selectGoal(next, false);
    update();
  });
  pricingSelect.addEventListener('change', update);
  ossBox.addEventListener('change', update);
  document.querySelector('#sb-hide-empty')?.addEventListener('change', renderTable);
  addSelect.addEventListener('change', () => {
    if (addSelect.value && !visible.includes(addSelect.value)) visible.push(addSelect.value);
    update();
  });

  // Copy helpers: clipboard first, then a visible, selectable fallback.
  const fallback = document.querySelector<HTMLElement>('#sb-fallback');
  const fallbackText = document.querySelector<HTMLTextAreaElement>('#sb-fallback-text');
  const copy = async (text: string, done: string) => {
    try {
      await navigator.clipboard.writeText(text);
      if (fallback) fallback.hidden = true;
      toast(done);
    } catch {
      if (!fallback || !fallbackText) return;
      fallbackText.value = text;
      fallback.hidden = false;
      fallbackText.focus();
      fallbackText.select();
    }
  };

  document.querySelector('[data-sb-share]')?.addEventListener('click', () => {
    const picked = chosen();
    if (picked.length === 0) return;
    const fragment =
      buildShareFragment(
        title(),
        picked.map((p) => p.tool.id),
      ) +
      '&g=' +
      encodeURIComponent(goal.id);
    if (fragment.length > MAX_SHARE_FRAGMENT) {
      toast('This stack is too large to share as a link.');
      return;
    }
    void copy(pageUrl() + fragment, 'Share link copied. It only contains tool ids.');
  });
  document.querySelector('[data-sb-markdown]')?.addEventListener('click', () => {
    void copy(stackMarkdown(title(), chosen(), pageUrl()), 'Markdown copied.');
  });
  document.querySelector('[data-sb-json]')?.addEventListener('click', () => {
    void copy(stackJson(goal.id, title(), chosen()), 'JSON copied.');
  });
  document.querySelector('[data-sb-save]')?.addEventListener('click', () => {
    const picked = chosen();
    if (picked.length === 0) return;
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEYS.LISTS) || '[]');
      const lists: NamedList[] = Array.isArray(parsed) ? (parsed as NamedList[]) : [];
      const id = 'list-' + Date.now().toString(36);
      lists.push({ id, name: title(), ids: picked.map((p) => p.tool.id) });
      localStorage.setItem(STORAGE_KEYS.LISTS, JSON.stringify(lists));
      localStorage.setItem(STORAGE_KEYS.ACTIVE_LIST, id);
      toast('Saved “' + title() + '” to your lists.');
    } catch {
      toast('This browser blocked saving. Use Copy Markdown instead.');
    }
  });
}
