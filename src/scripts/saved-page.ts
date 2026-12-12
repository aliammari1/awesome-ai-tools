import {
  STORAGE_KEYS,
  exportListCsv,
  exportListJson,
  exportListMarkdown,
  parseImportedListJson,
  type ExportableTool,
  type NamedList,
} from '../lib/workspace';
import {
  MAX_SHARE_IDS,
  MAX_SHARE_FRAGMENT,
  buildShareFragment,
  looksLikeShare,
  parseShareFragment,
  sanitizeTitle,
  type ShareParseError,
} from '../lib/share';

const SHARE_ERRORS: Record<ShareParseError, string> = {
  empty: 'This link has no list in it.',
  'too-long': 'This share link is too long to open safely.',
  'unsupported-version': 'This link was made with a newer format that this page cannot read.',
  malformed: 'This link is damaged, so no list could be read from it.',
};

const SAVED = STORAGE_KEYS.SAVED;
const LISTS = STORAGE_KEYS.LISTS;
const ACTIVE = STORAGE_KEYS.ACTIVE_LIST;
const NOTES = STORAGE_KEYS.NOTES;
const TAGS = STORAGE_KEYS.TAGS;
const DEFAULT_ID = 'saved';

const readJson = <T>(key: string, fallback: T): T => {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || '');
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const readIds = (key: string) => {
  const parsed = readJson<unknown>(key, []);
  return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
};

const writeJson = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage may be unavailable or full */
  }
};

const readActive = (): string | null => {
  try {
    return localStorage.getItem(ACTIVE);
  } catch {
    return null;
  }
};

const slugifyFilename = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'list';

const readLists = (): NamedList[] => {
  const parsed = readJson<unknown>(LISTS, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.filter(
    (entry): entry is NamedList =>
      typeof entry === 'object' &&
      entry !== null &&
      typeof (entry as NamedList).id === 'string' &&
      typeof (entry as NamedList).name === 'string' &&
      Array.isArray((entry as NamedList).ids),
  );
};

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

const download = (filename: string, contents: string, type: string) => {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
};

export function initSavedPage() {
  const picker = document.querySelector<HTMLSelectElement>('#saved-list-picker');
  const countEl = document.querySelector<HTMLElement>('#saved-count');
  const listEl = document.querySelector<HTMLElement>('#saved-list');
  const toolsEl = document.querySelector<HTMLElement>('#saved-tools');
  const emptyEl = document.querySelector<HTMLElement>('#no-saved-tools');
  const renameBtn = document.querySelector<HTMLButtonElement>('[data-rename-list]');
  const deleteBtn = document.querySelector<HTMLButtonElement>('[data-delete-list]');
  if (!picker || !countEl || !listEl || !emptyEl) return;

  const knownIds = new Set(
    [...document.querySelectorAll<HTMLElement>('[data-saved-wrapper]')].map(
      (node) => node.dataset.savedWrapper || '',
    ),
  );

  // Untrusted input: the fragment (preferred) or a legacy ?ids= query. Every id is
  // checked against the built catalog and nothing is ever written back as HTML.
  let sharedIds: string[] | undefined;
  let sharedTitle = '';
  let sharedIgnored = 0;
  let sharedError = '';
  if (looksLikeShare(location.hash)) {
    const parsed = parseShareFragment(location.hash, knownIds);
    if (parsed.ok) {
      sharedIds = parsed.ids;
      sharedTitle = parsed.title;
      sharedIgnored = parsed.ignored;
      if (parsed.ids.length === 0)
        sharedError = 'None of the tools in this link are in the catalog.';
    } else sharedError = SHARE_ERRORS[parsed.error];
  } else {
    const legacy = new URLSearchParams(location.search).get('ids');
    if (legacy) {
      const ids = [...new Set(legacy.split(',').map((id) => id.trim()))].filter((id) =>
        knownIds.has(id),
      );
      sharedIds = ids.slice(0, MAX_SHARE_IDS);
    }
  }
  if (sharedIds && sharedIds.length === 0) sharedIds = undefined;

  const notes = () => readJson<Record<string, string>>(NOTES, {});
  const tags = () => readJson<Record<string, string[]>>(TAGS, {});

  const listsWithDefault = (): NamedList[] => [
    { id: DEFAULT_ID, name: 'Saved', ids: readIds(SAVED) },
    ...readLists(),
  ];

  const activeId = () => {
    if (sharedIds && sharedIds.length > 0 && !picker.value) return 'shared';
    return picker.value || readActive() || DEFAULT_ID;
  };

  const idsFor = (id: string) => {
    if (id === 'shared') return sharedIds ?? [];
    if (id === DEFAULT_ID) return readIds(SAVED);
    return readLists().find((list) => list.id === id)?.ids ?? [];
  };

  const writeIds = (id: string, ids: string[]) => {
    const unique = [...new Set(ids)];
    if (id === DEFAULT_ID) {
      writeJson(SAVED, unique);
      return;
    }
    const next = readLists().map((list) => (list.id === id ? { ...list, ids: unique } : list));
    writeJson(LISTS, next);
  };

  // The option for a brand-new list does not exist until fillPicker runs, so remember it.
  const selectList = (id: string) => {
    picker.value = id;
    try {
      localStorage.setItem(ACTIVE, id);
    } catch {
      /* preference is optional */
    }
  };

  const fillPicker = () => {
    const had = picker.value;
    const current = had || readActive() || DEFAULT_ID;
    picker.replaceChildren();
    if (sharedIds && sharedIds.length > 0) {
      const shared = document.createElement('option');
      shared.value = 'shared';
      shared.textContent = 'Shared link';
      picker.append(shared);
    }
    for (const list of listsWithDefault()) {
      const option = document.createElement('option');
      option.value = list.id;
      option.textContent = list.name;
      picker.append(option);
    }
    const wanted = sharedIds?.length && !had ? 'shared' : current;
    if ([...picker.options].some((option) => option.value === wanted)) picker.value = wanted;
  };

  const render = () => {
    fillPicker();
    const id = activeId();
    const isCustomList = id !== DEFAULT_ID && id !== 'shared';
    if (renameBtn) renameBtn.hidden = !isCustomList;
    if (deleteBtn) deleteBtn.hidden = !isCustomList;
    const selected = new Set(idsFor(id));
    const stackSet = new Set(readIds(STORAGE_KEYS.STACK));
    const noteMap = notes();
    const tagMap = tags();
    let count = 0;
    document.querySelectorAll<HTMLElement>('[data-saved-wrapper]').forEach((wrapper) => {
      const toolId = wrapper.dataset.savedWrapper || '';
      const show = selected.has(toolId);
      wrapper.hidden = !show;
      if (!show) return;
      count += 1;
      let extra = wrapper.querySelector<HTMLElement>('.saved-extra');
      if (!extra) {
        extra = document.createElement('div');
        extra.className = 'saved-extra';
        const tagLabel = document.createElement('label');
        tagLabel.textContent = 'Tags';
        const tagInput = document.createElement('input');
        tagInput.type = 'text';
        tagInput.placeholder = 'comma-separated';
        tagInput.dataset.toolTags = toolId;
        tagLabel.append(tagInput);
        const noteLabel = document.createElement('label');
        noteLabel.textContent = 'Private note';
        const noteInput = document.createElement('textarea');
        noteInput.rows = 2;
        noteInput.dataset.toolNote = toolId;
        noteLabel.append(noteInput);
        const use = document.createElement('button');
        use.type = 'button';
        use.className = 'btn btn-secondary btn-sm';
        use.dataset.useTool = toolId;
        use.setAttribute('aria-pressed', 'false');
        const useLabel = document.createElement('span');
        useLabel.dataset.pressedLabel = 'In my stack';
        useLabel.dataset.defaultLabel = 'I use this';
        useLabel.textContent = 'I use this';
        use.append(useLabel);
        const removeFromList = document.createElement('button');
        removeFromList.type = 'button';
        removeFromList.className = 'btn btn-secondary btn-sm';
        removeFromList.dataset.removeFromList = toolId;
        removeFromList.textContent = 'Remove from list';
        extra.append(tagLabel, noteLabel, use, removeFromList);
        wrapper.append(extra);
      }
      const useBtn = wrapper.querySelector<HTMLButtonElement>('[data-use-tool]');
      if (useBtn) {
        const inStack = stackSet.has(toolId);
        useBtn.setAttribute('aria-pressed', String(inStack));
        const useLabel = useBtn.querySelector<HTMLElement>('[data-pressed-label]');
        if (useLabel) {
          useLabel.dataset.defaultLabel ??= 'I use this';
          useLabel.textContent = inStack
            ? (useLabel.dataset.pressedLabel ?? 'In my stack')
            : useLabel.dataset.defaultLabel;
        }
      }
      const removeFromListBtn = wrapper.querySelector<HTMLButtonElement>('[data-remove-from-list]');
      if (removeFromListBtn) removeFromListBtn.hidden = !isCustomList;
      const note = wrapper.querySelector<HTMLTextAreaElement>('[data-tool-note]');
      const tag = wrapper.querySelector<HTMLInputElement>('[data-tool-tags]');
      if (note && document.activeElement !== note) note.value = noteMap[toolId] || '';
      if (tag && document.activeElement !== tag) tag.value = (tagMap[toolId] || []).join(', ');
    });
    countEl.textContent = String(count);
    if (toolsEl) toolsEl.hidden = count === 0;
    emptyEl.hidden = count > 0;
    try {
      if (id !== 'shared') localStorage.setItem(ACTIVE, id);
    } catch {
      /* preference is optional */
    }
  };

  const toolsInView = (): ExportableTool[] => {
    const id = activeId();
    const noteMap = notes();
    const tagMap = tags();
    const collected: ExportableTool[] = [];
    for (const toolId of idsFor(id)) {
      const wrapper = document.querySelector<HTMLElement>(
        `[data-saved-wrapper="${CSS.escape(toolId)}"]`,
      );
      if (!wrapper) continue;
      const visit = wrapper.querySelector<HTMLAnchorElement>('.action-visit');
      collected.push({
        id: toolId,
        name: wrapper.querySelector('.tool-name')?.textContent?.trim() || toolId,
        url: visit?.href || '',
        description: wrapper.querySelector('.tool-desc')?.textContent?.trim() || '',
        category: wrapper.querySelector('.tool-meta span')?.textContent?.trim() || '',
        note: noteMap[toolId],
        tags: tagMap[toolId],
      });
    }
    return collected;
  };

  picker.addEventListener('change', render);

  document.querySelector('[data-new-list]')?.addEventListener('click', () => {
    const name = window.prompt('Name this list');
    if (!name?.trim()) return;
    const id = 'list-' + Date.now().toString(36);
    writeJson(LISTS, [...readLists(), { id, name: name.trim().slice(0, 60), ids: [] }]);
    selectList(id);
    render();
  });

  renameBtn?.addEventListener('click', () => {
    const id = activeId();
    if (id === DEFAULT_ID || id === 'shared') return;
    const lists = readLists();
    const current = lists.find((list) => list.id === id);
    if (!current) return;
    const nextName = window.prompt('Rename this list', current.name);
    if (!nextName?.trim()) return;
    const clean = nextName.trim().slice(0, 60);
    writeJson(
      LISTS,
      lists.map((list) => (list.id === id ? { ...list, name: clean } : list)),
    );
    render();
    toast('Renamed list to “' + clean + '”.');
  });

  deleteBtn?.addEventListener('click', () => {
    const id = activeId();
    if (id === DEFAULT_ID || id === 'shared') return;
    const lists = readLists();
    const current = lists.find((list) => list.id === id);
    if (!current) return;
    if (!window.confirm('Delete list “' + current.name + '”?')) return;
    writeJson(
      LISTS,
      lists.filter((list) => list.id !== id),
    );
    selectList(DEFAULT_ID);
    render();
    toast('Deleted list “' + current.name + '”.');
  });

  document.querySelectorAll<HTMLButtonElement>('[data-export-list]').forEach((button) => {
    button.addEventListener('click', () => {
      const tools = toolsInView();
      const name = picker.selectedOptions[0]?.textContent || 'List';
      const slug = slugifyFilename(name);
      const kind = button.dataset.exportList;
      if (kind === 'csv') download(slug + '.csv', exportListCsv(tools), 'text/csv');
      else if (kind === 'json')
        download(slug + '.json', exportListJson(name, tools, notes(), tags()), 'application/json');
      else download(slug + '.md', exportListMarkdown(name, tools), 'text/markdown');
    });
  });

  document
    .querySelector<HTMLInputElement>('#saved-import')
    ?.addEventListener('change', async (event) => {
      const input = event.target;
      if (!(input instanceof HTMLInputElement) || !input.files?.[0]) return;
      const valid = new Set(
        [...document.querySelectorAll<HTMLElement>('[data-saved-wrapper]')].map(
          (node) => node.dataset.savedWrapper || '',
        ),
      );
      const parsed = parseImportedListJson(await input.files[0].text(), valid);
      input.value = '';
      if (!parsed || parsed.ids.length === 0) {
        toast('That file did not contain catalog tool ids.');
        return;
      }
      const id = 'list-' + Date.now().toString(36);
      writeJson(LISTS, [...readLists(), { id, name: parsed.name, ids: parsed.ids }]);
      const noteMap = notes();
      const tagMap = tags();
      writeJson(NOTES, { ...noteMap, ...parsed.notes });
      writeJson(TAGS, { ...tagMap, ...parsed.tags });
      selectList(id);
      render();
      toast('Imported ' + parsed.ids.length + ' tools into “' + parsed.name + '”.');
    });

  const shareFallback = document.querySelector<HTMLElement>('#share-fallback');
  const shareField = document.querySelector<HTMLInputElement>('#share-fallback-input');
  const copyText = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  };
  const showFallback = (url: string) => {
    if (!shareFallback || !shareField) {
      toast(url);
      return;
    }
    shareField.value = url;
    shareFallback.hidden = false;
    shareField.focus();
    shareField.select();
  };
  const linkFor = (title: string, ids: string[]) =>
    location.origin + location.pathname + buildShareFragment(title, ids);

  document.querySelector('[data-share-list]')?.addEventListener('click', async () => {
    const ids = idsFor(activeId()).filter((id) => knownIds.has(id));
    if (ids.length === 0) {
      toast('Add some tools before sharing a list.');
      return;
    }
    const title = sanitizeTitle(sharedTitle || picker.selectedOptions[0]?.textContent || '');
    const fragment = buildShareFragment(title, ids);
    if (fragment.length > MAX_SHARE_FRAGMENT) {
      toast('This list is too large for a link. Use the JSON export instead.');
      return;
    }
    const url = location.origin + location.pathname + fragment;
    const note =
      ids.length > MAX_SHARE_IDS
        ? 'Link copied with the first ' + MAX_SHARE_IDS + ' tools. It only contains tool ids.'
        : 'Share link copied. It only contains tool ids and the title, never notes or tags.';
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: title || 'Tool list', url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') return;
      }
    }
    if (await copyText(url)) toast(note);
    else showFallback(url);
  });

  document.querySelector('[data-copy-list]')?.addEventListener('click', async () => {
    const name = picker.selectedOptions[0]?.textContent || 'List';
    const text = exportListMarkdown(name, toolsInView());
    if (await copyText(text)) toast('Markdown copied.');
    else toast('Copy is not available here. Use the Markdown download instead.');
  });

  document.querySelector('[data-share-dismiss]')?.addEventListener('click', () => {
    if (shareFallback) shareFallback.hidden = true;
  });

  document.querySelector('[data-print-list]')?.addEventListener('click', () => window.print());

  document.addEventListener('change', (event) => {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    if (target instanceof HTMLTextAreaElement && target.dataset.toolNote) {
      const next = notes();
      const value = target.value.trim();
      if (value) next[target.dataset.toolNote] = target.value;
      else delete next[target.dataset.toolNote];
      writeJson(NOTES, next);
    }
    if (target instanceof HTMLInputElement && target.dataset.toolTags) {
      const next = tags();
      const values = target.value
        .split(',')
        .map((tag) => tag.trim())
        .filter(Boolean);
      if (values.length) next[target.dataset.toolTags] = values;
      else delete next[target.dataset.toolTags];
      writeJson(TAGS, next);
    }
  });

  document.addEventListener('click', (event) => {
    const button =
      event.target instanceof Element
        ? event.target.closest<HTMLButtonElement>('[data-remove-from-list]')
        : null;
    if (!button) return;
    const toolId = button.dataset.removeFromList;
    const listId = activeId();
    if (!toolId || listId === 'shared') return;
    const previous = idsFor(listId);
    writeIds(
      listId,
      previous.filter((id) => id !== toolId),
    );
    render();
    toast('Removed from this list.');
  });

  document.addEventListener('awt:saved-changed', () => {
    if (activeId() === DEFAULT_ID) render();
  });
  document.addEventListener('awt:workspace-changed', render);

  const banner = document.querySelector<HTMLElement>('#share-banner');
  if (banner && (sharedIds || sharedError)) {
    banner.hidden = false;
    const heading = banner.querySelector<HTMLElement>('[data-share-title]');
    const detail = banner.querySelector<HTMLElement>('[data-share-detail]');
    const actions = banner.querySelector<HTMLElement>('[data-share-actions]');
    if (heading)
      heading.textContent = sharedError
        ? 'Could not open shared list'
        : 'Shared list' + (sharedTitle ? ': ' + sharedTitle : '');
    if (detail) {
      detail.textContent = sharedError
        ? sharedError
        : (sharedIds?.length ?? 0) +
          (sharedIds?.length === 1 ? ' tool' : ' tools') +
          ' from a link. Nothing is saved until you import it.' +
          (sharedIgnored ? ' ' + sharedIgnored + ' unknown or invalid entries were ignored.' : '');
    }
    if (actions) actions.hidden = !sharedIds;
    banner.querySelector('[data-share-import]')?.addEventListener('click', () => {
      if (!sharedIds) return;
      const id = 'list-' + Date.now().toString(36);
      const name = sharedTitle || 'Shared list';
      writeJson(LISTS, [...readLists(), { id, name, ids: sharedIds }]);
      selectList(id);
      sharedIds = undefined;
      banner.hidden = true;
      history.replaceState(null, '', location.pathname);
      render();
      toast('Imported into a new list “' + name + '”.');
    });
    banner.querySelector('[data-share-copy]')?.addEventListener('click', async () => {
      if (!sharedIds) return;
      const url = linkFor(sharedTitle, sharedIds);
      if (await copyText(url)) toast('Link copied.');
      else showFallback(url);
    });
  }

  render();
}
