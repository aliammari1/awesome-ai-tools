/* eslint-disable @typescript-eslint/no-explicit-any -- SDK generic inference is bypassed in one thin wrapper */
import { readFileSync } from 'node:fs';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import type { Catalog } from './catalog.ts';
import * as h from './handlers.ts';

const PKG_VERSION = (
  JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
    version: string;
  }
).version;

const limit = z
  .number()
  .int()
  .min(1)
  .max(50)
  .optional()
  .describe('Max results (default 20, max 50)');
const filters = {
  category: z.string().optional().describe('Category id from list_categories'),
  subcategory: z.string().optional().describe('Subcategory id from list_categories'),
  pricing: z
    .enum(['free', 'freemium', 'paid', 'contact-sales'])
    .optional()
    .describe('Recorded pricing type. Most records have none, and those never match'),
  open_source: z
    .boolean()
    .optional()
    .describe('Only tools recorded as open source (true) or as not open source (false)'),
};

/** True for a YYYY-MM-DD string naming a real day (rejects 2026-02-30). */
export function isCalendarDate(value: string): boolean {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function createServer(catalog: Catalog, version = PKG_VERSION): McpServer {
  const server = new McpServer({ name: 'awesome-ai-tools', version });
  const readOnly = {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: false,
  };

  const reg = <S extends z.ZodRawShape>(
    name: string,
    title: string,
    description: string,
    inputSchema: S,
    fn: (args: z.infer<z.ZodObject<S>>) => unknown,
  ) =>
    server.registerTool(name, { title, description, inputSchema, annotations: readOnly }, (async (
      args: any,
    ) => {
      const out = fn(args);
      return {
        content: [{ type: 'text', text: JSON.stringify(out, null, 2) }],
        structuredContent: out as Record<string, unknown>,
      };
    }) as any);

  reg(
    'find_tools',
    'Find tools for a task',
    'Start here. Describe the need in plain words, e.g. "free open-source tool to transcribe meetings" or "paid video editor". Returns the matching catalog records, what was understood (category, open-source, pricing, words to match) and any words the catalog cannot check, with the reason. Matches are listed by name, not ranked by quality.',
    { request: z.string().min(1).describe('What the user needs, in their own words'), limit },
    (a) => h.findTools(catalog, a),
  );
  reg(
    'search_tools',
    'Search tools by keyword',
    'Keyword search over names and descriptions with optional exact filters. Use find_tools for plain-language requests. Ordered by how well the words match, not by quality.',
    { query: z.string().optional().describe('Words that must all appear'), ...filters, limit },
    (a) => h.searchTools(catalog, a),
  );
  reg(
    'get_tool',
    'Get one tool',
    'Every recorded field for one tool, by id (slug) or exact name, with evidence (lastChecked, source) and any recorded install or connect actions. Unknown values read "not recorded". Suggests close matches when nothing is found.',
    { id: z.string().describe('Tool id (slug) or exact name') },
    (a) => h.getTool(catalog, a),
  );
  reg(
    'list_categories',
    'List categories',
    'All categories and subcategories with tool counts. Use their ids as filters in search_tools.',
    {},
    () => h.listCategories(catalog),
  );
  reg(
    'find_alternatives',
    'Find alternatives',
    'Other tools in the same subcategory (or category, if none is recorded). A grouping, not a similarity or quality ranking.',
    { id: z.string().describe('Tool id (slug) or exact name'), limit },
    (a) => h.findAlternatives(catalog, a),
  );
  reg(
    'compare_tools',
    'Compare tools',
    'Recorded facts for 2-6 tools side by side. Declares no winner.',
    { ids: z.array(z.string()).min(2).max(6).describe('Tool ids (slugs) or exact names') },
    (a) => h.compareTools(catalog, a),
  );
  reg(
    'get_recent_changes',
    'Get recent additions',
    'Newest catalog additions first, optionally since a YYYY-MM-DD date.',
    {
      since: z
        .string()
        .regex(/^\d{4}-\d{2}-\d{2}$/)
        .refine(isCalendarDate, 'Not a real calendar date')
        .optional(),
      limit,
      exclude_legacy: z
        .boolean()
        .optional()
        .describe('Drop records bulk-imported from the old README, whose date is the import day'),
    },
    (a) => h.getRecentChanges(catalog, a),
  );
  reg(
    'build_ai_stack',
    'Gather candidates for several needs',
    'For each need in plain words (as in find_tools), list matching records. Gathers candidates per need; does not choose a stack.',
    {
      needs: z.array(z.string().min(1)).min(1).max(10),
      open_source_only: z.boolean().optional(),
      pricing: filters.pricing,
      per_need: z.number().int().min(1).max(10).optional(),
    },
    (a) => h.buildAiStack(catalog, a),
  );

  // Resources
  server.registerResource(
    'catalog-meta',
    'catalog://meta',
    {
      title: 'Catalog metadata',
      description: 'Origin, record counts, and notice for the loaded Awesome AI Tools catalog.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(
            {
              notice: h.NOTICE,
              origin: catalog.origin,
              version,
              totalTools: catalog.tools.length,
              listedTools: catalog.tools.filter((t) => t.status === 'listed').length,
              categories: catalog.categories.length,
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  server.registerResource(
    'catalog-categories',
    'catalog://categories',
    {
      title: 'Catalog categories',
      description: 'All catalog domains and subcategories with tool counts.',
      mimeType: 'application/json',
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: 'application/json',
          text: JSON.stringify(h.listCategories(catalog), null, 2),
        },
      ],
    }),
  );

  server.registerResource(
    'catalog-tool',
    new ResourceTemplate('catalog://tools/{id}', {
      list: async () => ({
        resources: catalog.tools
          .filter((t) => t.status === 'listed')
          .map((t) => ({
            uri: `catalog://tools/${t.id}`,
            name: t.name,
            description: t.description,
            mimeType: 'application/json',
          })),
      }),
    }),
    {
      title: 'Catalog tool record',
      description:
        'One Awesome AI Tools record by slug id, including evidence and install actions.',
      mimeType: 'application/json',
    },
    async (uri, variables) => {
      const id = Array.isArray(variables.id) ? variables.id[0] : String(variables.id ?? '');
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(h.getTool(catalog, { id }), null, 2),
          },
        ],
      };
    },
  );

  // Prompts
  server.registerPrompt(
    'find-tool',
    {
      title: 'Find an AI tool',
      description: 'Find catalog tools for a task described in plain words.',
      argsSchema: { task: z.string().describe('What you need a tool for') },
    },
    async ({ task }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Find AI tools in the Awesome AI Tools catalog for: ${task}. Call find_tools with this request. Show the matches with their links, say which parts of the request were understood, and repeat any "ignored" reasons so I know what could not be checked. Do not rank them by quality. ${h.NOTICE}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'compare-tools',
    {
      title: 'Compare tools',
      description:
        'Side-by-side factual comparison of 2-6 catalog records without declaring a winner.',
      argsSchema: {
        ids: z.string().describe('Comma-separated tool IDs or names to compare (2-6)'),
      },
    },
    async ({ ids }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Compare the following Awesome AI Tools catalog records side by side: ${ids}. Call compare_tools with these IDs, report only recorded facts, render missing values as "not recorded" (unknown, not negative), and declare no winner. ${h.NOTICE}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'find-alternatives',
    {
      title: 'Find alternatives',
      description: 'List same-subcategory/category records for a tool, unranked.',
      argsSchema: {
        id: z.string().describe('Tool ID or name to find alternatives for'),
        criteria: z
          .string()
          .optional()
          .describe('Optional filter criteria (e.g. open-source, self-hosted, pricing)'),
      },
    },
    async ({ id, criteria }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Find catalog alternatives for "${id}"${criteria ? ` with criteria: ${criteria}` : ''}. Call find_alternatives for "${id}". Present matching records unranked as a grouping rather than a similarity score, and keep missing fields as "not recorded". ${h.NOTICE}`,
          },
        },
      ],
    }),
  );

  server.registerPrompt(
    'verify-record',
    {
      title: 'Verify catalog record',
      description:
        'Inspect recorded fields and evidence for one tool and prepare a primary-source verification checklist.',
      argsSchema: {
        id: z.string().describe('Tool ID or name to verify'),
      },
    },
    async ({ id }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `Inspect the Awesome AI Tools catalog record "${id}" using get_tool. Summarize what is recorded vs "not recorded", note provenance and lastChecked, and produce a verification checklist requiring primary vendor/repository sources (never guess or treat reading the catalog as verification). ${h.NOTICE}`,
          },
        },
      ],
    }),
  );

  return server;
}
