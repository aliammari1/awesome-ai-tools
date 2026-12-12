// Experimental WebMCP tools (https://webmachinelearning.github.io/webmcp/). Read-only, feature-detected, optional:
// no site workflow depends on this module. Data comes from the site's own public /api/tools.json and
// /api/categories.json, fetched lazily on first tool call. Nothing is registered unless the browser exposes
// `document.modelContext` (current spec) or the older `navigator.modelContext` (deprecated in Chromium 150).

interface ToolRow {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  categoryName: string;
  pricing: string | null;
  openSource: boolean | null;
  tags: string[];
}
interface CategoryRow {
  id: string;
  name: string;
  toolCount: number;
}
interface ModelContextTool {
  name: string;
  description: string;
  inputSchema: object;
  annotations?: { readOnlyHint?: boolean };
  execute: (input: Record<string, unknown>) => Promise<unknown> | unknown;
}
interface ModelContextLike {
  registerTool?: (tool: ModelContextTool, options?: { signal?: AbortSignal }) => unknown;
}

const MAX_RESULTS = 20;
const norm = (value: unknown) => String(value ?? '').toLowerCase();

function modelContext(): ModelContextLike | null {
  const fromDocument = (document as unknown as { modelContext?: ModelContextLike }).modelContext;
  const fromNavigator = (navigator as unknown as { modelContext?: ModelContextLike }).modelContext;
  const ctx = fromDocument ?? fromNavigator;
  return ctx && typeof ctx.registerTool === 'function' ? ctx : null;
}

const brief = (t: ToolRow) => ({
  id: t.id,
  name: t.name,
  url: t.url,
  category: t.category,
  pricing: t.pricing,
  openSource: t.openSource,
  description: t.description,
});

export function initWebMcp(): boolean {
  const host = document.querySelector<HTMLElement>('[data-webmcp]');
  const ctx = modelContext();
  if (!host || !ctx) return false;

  const toolsUrl = host.dataset.toolsUrl ?? '/api/tools.json';
  const categoriesUrl = host.dataset.categoriesUrl ?? '/api/categories.json';
  const load = <T>(url: string, key: string): (() => Promise<T[]>) => {
    let cached: Promise<T[]> | null = null;
    return () =>
      (cached ??= fetch(url, { credentials: 'omit' })
        .then(async (res) => {
          if (!res.ok) throw new Error(`${url} responded ${res.status}`);
          return ((await res.json()) as Record<string, T[]>)[key] ?? [];
        })
        .catch((err) => {
          cached = null;
          throw err;
        }));
  };
  const getTools = load<ToolRow>(toolsUrl, 'tools');
  const getCategories = load<CategoryRow>(categoriesUrl, 'categories');

  const tools: ModelContextTool[] = [
    {
      name: 'search_tools',
      description:
        'Search the Awesome AI Tools directory by keyword. Optional filters: category id, pricing, open source. Returns at most 20 tools.',
      inputSchema: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Keywords matched against name, description, tags.',
          },
          category: { type: 'string', description: 'Category id from list_categories.' },
          pricing: {
            type: 'string',
            description: 'Exact pricing value, for example free or paid.',
          },
          openSource: { type: 'boolean' },
          limit: { type: 'integer', minimum: 1, maximum: MAX_RESULTS },
        },
      },
      annotations: { readOnlyHint: true },
      async execute(input) {
        const words = norm(input.query).split(/\s+/).filter(Boolean);
        const limit = Math.max(1, Math.min(Number(input.limit) || 10, MAX_RESULTS));
        const hits = (await getTools())
          .filter((t) => !input.category || t.category === input.category)
          .filter((t) => !input.pricing || norm(t.pricing) === norm(input.pricing))
          .filter((t) => typeof input.openSource !== 'boolean' || t.openSource === input.openSource)
          .map((t) => {
            const hay = norm(`${t.name} ${t.description} ${(t.tags ?? []).join(' ')}`);
            const nameHay = norm(t.name);
            let score = 0;
            for (const w of words) {
              if (!hay.includes(w)) return { t, score: -1 };
              score += nameHay.includes(w) ? 3 : 1;
            }
            return { t, score };
          })
          .filter((h) => h.score >= 0)
          .sort((a, b) => b.score - a.score || a.t.name.localeCompare(b.t.name));
        return { total: hits.length, tools: hits.slice(0, limit).map((h) => brief(h.t)) };
      },
    },
    {
      name: 'get_tool',
      description: 'Get one tool by its id (the slug used in /tools/<id>).',
      inputSchema: {
        type: 'object',
        properties: { id: { type: 'string' } },
        required: ['id'],
      },
      annotations: { readOnlyHint: true },
      async execute(input) {
        const tool = (await getTools()).find((t) => t.id === input.id);
        return tool ? { found: true, tool } : { found: false };
      },
    },
    {
      name: 'list_categories',
      description: 'List directory categories with their ids and tool counts.',
      inputSchema: { type: 'object', properties: {} },
      annotations: { readOnlyHint: true },
      async execute() {
        return { categories: await getCategories() };
      },
    },
  ];

  for (const tool of tools) {
    try {
      // The spec returns a promise; a rejected registration must never break the page.
      Promise.resolve(ctx.registerTool!(tool)).catch(() => {});
    } catch {
      /* unsupported shape or blocked by Permissions-Policy: stay silent */
    }
  }
  return true;
}

initWebMcp();
