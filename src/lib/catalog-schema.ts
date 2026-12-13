import { z } from 'astro/zod';
import { pricingValues } from './pricing.ts';
import { tagValues } from './tags.ts';

/** Browser-safe stand-in for Node's net.isIP, so the schema can run in the page. */
function isIpHostname(hostname: string): boolean {
  if (hostname.includes(':')) return true;
  const parts = hostname.split('.');
  if (parts.length !== 4) return false;
  return parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

const text = z
  .string()
  .trim()
  .min(1)
  // eslint-disable-next-line no-control-regex -- reject control characters in catalog text
  .refine((value) => !/[\u0000-\u001f\u007f]/.test(value), 'Use plain text on one line');
export const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use a lowercase kebab-case slug');
const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(value);
    return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
  }, 'Use a real date in YYYY-MM-DD format');

const DISALLOWED_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'ref',
  'aff',
  'aff_id',
  'affiliate',
  'affiliate_id',
  'gclid',
  'fbclid',
  'dclid',
  'msclkid',
  'twclid',
  'mc_eid',
  'igshid',
]);

function hasTrackingParams(url: URL): boolean {
  for (const param of url.searchParams.keys()) {
    const lower = param.toLowerCase();
    if (DISALLOWED_QUERY_PARAMS.has(lower) || lower.startsWith('utm_')) return true;
  }
  return false;
}

// DNS resolution and redirect safety remain the link checker's responsibility.
// Syntax validation alone is not a safety verdict.
export const publicUrlSchema = z.url().refine((value) => {
  if (!URL.canParse(value)) return false;
  const url = new URL(value);
  const hostname = url.hostname.replace(/\.$/, '');
  return (
    url.protocol === 'https:' &&
    !url.username &&
    !url.password &&
    !hasTrackingParams(url) &&
    !isIpHostname(hostname) &&
    !hostname.includes(':') &&
    hostname.includes('.') &&
    !/(^|\.)(localhost|local|internal|invalid|test|home|lan|onion)$/.test(hostname) &&
    // eslint-disable-next-line no-control-regex -- reject control characters in URLs
    !/[\s\u0000-\u001f\u007f]/.test(value)
  );
}, 'Use an HTTPS URL with a public domain name, without embedded credentials or tracking parameters');

// ---------------------------------------------------------------------------
// Schema v2 sub-schemas. Every v2 field is optional: absence means unknown.
// See docs/schema-v2.md for the field reference and the expand/contract plan.
// ---------------------------------------------------------------------------

/** Record-model version. Records without the marker are v1 and stay valid. */
export const RECORD_SCHEMA_VERSION = 2;
export const recordSchemaVersionSchema = z.union([z.literal(1), z.literal(2)]);

export const entityTypeValues = [
  'product',
  'provider',
  'model',
  'framework',
  'library',
  'agent',
  'infrastructure',
] as const;
export const entityTypeSchema = z.enum(entityTypeValues);

export const legacySourceSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('readme-migration'), migratedAt: date }).strict(),
  z.object({ kind: z.literal('community'), addedAt: date }).strict(),
]);

// Only permanent references in this repository may be displayed as listing history.
export const submissionPattern =
  /^https:\/\/github\.com\/aliammari1\/awesome-ai-tools\/(?:pull|issues)\/[1-9]\d*$/;
export const recordPattern =
  /^https:\/\/github\.com\/aliammari1\/awesome-ai-tools\/(?:commit\/[a-f0-9]{40}|blob\/[a-f0-9]{40}\/README\.md\?plain=1#L[1-9]\d*)$/;
const historyLinks = {
  submissionUrl: z.string().regex(submissionPattern).optional(),
  recordUrl: z.string().regex(recordPattern).optional(),
};

/** Who or what brought a record into the catalog. Never implies verification. */
export const provenanceSchema = z.union([
  z
    .object({
      origin: z.literal('legacy-readme-import'),
      /** Shared bulk-import date. NOT a real addition date. */
      importedAt: date,
      ...historyLinks,
      note: text.optional(),
    })
    .strict(),
  z
    .object({
      origin: z.enum([
        'maintainer',
        'community-submission',
        'vendor-submission',
        'automated-import',
        'verified-refresh',
      ]),
      addedAt: date,
      submittedBy: text.optional(),
      affiliation: z.enum(['independent', 'vendor', 'maintainer', 'unknown']).optional(),
      ...historyLinks,
      note: text.optional(),
    })
    .strict(),
]);

/** Top-level record fields a piece of evidence may point at (optionally `field.sub`). */
export const evidenceFieldValues = [
  'url',
  'entityType',
  'providerId',
  'openSource',
  'openness',
  'pricing',
  'pricingDetail',
  'capabilities',
  'protocols',
  'interfaces',
  'platforms',
  'deployment',
  'lifecycle',
  'relationships',
  'privacy',
  'modelCompatibility',
] as const;

/** One source-backed claim about one field. Candidates are unreviewed automation output. */
export const evidenceSchema = z
  .object({
    field: z.string().regex(/^[a-zA-Z]+(?:\.[a-zA-Z0-9-]+)*$/, 'Use a field path like pricing'),
    sourceUrl: publicUrlSchema,
    retrievedAt: date,
    checkedBy: text,
    method: z.enum(['manual', 'automated']),
    status: z.enum(['reviewed', 'candidate']),
    reviewedBy: text.optional(),
    confidence: z.enum(['high', 'medium', 'low']).optional(),
    note: text.optional(),
  })
  .strict();

/** Presence means Verified. Requires a source, retrieval date and checker. */
export const verificationSchema = z
  .object({
    sourceUrl: publicUrlSchema,
    retrievedAt: date,
    checkedBy: text,
    /** Fields covered by the verification; each needs reviewed evidence when listed. */
    scope: z.array(z.enum(evidenceFieldValues)).optional(),
  })
  .strict();

/** Editorial decision, separate from Verified. */
export const awesomePickSchema = z
  .object({
    reviewer: text,
    reviewedAt: date,
    reason: text.refine((v) => v.length >= 20, 'Explain the decision in at least 20 characters'),
  })
  .strict();

/** SPDX license expression identifier, or a LicenseRef- for custom licenses. */
export const spdxIdSchema = z
  .string()
  .regex(
    /^(?:LicenseRef-[A-Za-z0-9.-]+|[A-Za-z0-9][A-Za-z0-9.+-]*)$/,
    'Use an SPDX license id such as MIT, Apache-2.0, or LicenseRef-Custom',
  );

export const opennessKindValues = [
  'open-source',
  'source-available',
  'open-weights',
  'proprietary',
  'unknown',
] as const;

export const opennessSchema = z
  .object({
    kind: z.enum(opennessKindValues),
    license: spdxIdSchema.nullable().optional(),
    sourceUrl: publicUrlSchema.nullable().optional(),
    selfHostable: z.boolean().nullable().optional(),
    /** Only set when verified with evidence. */
    commercialUseRestricted: z.boolean().nullable().optional(),
  })
  .strict();

export const deploymentSchema = z
  .object({
    cloud: z.boolean().nullable().optional(),
    local: z.boolean().nullable().optional(),
    selfHosted: z.boolean().nullable().optional(),
    onPrem: z.boolean().nullable().optional(),
    localFirst: z.boolean().nullable().optional(),
  })
  .strict();

export const interfaceValues = [
  'web',
  'cli',
  'desktop',
  'mobile',
  'browser-extension',
  'ide-extension',
  'api',
  'sdk',
] as const;
export const platformValues = ['windows', 'macos', 'linux', 'ios', 'android', 'web'] as const;

export const protocolKindValues = [
  'mcp-server',
  'mcp-client',
  'mcp-registry',
  'agent-skills',
  'a2a',
  'openapi',
  'webmcp',
  'rest-api',
  'graphql-api',
] as const;
export const protocolSchema = z
  .object({
    kind: z.enum(protocolKindValues),
    /** Documentation, spec, agent card, or registry URL for this support. */
    url: publicUrlSchema.optional(),
    /** Install or connect instruction, for example for Agent Skills or MCP. */
    install: text.optional(),
  })
  .strict();

export const pricingModelValues = [
  'free',
  'freemium',
  'subscription',
  'usage-based',
  'one-time',
  'enterprise',
  'contact-sales',
] as const;
export const pricingDetailSchema = z
  .object({
    models: z.array(z.enum(pricingModelValues)).min(1),
    freeTier: z.boolean().nullable().optional(),
    startingPrice: z
      .object({
        amount: z.number().nonnegative(),
        currency: z.string().regex(/^[A-Z]{3}$/, 'Use an ISO 4217 code such as USD'),
        period: z.enum(['month', 'year', 'one-time', 'usage']),
      })
      .strict()
      .nullable()
      .optional(),
    pricingUrl: publicUrlSchema.optional(),
  })
  .strict();

export const lifecycleStatusValues = [
  'active',
  'beta',
  'deprecated',
  'acquired',
  'merged',
  'rebranded',
  'discontinued',
] as const;
export const lifecycleSchema = z
  .object({
    status: z.enum(lifecycleStatusValues),
    changedAt: date.optional(),
    note: text.optional(),
    sourceUrl: publicUrlSchema.optional(),
    previousNames: z.array(text).max(10).optional(),
    /** Catalog id of the tool that replaces this one. Must exist. */
    successorId: slugSchema.optional(),
    /** Catalog ids this tool succeeds. Must exist. */
    successorOf: z.array(slugSchema).max(10).optional(),
    acquiredBy: text.optional(),
  })
  .strict();

// ---------------------------------------------------------------------------
// Schema v2.1: taxonomy, relationships, Best For, privacy claims, model compatibility.
// All optional. Absent means unknown. See docs/schema-v2.md ("v2.1") and docs/taxonomy.md.
// ---------------------------------------------------------------------------

/** One term of a controlled vocabulary file in catalog/taxonomy/. Ids are stable forever. */
export const taxonomyTermSchema = z
  .object({
    id: slugSchema,
    label: text,
    definition: text.refine((v) => v.length >= 10, 'Define the term in at least 10 characters'),
    /** Single parent in the same vocabulary (SKOS broader). */
    broader: slugSchema.optional(),
    /** Synonyms for search and contributor lookup. Unique across the vocabulary. */
    aliases: z.array(text).max(12).default([]),
    status: z.enum(['active', 'deprecated']).default('active'),
    /** Successor term for a deprecated one. */
    replacedBy: slugSchema.optional(),
  })
  .strict();

export const taxonomyFileSchema = z
  .object({
    $schema: z.string().optional(),
    id: slugSchema,
    title: text,
    description: text,
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    updated: date,
    terms: z.array(taxonomyTermSchema).min(1),
  })
  .strict();

/**
 * Typed, directed edges stored on the source record; inverses are derived at export time.
 * alternative-to and integrates-with are symmetric. Edges to other records need
 * evidence (evidenceUrl) or, for alternative-to, a named editorial review.
 */
export const relationshipTypeValues = [
  'alternative-to',
  'integrates-with',
  'built-on',
  'successor-of',
  'rebrand-of',
  'acquired-by',
] as const;

export const relationshipSchema = z
  .object({
    type: z.enum(relationshipTypeValues),
    /** Catalog id of the other record. Must exist. */
    target: slugSchema,
    /** Public page that documents the relationship (changelog, announcement, docs, repo). */
    evidenceUrl: publicUrlSchema.optional(),
    retrievedAt: date.optional(),
    /** Editorial judgement (required for alternative-to without evidenceUrl). */
    editorial: z
      .object({
        reviewer: text,
        reviewedAt: date,
        reason: text.refine(
          (v) => v.length >= 20,
          'Explain the judgement in at least 20 characters',
        ),
      })
      .strict()
      .optional(),
    note: text.optional(),
  })
  .strict();

/** Editorial Best For entry. Vendors and contributors may suggest, never self-certify. */
export const bestForSchema = z
  .object({
    /** Term id from catalog/taxonomy/best-for.json. */
    phrase: slugSchema,
    /** Who or what situation the fit applies to, e.g. "Solo developers using VS Code". */
    scope: text.refine((v) => v.length >= 10, 'Describe the scope in at least 10 characters'),
    reason: text.refine((v) => v.length >= 20, 'Explain the fit in at least 20 characters'),
    reviewer: text,
    reviewedAt: date,
    /** Optional public page that supports the rationale. */
    evidenceUrl: publicUrlSchema.optional(),
  })
  .strict();

/** Privacy claim kinds and the values each may take. Wording mirrors the documentation. */
export const privacyClaimValues = {
  'training-on-customer-data': ['not-used', 'used', 'opt-out', 'opt-in', 'varies-by-plan'],
  retention: ['none', 'fixed-period', 'configurable', 'indefinite', 'varies-by-plan'],
  'zero-data-retention': ['default', 'available-on-request', 'enterprise-only'],
  'local-processing': ['all', 'optional', 'none'],
  'data-residency': ['fixed', 'selectable'],
  'enterprise-deployment': ['on-prem', 'private-cloud', 'dedicated-tenant'],
} as const;
export const privacyClaimKindValues = Object.keys(privacyClaimValues) as [
  keyof typeof privacyClaimValues,
  ...(keyof typeof privacyClaimValues)[],
];

/** One officially documented claim. Never inferred; there is no privacy score. */
export const privacyClaimSchema = z
  .object({
    kind: z.enum(privacyClaimKindValues),
    value: z.string(),
    /** Retention period in days when value is fixed-period. */
    days: z.number().int().positive().optional(),
    /** Region names as written in the documentation, for data-residency. */
    regions: z.array(text).max(20).optional(),
    /** Short quotation or close paraphrase of the documented wording. */
    statement: text.refine((v) => v.length <= 300, 'Keep the statement under 300 characters'),
    /** The vendor's own policy or documentation page. */
    sourceUrl: publicUrlSchema,
    retrievedAt: date,
    checkedBy: text,
  })
  .strict()
  .superRefine((claim, ctx) => {
    const allowed: readonly string[] = privacyClaimValues[claim.kind];
    if (!allowed.includes(claim.value))
      ctx.addIssue({
        code: 'custom',
        path: ['value'],
        message: `value "${claim.value}" is not valid for ${claim.kind}; use ${allowed.join(', ')}`,
      });
    if (claim.days != null && claim.value !== 'fixed-period')
      ctx.addIssue({ code: 'custom', path: ['days'], message: 'days needs value "fixed-period"' });
    if (claim.regions && claim.kind !== 'data-residency')
      ctx.addIssue({
        code: 'custom',
        path: ['regions'],
        message: 'regions is only valid for data-residency',
      });
  });

export const privacySchema = z
  .object({
    /** Vendor privacy, trust or data-processing page the claims come from. */
    policyUrl: publicUrlSchema.optional(),
    claims: z
      .array(privacyClaimSchema)
      .min(1)
      .max(12)
      .refine((v) => new Set(v.map((c) => c.kind)).size === v.length, 'One claim per kind'),
  })
  .strict();

/** Bring-your-own-key/model and provider compatibility. Volatile: re-check often. */
export const modelCompatibilitySchema = z
  .object({
    /** User can supply their own provider API key. */
    byok: z.boolean().nullable().optional(),
    /** User can connect their own or custom model. */
    byom: z.boolean().nullable().optional(),
    /** OpenAI-compatible endpoints, modelled apart from provider support. */
    openaiCompatibleEndpoint: z
      .object({
        /** Can call any OpenAI-compatible endpoint the user configures. */
        consumes: z.boolean().nullable().optional(),
        /** Exposes an OpenAI-compatible API for other clients. */
        exposes: z.boolean().nullable().optional(),
      })
      .strict()
      .optional(),
    /** Can use models running on the user's machine, apart from generic API support. */
    localModels: z.boolean().nullable().optional(),
    /** Provider families and local runtimes (catalog/taxonomy/model-providers.json). */
    providers: z
      .array(slugSchema)
      .max(30)
      .refine((v) => new Set(v).size === v.length, 'Duplicate provider')
      .optional(),
    sourceUrl: publicUrlSchema.optional(),
    retrievedAt: date.optional(),
    checkedBy: text.optional(),
  })
  .strict();

const uniqueEnumArray = <const T extends readonly [string, ...string[]]>(values: T) =>
  z.array(z.enum(values)).refine((v) => new Set(v).size === v.length, 'Duplicate value');

export const toolSchema = z
  .object({
    // Editor hint only: lets catalog/tools/*.json files point at the published JSON Schema.
    $schema: z.string().optional(),
    // v2 marker. Absent means v1.
    schemaVersion: recordSchemaVersionSchema.optional(),
    name: text,
    url: publicUrlSchema,
    description: text.refine(
      (value) => value.length >= 10,
      'Description must contain at least 10 characters',
    ),
    category: slugSchema,
    subcategory: z.object({ id: slugSchema, name: text }).strict().nullable().default(null),
    order: z.number().int().nonnegative().default(9999),
    openSource: z.boolean().nullable().default(null),
    pricing: z.enum(pricingValues).nullable().default(null),
    tags: z
      .array(z.enum(tagValues))
      .max(6)
      .refine((value) => new Set(value).size === value.length, 'Duplicate tag')
      .default([]),
    lastChecked: date.nullable().default(null),
    metadataSourceUrl: publicUrlSchema.nullable().default(null),
    status: z.enum(['listed', 'deprecated', 'discontinued']).default('listed'),
    /** v1 origin marker. Kept during the expand phase; `provenance` is the v2 replacement. */
    source: legacySourceSchema,
    // ---- v2 (all optional, never guessed) ----
    provenance: provenanceSchema.optional(),
    entityType: entityTypeSchema.optional(),
    /** Catalog id of the provider record that makes this tool. */
    providerId: slugSchema.optional(),
    /** Feature capability slugs. Features are not separate catalog records. */
    capabilities: z
      .array(slugSchema)
      .max(24)
      .refine((v) => new Set(v).size === v.length, 'Duplicate capability')
      .optional(),
    openness: opennessSchema.optional(),
    protocols: z
      .array(protocolSchema)
      .refine((v) => new Set(v.map((p) => p.kind)).size === v.length, 'Duplicate protocol kind')
      .optional(),
    interfaces: uniqueEnumArray(interfaceValues).optional(),
    platforms: uniqueEnumArray(platformValues).optional(),
    deployment: deploymentSchema.optional(),
    pricingDetail: pricingDetailSchema.optional(),
    lifecycle: lifecycleSchema.optional(),
    evidence: z.array(evidenceSchema).max(40).optional(),
    verification: verificationSchema.optional(),
    awesomePick: awesomePickSchema.optional(),
    // ---- v2.1 (all optional, never guessed) ----
    /** Use-case term ids (catalog/taxonomy/use-cases.json). */
    useCases: z
      .array(slugSchema)
      .max(8)
      .refine((v) => new Set(v).size === v.length, 'Duplicate use case')
      .optional(),
    relationships: z.array(relationshipSchema).max(30).optional(),
    bestFor: z.array(bestForSchema).max(3).optional(),
    privacy: privacySchema.optional(),
    modelCompatibility: modelCompatibilitySchema.optional(),
  })
  .strict();

export type Provenance = z.infer<typeof provenanceSchema>;
export type Evidence = z.infer<typeof evidenceSchema>;
export type Verification = z.infer<typeof verificationSchema>;
export type AwesomePick = z.infer<typeof awesomePickSchema>;
export type Openness = z.infer<typeof opennessSchema>;
export type Lifecycle = z.infer<typeof lifecycleSchema>;
export type ProtocolSupport = z.infer<typeof protocolSchema>;
export type PricingDetail = z.infer<typeof pricingDetailSchema>;
export type Relationship = z.infer<typeof relationshipSchema>;
export type BestFor = z.infer<typeof bestForSchema>;
export type PrivacyClaim = z.infer<typeof privacyClaimSchema>;
export type ModelCompatibility = z.infer<typeof modelCompatibilitySchema>;
export type ToolRecord = z.infer<typeof toolSchema>;

export const categorySchema = z
  .object({
    $schema: z.string().optional(),
    name: text,
    description: text,
    order: z.number().int().nonnegative(),
  })
  .strict();

export function listedTools<T extends { status: string }>(tools: T[]): T[] {
  return tools.filter((tool) => tool.status === 'listed');
}
