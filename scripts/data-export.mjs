import { createHash } from 'node:crypto';
import { z } from 'astro/zod';
import { parquetWriteBuffer } from 'hyparquet-writer';
import { SITE_URL } from '../src/lib/site.ts';
import {
  categorySchema,
  relationshipTypeValues,
  slugSchema,
  taxonomyFileSchema,
  toolSchema,
} from '../src/lib/catalog-schema.ts';
import { taxonomyFiles } from '../src/lib/taxonomy.ts';
import {
  IMPORT_FLOOR_DATE,
  addedDate,
  entryDate,
  isAwesomePick,
  isVerified,
  provenanceOf,
} from '../src/lib/provenance.ts';

export const SITE = SITE_URL;
export const REPOSITORY = 'https://github.com/aliammari1/awesome-ai-tools';
/**
 * Semantic version of the data contract. The major version is part of the schema URL.
 * 1.1.0 = record model v2, additive only (optional fields, new CSV/Parquet columns appended).
 * 1.2.0 = v2.1, additive: useCases, relationships, bestFor, privacy, modelCompatibility,
 *         taxonomy.json and relationships.json artifacts.
 */
export const SCHEMA_VERSION = '1.2.0';
export const SCHEMA_MAJOR = SCHEMA_VERSION.split('.')[0];
export const LICENSE = 'CC0-1.0';
export const LICENSE_URL = 'https://creativecommons.org/publicdomain/zero/1.0/';
/** Oldest allowed data version; mirrors newestCatalogDate() in src/lib/catalog.ts. */
const EPOCH = IMPORT_FLOOR_DATE;

export const schemaUrl = (name) => `${SITE}/data/schema/v${SCHEMA_MAJOR}/${name}`;

const fieldDescriptions = {
  id: 'Stable slug identifier. Equal to the file name of the tool record without .json.',
  name: 'Display name of the tool.',
  url: 'Canonical public HTTPS URL of the tool. Never carries tracking or affiliate parameters.',
  description: 'Neutral one-line description of what the tool does.',
  category: 'Slug of the primary category the tool is listed in.',
  categoryName: 'Display name of the primary category.',
  subcategory: 'Optional subcategory inside the category, or null when none applies.',
  order: 'Editorial sort position inside the source list. Not a quality ranking or score.',
  openSource: 'true or false when verified, null when unknown.',
  pricing: 'Pricing model when verified (free, freemium, paid, contact-sales), null when unknown.',
  tags: 'Cross-cutting use-case tags such as local or api. Supplements the category.',
  lastChecked: 'Date (YYYY-MM-DD) when the metadata was last verified by a human, null when never.',
  metadataSourceUrl: 'Public page the metadata was verified against, or null when none recorded.',
  status: 'Listing status. Listing is not endorsement.',
  source: 'Legacy (v1) marker of how the entry entered the catalog. Superseded by provenance.',
  schemaVersion: 'Record model version. Absent means 1.',
  provenance:
    'How the entry entered the catalog. legacy-readme-import dates are shared bulk-import dates, not real addition dates.',
  entityType:
    'What kind of thing this is: product, provider, model, framework, library, agent or infrastructure. Absent means unknown.',
  providerId: 'Catalog id of the provider record that makes this tool.',
  capabilities: 'Feature capability slugs. Features are not separate catalog records.',
  openness:
    'Openness of code and weights: kind, SPDX license id, source URL, self-hostability. Absent means unknown.',
  protocols:
    'Documented support for MCP, Agent Skills, A2A, OpenAPI, WebMCP and similar interfaces.',
  interfaces: 'How people or programs use the tool: web, cli, desktop, mobile, API and so on.',
  platforms: 'Operating systems and platforms the tool runs on.',
  deployment:
    'Cloud, local, self-hosted, on-prem and local-first modelled independently. null means unknown.',
  pricingDetail: 'Structured pricing models and optional starting price. Only set when verified.',
  lifecycle:
    'Lifecycle status (active, beta, deprecated, acquired, merged, rebranded, discontinued) with date, note and source.',
  evidence:
    'Source-backed claims: field, source URL, retrieval date, who checked, reviewed or candidate.',
  verification:
    'Present only when the record was verified against a source. Never implied by listing.',
  awesomePick: 'Editorial decision with reviewer, date and reason. Independent of verification.',
  useCases: 'Use-case term ids from the controlled use-cases vocabulary (taxonomy.json).',
  relationships:
    'Typed directed edges to other catalog records: alternative-to, integrates-with, built-on, successor-of, rebrand-of, acquired-by. Each is backed by evidenceUrl or a named editorial review.',
  bestFor:
    'Editorial Best For entries: controlled phrase, scope, reason, reviewer and date. Never self-certified by a submitter.',
  privacy:
    'Officially documented privacy and data-handling claims, each with a quoted statement, source URL and retrieval date. Absent means unknown. Not a privacy score or a guarantee.',
  modelCompatibility:
    'Bring-your-own-key and bring-your-own-model support, OpenAI-compatible endpoint support, local-model support and provider families, with source and date. Volatile.',
  $schema: 'Optional JSON Schema URL for editor autocomplete. Ignored by the catalog.',
};

/** Public record shape: the canonical tool schema plus the id and category display name. */
export const catalogToolSchema = toolSchema
  .omit({ $schema: true })
  .extend({ id: slugSchema, categoryName: z.string().min(1) });

export const catalogCategorySchema = categorySchema
  .omit({ $schema: true })
  .extend({ id: slugSchema });

export const catalogSchema = z
  .object({
    schemaVersion: z.string().regex(/^\d+\.\d+\.\d+$/),
    dataVersion: z.string().regex(/^\d{4}\.\d{2}\.\d{2}$/),
    generatedAt: z.iso.datetime(),
    license: z.literal(LICENSE),
    licenseUrl: z.url(),
    citation: z.url(),
    count: z.number().int().nonnegative(),
    categories: z.array(catalogCategorySchema),
    tools: z.array(catalogToolSchema),
  })
  .strict();

function describe(node, parentKey) {
  if (Array.isArray(node)) return node.forEach((n) => describe(n, parentKey));
  if (!node || typeof node !== 'object') return;
  if (node.properties) {
    for (const [key, child] of Object.entries(node.properties)) {
      const text = fieldDescriptions[key];
      if (text && !child.description) child.description = text;
      describe(child, key);
    }
  }
  for (const key of ['anyOf', 'oneOf', 'allOf']) if (node[key]) describe(node[key], parentKey);
  if (node.items) describe(node.items, parentKey);
}

function build(schema, io, id, title, description) {
  const json = z.toJSONSchema(schema, { io, target: 'draft-2020-12' });
  describe(json);
  return { $schema: json.$schema, $id: schemaUrl(id), title, description, ...json };
}

/** JSON Schemas derived from the same Zod definitions that validate the catalog. */
export function buildSchemas() {
  const catalog = build(
    catalogSchema,
    'output',
    'catalog.schema.json',
    'Awesome AI Tools catalog',
    `Shape of catalog.json (schema ${SCHEMA_VERSION}). Unknown metadata is null, never guessed.`,
  );
  const tool = build(
    toolSchema,
    'input',
    'tool.schema.json',
    'Awesome AI Tools catalog/tools/*.json record',
    'Source record for one tool. Reference it with "$schema" for editor autocomplete.',
  );
  const taxonomy = build(
    taxonomyFileSchema,
    'input',
    'taxonomy.schema.json',
    'Awesome AI Tools catalog/taxonomy/*.json vocabulary',
    'Controlled vocabulary file: stable term ids, SKOS-style broader, aliases and deprecation.',
  );
  const category = build(
    categorySchema,
    'input',
    'category.schema.json',
    'Awesome AI Tools catalog/categories/*.json record',
    'Source record for one category.',
  );
  return { catalog, tool, category, taxonomy };
}

const relationshipInverse = {
  'alternative-to': 'alternative-to',
  'integrates-with': 'integrates-with',
  'built-on': 'foundation-of',
  'successor-of': 'predecessor-of',
  'rebrand-of': 'renamed-to',
  'acquired-by': 'acquirer-of',
};
const symmetric = new Set(['alternative-to', 'integrates-with']);

/** Vocabularies for search expansion, filters and contributor lookup. */
export function buildTaxonomy() {
  return {
    schemaVersion: SCHEMA_VERSION,
    license: LICENSE,
    vocabularies: Object.fromEntries(
      Object.entries(taxonomyFiles).map(([id, file]) => {
        const { $schema: _ignored, ...rest } = file;
        return [id, rest];
      }),
    ),
    note: `Term ids are stable. Deprecated terms keep resolving and name their replacement.`,
  };
}

/**
 * Relationship graph. Edges are stored once on the declaring record and exported as declared;
 * inverse edges are derived (flagged), and symmetric types are not duplicated. Pure data:
 * generating it creates no pages.
 */
export function buildRelationships(catalog) {
  const edges = [];
  for (const tool of catalog.tools) {
    for (const r of tool.relationships ?? []) {
      const base = {
        from: tool.id,
        type: r.type,
        to: r.target,
        evidenceUrl: r.evidenceUrl ?? null,
        retrievedAt: r.retrievedAt ?? null,
        editorial: r.editorial ?? null,
      };
      edges.push({ ...base, derived: false, symmetric: symmetric.has(r.type) });
      if (!symmetric.has(r.type))
        edges.push({
          ...base,
          from: r.target,
          type: relationshipInverse[r.type],
          to: tool.id,
          derived: true,
          symmetric: false,
        });
    }
  }
  const order = (e) => `${e.from}\u0000${e.type}\u0000${e.to}`;
  edges.sort((a, b) => order(a).localeCompare(order(b), 'en'));
  return {
    schemaVersion: catalog.schemaVersion,
    dataVersion: catalog.dataVersion,
    license: catalog.license,
    types: relationshipTypeValues,
    inverses: relationshipInverse,
    count: edges.length,
    edges,
  };
}

export function toRecord(tool, categoryNames) {
  const { $schema: _ignored, ...rest } = tool;
  return { ...rest, categoryName: categoryNames[tool.category] ?? tool.category };
}

export function dataVersionOf(tools) {
  let newest = EPOCH;
  for (const tool of tools) {
    const dates = [
      entryDate(tool),
      tool.lastChecked,
      tool.verification?.retrievedAt,
      tool.lifecycle?.changedAt,
      ...(tool.evidence ?? []).map((item) => item.retrievedAt),
    ];
    for (const date of dates) if (date && date > newest) newest = date;
  }
  return newest.replaceAll('-', '.');
}

export const toolDate = (tool) => entryDate(tool);

export function buildCatalog({ tools, categories }) {
  const categoryNames = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  const dataVersion = dataVersionOf(tools);
  const records = tools.map((tool) => toRecord(tool, categoryNames));
  const cats = categories.map(({ $schema: _ignored, ...rest }) => rest);
  return catalogSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    dataVersion,
    generatedAt: `${dataVersion.replaceAll('.', '-')}T00:00:00.000Z`,
    license: LICENSE,
    licenseUrl: LICENSE_URL,
    citation: `${REPOSITORY}/blob/main/CITATION.cff`,
    count: records.length,
    categories: cats,
    tools: records,
  });
}

const csvColumns = [
  'id',
  'name',
  'url',
  'description',
  'category',
  'category_name',
  'subcategory_id',
  'subcategory_name',
  'order',
  'open_source',
  'pricing',
  'tags',
  'last_checked',
  'metadata_source_url',
  'status',
  'source_kind',
  'source_date',
  'added_date',
  'provenance_origin',
  'entity_type',
  'openness_kind',
  'license',
  'lifecycle_status',
  'verified',
  'awesome_pick',
];

function flat(tool) {
  return {
    id: tool.id,
    name: tool.name,
    url: tool.url,
    description: tool.description,
    category: tool.category,
    category_name: tool.categoryName,
    subcategory_id: tool.subcategory?.id ?? null,
    subcategory_name: tool.subcategory?.name ?? null,
    order: tool.order,
    open_source: tool.openSource,
    pricing: tool.pricing,
    tags: tool.tags,
    last_checked: tool.lastChecked,
    metadata_source_url: tool.metadataSourceUrl,
    status: tool.status,
    source_kind: tool.source.kind,
    source_date: toolDate(tool),
    added_date: addedDate(tool),
    provenance_origin: provenanceOf(tool).origin,
    entity_type: tool.entityType ?? null,
    openness_kind: tool.openness?.kind ?? null,
    license: tool.openness?.license ?? null,
    lifecycle_status: tool.lifecycle?.status ?? null,
    verified: isVerified(tool),
    awesome_pick: isAwesomePick(tool),
  };
}

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const text = Array.isArray(value) ? value.join('|') : String(value);
  // Neutralise spreadsheet formula injection while keeping RFC 4180 quoting.
  const safe = /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

export function toCsv(catalog) {
  const lines = [csvColumns.join(',')];
  for (const tool of catalog.tools) {
    const row = flat(tool);
    lines.push(csvColumns.map((column) => csvCell(row[column])).join(','));
  }
  return lines.join('\r\n') + '\r\n';
}

export const toNdjson = (catalog) => catalog.tools.map((t) => JSON.stringify(t)).join('\n') + '\n';

export const toJson = (value) => JSON.stringify(value, null, 2) + '\n';

export function toParquet(catalog) {
  const rows = catalog.tools.map(flat);
  const column = (name, type) => ({ name, data: rows.map((r) => r[name]), type });
  const columnData = csvColumns.map((name) => {
    if (name === 'order') return column(name, 'INT32');
    if (name === 'open_source' || name === 'verified' || name === 'awesome_pick')
      return column(name, 'BOOLEAN');
    if (name === 'tags') return { name, data: rows.map((r) => r.tags) };
    return column(name, 'STRING');
  });
  const buffer = parquetWriteBuffer({
    columnData,
    codec: 'UNCOMPRESSED',
    kvMetadata: [
      { key: 'schemaVersion', value: catalog.schemaVersion },
      { key: 'dataVersion', value: catalog.dataVersion },
      { key: 'generatedAt', value: catalog.generatedAt },
      { key: 'license', value: catalog.license },
      { key: 'citation', value: catalog.citation },
    ],
  });
  return new Uint8Array(buffer);
}

/**
 * Added tools per date from the canonical source, plus a diff against the newest
 * earlier release snapshot when one exists. Removals and edits before the first
 * snapshot are only available in git history.
 */
export function buildChanges(catalog, previous) {
  const byDate = new Map();
  for (const tool of catalog.tools) {
    const date = toolDate(tool);
    byDate.set(date, [...(byDate.get(date) ?? []), tool.id]);
  }
  const added = [...byDate.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([date, ids]) => ({ date, count: ids.length, ids: ids.sort() }));
  const changes = {
    schemaVersion: catalog.schemaVersion,
    dataVersion: catalog.dataVersion,
    generatedAt: catalog.generatedAt,
    license: catalog.license,
    addedByDate: added,
    sincePrevious: null,
    note: 'sincePrevious compares against the newest earlier release snapshot; history before the first snapshot lives in git.',
  };
  if (previous) {
    const old = new Map(previous.tools.map((t) => [t.id, JSON.stringify(t)]));
    const now = new Map(catalog.tools.map((t) => [t.id, JSON.stringify(t)]));
    changes.sincePrevious = {
      dataVersion: previous.dataVersion,
      added: [...now.keys()].filter((id) => !old.has(id)).sort(),
      removed: [...old.keys()].filter((id) => !now.has(id)).sort(),
      changed: [...now.keys()].filter((id) => old.has(id) && old.get(id) !== now.get(id)).sort(),
    };
  }
  return changes;
}

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Everything one release folder contains, as name -> string | Uint8Array. */
export function buildArtifacts(catalogSource, previous) {
  const catalog = buildCatalog(catalogSource);
  const schemas = buildSchemas();
  const files = {
    'catalog.json': toJson(catalog),
    'catalog.ndjson': toNdjson(catalog),
    'catalog.csv': toCsv(catalog),
    'catalog.parquet': toParquet(catalog),
    'catalog.schema.json': toJson(schemas.catalog),
    'tool.schema.json': toJson(schemas.tool),
    'category.schema.json': toJson(schemas.category),
    'taxonomy.schema.json': toJson(schemas.taxonomy),
    'taxonomy.json': toJson(buildTaxonomy()),
    'relationships.json': toJson(buildRelationships(catalog)),
    'changes.json': toJson(buildChanges(catalog, previous)),
  };
  const manifest = {
    schemaVersion: catalog.schemaVersion,
    dataVersion: catalog.dataVersion,
    generatedAt: catalog.generatedAt,
    license: catalog.license,
    licenseUrl: catalog.licenseUrl,
    citation: catalog.citation,
    count: catalog.count,
    files: Object.entries(files).map(([name, content]) => {
      const bytes = typeof content === 'string' ? Buffer.from(content) : content;
      return { name, bytes: bytes.length, sha256: sha256(bytes) };
    }),
  };
  files['manifest.json'] = toJson(manifest);
  return { files, catalog, schemas };
}
