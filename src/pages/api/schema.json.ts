import type { APIRoute } from 'astro';
import {
  recordPattern,
  submissionPattern,
  entityTypeValues,
  evidenceFieldValues,
  interfaceValues,
  lifecycleStatusValues,
  opennessKindValues,
  platformValues,
  pricingModelValues,
  privacyClaimKindValues,
  privacyClaimValues,
  protocolKindValues,
  relationshipTypeValues,
} from '../../lib/catalog-schema';
import { pricingValues } from '../../lib/pricing';
import { siteOrigin } from '../../lib/site';
import { tagValues } from '../../lib/tags';

export const prerender = true;

const slugPattern = '^[a-z0-9]+(?:-[a-z0-9]+)*$';
const datePattern = '^\\d{4}-\\d{2}-\\d{2}$';
const httpsUrl = {
  type: 'string',
  format: 'uri',
  pattern: '^https://',
};

const historyLinks = {
  submissionUrl: { ...httpsUrl, pattern: submissionPattern.source },
  recordUrl: { ...httpsUrl, pattern: recordPattern.source },
};

export const GET: APIRoute = async ({ site }) => {
  const origin = siteOrigin(site);

  const schema = {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    $id: `${origin}/api/schema.json`,
    title: 'Awesome AI Tools Catalog Entry',
    description:
      'Schema for individual JSON tool records in catalog/tools/<slug>.json (v1 and v2/v2.1).',
    type: 'object',
    additionalProperties: false,
    required: [
      'name',
      'url',
      'description',
      'category',
      'subcategory',
      'pricing',
      'openSource',
      'status',
      'source',
    ],
    properties: {
      $schema: { type: 'string' },
      schemaVersion: { type: 'integer', enum: [1, 2] },
      name: {
        type: 'string',
        minLength: 1,
        description: 'Official name of the AI tool.',
      },
      url: {
        ...httpsUrl,
        description: 'Canonical HTTPS URL without affiliate or tracking query parameters.',
      },
      description: {
        type: 'string',
        minLength: 10,
        description: 'Plain, factual one-sentence summary of what the software does.',
      },
      category: {
        type: 'string',
        pattern: slugPattern,
        description: 'Primary category slug from catalog/categories/.',
      },
      subcategory: {
        oneOf: [
          { type: 'null' },
          {
            type: 'object',
            additionalProperties: false,
            required: ['id', 'name'],
            properties: {
              id: { type: 'string', pattern: slugPattern },
              name: { type: 'string', minLength: 1 },
            },
          },
        ],
      },
      order: {
        type: 'integer',
        minimum: 0,
      },
      openSource: {
        type: ['boolean', 'null'],
        description:
          'true if source code is publicly available under an open license, false if proprietary, null if unverified.',
      },
      pricing: {
        oneOf: [{ type: 'null' }, { type: 'string', enum: [...pricingValues] }],
      },
      tags: {
        type: 'array',
        maxItems: 6,
        uniqueItems: true,
        items: { type: 'string', enum: [...tagValues] },
      },
      lastChecked: {
        oneOf: [{ type: 'null' }, { type: 'string', pattern: datePattern }],
      },
      metadataSourceUrl: {
        oneOf: [{ type: 'null' }, httpsUrl],
      },
      status: {
        type: 'string',
        enum: ['listed', 'deprecated', 'discontinued'],
        default: 'listed',
      },
      source: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            required: ['kind', 'migratedAt'],
            properties: {
              kind: { const: 'readme-migration' },
              migratedAt: { type: 'string', pattern: datePattern },
            },
          },
          {
            type: 'object',
            additionalProperties: false,
            required: ['kind', 'addedAt'],
            properties: {
              kind: { const: 'community' },
              addedAt: { type: 'string', pattern: datePattern },
            },
          },
        ],
      },
      provenance: {
        oneOf: [
          {
            type: 'object',
            additionalProperties: false,
            required: ['origin', 'importedAt'],
            properties: {
              origin: { const: 'legacy-readme-import' },
              ...historyLinks,
              importedAt: { type: 'string', pattern: datePattern },
              note: { type: 'string', minLength: 1 },
            },
          },
          {
            type: 'object',
            additionalProperties: false,
            required: ['origin', 'addedAt'],
            properties: {
              origin: {
                type: 'string',
                enum: [
                  'maintainer',
                  'community-submission',
                  'vendor-submission',
                  'automated-import',
                  'verified-refresh',
                ],
              },
              addedAt: { type: 'string', pattern: datePattern },
              submittedBy: { type: 'string', minLength: 1 },
              affiliation: {
                type: 'string',
                enum: ['independent', 'vendor', 'maintainer', 'unknown'],
              },
              ...historyLinks,
              note: { type: 'string', minLength: 1 },
            },
          },
        ],
      },
      entityType: {
        type: 'string',
        enum: [...entityTypeValues],
      },
      providerId: {
        type: 'string',
        pattern: slugPattern,
      },
      capabilities: {
        type: 'array',
        maxItems: 24,
        uniqueItems: true,
        items: { type: 'string', pattern: slugPattern },
      },
      openness: {
        type: 'object',
        additionalProperties: false,
        required: ['kind'],
        properties: {
          kind: { type: 'string', enum: [...opennessKindValues] },
          license: {
            oneOf: [
              { type: 'null' },
              {
                type: 'string',
                pattern: '^(?:LicenseRef-[A-Za-z0-9.-]+|[A-Za-z0-9][A-Za-z0-9.+-]*)$',
              },
            ],
          },
          sourceUrl: { oneOf: [{ type: 'null' }, httpsUrl] },
          selfHostable: { type: ['boolean', 'null'] },
          commercialUseRestricted: { type: ['boolean', 'null'] },
        },
      },
      protocols: {
        type: 'array',
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['kind'],
          properties: {
            kind: { type: 'string', enum: [...protocolKindValues] },
            url: httpsUrl,
            install: { type: 'string', minLength: 1 },
          },
        },
      },
      interfaces: {
        type: 'array',
        uniqueItems: true,
        items: { type: 'string', enum: [...interfaceValues] },
      },
      platforms: {
        type: 'array',
        uniqueItems: true,
        items: { type: 'string', enum: [...platformValues] },
      },
      deployment: {
        type: 'object',
        additionalProperties: false,
        properties: {
          cloud: { type: ['boolean', 'null'] },
          local: { type: ['boolean', 'null'] },
          selfHosted: { type: ['boolean', 'null'] },
          onPrem: { type: ['boolean', 'null'] },
          localFirst: { type: ['boolean', 'null'] },
        },
      },
      pricingDetail: {
        type: 'object',
        additionalProperties: false,
        required: ['models'],
        properties: {
          models: {
            type: 'array',
            minItems: 1,
            items: { type: 'string', enum: [...pricingModelValues] },
          },
          freeTier: { type: ['boolean', 'null'] },
          startingPrice: {
            oneOf: [
              { type: 'null' },
              {
                type: 'object',
                additionalProperties: false,
                required: ['amount', 'currency', 'period'],
                properties: {
                  amount: { type: 'number', minimum: 0 },
                  currency: { type: 'string', pattern: '^[A-Z]{3}$' },
                  period: { type: 'string', enum: ['month', 'year', 'one-time', 'usage'] },
                },
              },
            ],
          },
          pricingUrl: httpsUrl,
        },
      },
      lifecycle: {
        type: 'object',
        additionalProperties: false,
        required: ['status'],
        properties: {
          status: { type: 'string', enum: [...lifecycleStatusValues] },
          changedAt: { type: 'string', pattern: datePattern },
          note: { type: 'string', minLength: 1 },
          sourceUrl: httpsUrl,
          previousNames: { type: 'array', maxItems: 10, items: { type: 'string', minLength: 1 } },
          successorId: { type: 'string', pattern: slugPattern },
          successorOf: {
            type: 'array',
            maxItems: 10,
            items: { type: 'string', pattern: slugPattern },
          },
          acquiredBy: { type: 'string', minLength: 1 },
        },
      },
      evidence: {
        type: 'array',
        maxItems: 40,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['field', 'sourceUrl', 'retrievedAt', 'checkedBy', 'method', 'status'],
          properties: {
            field: { type: 'string', pattern: '^[a-zA-Z]+(?:\\.[a-zA-Z0-9-]+)*$' },
            sourceUrl: httpsUrl,
            retrievedAt: { type: 'string', pattern: datePattern },
            checkedBy: { type: 'string', minLength: 1 },
            method: { type: 'string', enum: ['manual', 'automated'] },
            status: { type: 'string', enum: ['reviewed', 'candidate'] },
            reviewedBy: { type: 'string', minLength: 1 },
            confidence: { type: 'string', enum: ['high', 'medium', 'low'] },
            note: { type: 'string', minLength: 1 },
          },
        },
      },
      verification: {
        type: 'object',
        additionalProperties: false,
        required: ['sourceUrl', 'retrievedAt', 'checkedBy'],
        properties: {
          sourceUrl: httpsUrl,
          retrievedAt: { type: 'string', pattern: datePattern },
          checkedBy: { type: 'string', minLength: 1 },
          scope: {
            type: 'array',
            items: { type: 'string', enum: [...evidenceFieldValues] },
          },
        },
      },
      awesomePick: {
        type: 'object',
        additionalProperties: false,
        required: ['reviewer', 'reviewedAt', 'reason'],
        properties: {
          reviewer: { type: 'string', minLength: 1 },
          reviewedAt: { type: 'string', pattern: datePattern },
          reason: { type: 'string', minLength: 20 },
        },
      },
      useCases: {
        type: 'array',
        maxItems: 8,
        uniqueItems: true,
        items: { type: 'string', pattern: slugPattern },
      },
      relationships: {
        type: 'array',
        maxItems: 30,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['type', 'target'],
          properties: {
            type: { type: 'string', enum: [...relationshipTypeValues] },
            target: { type: 'string', pattern: slugPattern },
            evidenceUrl: httpsUrl,
            retrievedAt: { type: 'string', pattern: datePattern },
            editorial: {
              type: 'object',
              additionalProperties: false,
              required: ['reviewer', 'reviewedAt', 'reason'],
              properties: {
                reviewer: { type: 'string', minLength: 1 },
                reviewedAt: { type: 'string', pattern: datePattern },
                reason: { type: 'string', minLength: 20 },
              },
            },
            note: { type: 'string', minLength: 1 },
          },
        },
      },
      bestFor: {
        type: 'array',
        maxItems: 3,
        items: {
          type: 'object',
          additionalProperties: false,
          required: ['phrase', 'scope', 'reason', 'reviewer', 'reviewedAt'],
          properties: {
            phrase: { type: 'string', pattern: slugPattern },
            scope: { type: 'string', minLength: 10 },
            reason: { type: 'string', minLength: 20 },
            reviewer: { type: 'string', minLength: 1 },
            reviewedAt: { type: 'string', pattern: datePattern },
            evidenceUrl: httpsUrl,
          },
        },
      },
      privacy: {
        type: 'object',
        additionalProperties: false,
        required: ['claims'],
        properties: {
          policyUrl: httpsUrl,
          claims: {
            type: 'array',
            minItems: 1,
            maxItems: 12,
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['kind', 'value', 'statement', 'sourceUrl', 'retrievedAt', 'checkedBy'],
              properties: {
                kind: { type: 'string', enum: [...privacyClaimKindValues] },
                value: {
                  type: 'string',
                  enum: [...new Set(Object.values(privacyClaimValues).flat())],
                },
                days: { type: 'integer', minimum: 1 },
                regions: { type: 'array', maxItems: 20, items: { type: 'string', minLength: 1 } },
                statement: { type: 'string', minLength: 1, maxLength: 300 },
                sourceUrl: httpsUrl,
                retrievedAt: { type: 'string', pattern: datePattern },
                checkedBy: { type: 'string', minLength: 1 },
              },
            },
          },
        },
      },
      modelCompatibility: {
        type: 'object',
        additionalProperties: false,
        properties: {
          byok: { type: ['boolean', 'null'] },
          byom: { type: ['boolean', 'null'] },
          openaiCompatibleEndpoint: {
            type: 'object',
            additionalProperties: false,
            properties: {
              consumes: { type: ['boolean', 'null'] },
              exposes: { type: ['boolean', 'null'] },
            },
          },
          localModels: { type: ['boolean', 'null'] },
          providers: {
            type: 'array',
            maxItems: 30,
            uniqueItems: true,
            items: { type: 'string', pattern: slugPattern },
          },
          sourceUrl: httpsUrl,
          retrievedAt: { type: 'string', pattern: datePattern },
          checkedBy: { type: 'string', minLength: 1 },
        },
      },
    },
  };

  return new Response(JSON.stringify(schema, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/schema+json; charset=utf-8' },
  });
};
