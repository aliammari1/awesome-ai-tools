import { pricingLabels } from './pricing.ts';
import { MAX_COMPARE_TOOLS } from './workspace.ts';
import { tagLabels, tagValues, type Tag } from './tags.ts';
import type { PrivacyClaimInput } from './tool-state.ts';

/** Fields the comparison reads. A subset of the catalog tool record. */
export interface CompareTool {
  id: string;
  name: string;
  url: string;
  description: string;
  category: string;
  subcategory: string | null;
  pricing: keyof typeof pricingLabels | null;
  openSource: boolean | null;
  tags?: Tag[];
  lastChecked?: string | null;
  metadataSourceUrl?: string | null;
  status?: 'listed' | 'deprecated' | 'discontinued';
  sourceKind?: 'readme-migration' | 'community';
  sourceDate?: string | null;
  // ---- v2 / v2.1 decision dimensions. All optional; the server leaves them out when the record
  // does not carry the field, so the payload stays small and rows stay hidden. Display strings
  // are resolved on the server (taxonomy labels), keeping this module free of vocabulary files.
  entityType?: string;
  /** Openness kind label, e.g. "Open source". */
  opennessKind?: string;
  /** SPDX license id. */
  license?: string;
  selfHostable?: boolean | null;
  /** Lifecycle status label. */
  lifecycle?: string;
  lifecycleDate?: string;
  /** Source-checked: the verification retrieval date and checker. */
  verifiedAt?: string;
  verifiedBy?: string;
  /** Taxonomy labels. */
  capabilities?: string[];
  /** Interface labels (web, CLI, ...). */
  interfaces?: string[];
  /** Protocol labels (MCP server, Agent Skills, A2A, OpenAPI, WebMCP, ...). */
  protocols?: string[];
  /** Vendor-documented privacy claims keyed by claim kind. */
  privacy?: Record<string, CompareClaim>;
  /** Model compatibility. Each field is present only when the record states it. */
  models?: CompareModels;
  /** Editorial Best For entries. */
  bestFor?: Array<{ text: string; reviewer: string; reviewedAt: string }>;
}

/** One documented claim: display text plus where it came from. */
export interface CompareClaim {
  text: string;
  sourceUrl: string;
  retrievedAt: string;
}

export interface CompareModels {
  byok?: boolean | null;
  byom?: boolean | null;
  openaiConsumes?: boolean | null;
  openaiExposes?: boolean | null;
  localModels?: boolean | null;
  providers?: string[];
  sourceUrl?: string;
  retrievedAt?: string;
}

export const NOT_RECORDED = 'Not recorded';
/** Shown for verification when no source check exists. Absence says nothing about the tool. */
export const NOT_SOURCE_CHECKED = 'No source check recorded';
export const isUnknownValue = (value: string): boolean =>
  value === NOT_RECORDED || value === NOT_SOURCE_CHECKED;
// One source of truth for the cap: the directory's Compare button and this page must agree.
export const MAX_COMPARE = MAX_COMPARE_TOOLS;

/** Where a cell's claim comes from. Shown under the value; never part of the Differs check. */
export interface DimensionDetail {
  text: string;
  /** Public source page, linked when present. */
  href?: string;
}

export interface Dimension {
  label: string;
  value: (tool: CompareTool) => string;
  /** Source and date for the value, when the record carries them. */
  detail?: (tool: CompareTool) => DimensionDetail | null;
}

const triState = (value: boolean | null | undefined): string =>
  value === true ? 'Yes' : value === false ? 'No' : NOT_RECORDED;

const listValue = (values: string[] | undefined): string =>
  values?.length ? [...values].sort((a, b) => a.localeCompare(b, 'en')).join(', ') : NOT_RECORDED;

const privacyRows: Array<[string, string]> = [
  ['training-on-customer-data', 'Training on customer data (vendor-documented)'],
  ['retention', 'Data retention (vendor-documented)'],
  ['zero-data-retention', 'Zero data retention (vendor-documented)'],
  ['local-processing', 'Local processing (vendor-documented)'],
  ['data-residency', 'Data residency (vendor-documented)'],
  ['enterprise-deployment', 'Enterprise deployment (vendor-documented)'],
];

const statusLabels = {
  listed: 'Listed',
  deprecated: 'Deprecated',
  discontinued: 'Discontinued',
} as const;

/**
 * Comparison dimensions come from the catalog schema (type, pricing, source
 * model, tags, status, verification). A tag row appears only when at least one
 * compared tool carries that tag; a missing tag reads "Not recorded" because
 * absence of a tag is not evidence that a capability is missing.
 */
export function dimensionsFor(tools: CompareTool[]): Dimension[] {
  const any = (test: (tool: CompareTool) => unknown) => tools.some((t) => Boolean(test(t)));
  const modelDetail = (tool: CompareTool): DimensionDetail | null =>
    tool.models?.retrievedAt
      ? {
          text: 'As documented by the vendor, retrieved ' + tool.models.retrievedAt,
          ...(tool.models.sourceUrl ? { href: tool.models.sourceUrl } : {}),
        }
      : null;

  const dims: Dimension[] = [
    { label: 'Category', value: (t) => t.category },
    { label: 'Type (subcategory)', value: (t) => t.subcategory || NOT_RECORDED },
  ];
  if (any((t) => t.entityType))
    dims.push({ label: 'Entity type', value: (t) => t.entityType || NOT_RECORDED });
  dims.push(
    { label: 'Pricing', value: (t) => (t.pricing ? pricingLabels[t.pricing] : NOT_RECORDED) },
    {
      label: 'Open source',
      value: (t) => (t.openSource === true ? 'Yes' : t.openSource === false ? 'No' : NOT_RECORDED),
    },
  );
  if (any((t) => t.opennessKind))
    dims.push({
      label: 'Openness and license',
      value: (t) =>
        t.opennessKind ? t.opennessKind + (t.license ? ' (' + t.license + ')' : '') : NOT_RECORDED,
    });
  if (any((t) => t.selfHostable != null))
    dims.push({ label: 'Self-hostable', value: (t) => triState(t.selfHostable) });
  if (any((t) => t.lifecycle))
    dims.push({
      label: 'Lifecycle',
      value: (t) => t.lifecycle || NOT_RECORDED,
      detail: (t) => (t.lifecycleDate ? { text: 'Changed ' + t.lifecycleDate } : null),
    });
  if (any((t) => t.capabilities?.length))
    dims.push({ label: 'Capabilities', value: (t) => listValue(t.capabilities) });
  if (any((t) => t.interfaces?.length))
    dims.push({ label: 'Interfaces', value: (t) => listValue(t.interfaces) });
  if (any((t) => t.protocols?.length))
    dims.push({ label: 'Agent protocols', value: (t) => listValue(t.protocols) });
  for (const tag of tagValues) {
    if (tools.some((t) => t.tags?.includes(tag))) {
      dims.push({
        label: tagLabels[tag],
        value: (t) => (t.tags?.includes(tag) ? 'Tagged' : NOT_RECORDED),
      });
    }
  }

  const modelRows: Array<[string, (m: CompareModels) => string | null]> = [
    ['Bring your own key (BYOK)', (m) => (m.byok != null ? triState(m.byok) : null)],
    ['Bring your own model (BYOM)', (m) => (m.byom != null ? triState(m.byom) : null)],
    [
      'Can use an OpenAI-compatible endpoint',
      (m) => (m.openaiConsumes != null ? triState(m.openaiConsumes) : null),
    ],
    [
      'Offers an OpenAI-compatible API',
      (m) => (m.openaiExposes != null ? triState(m.openaiExposes) : null),
    ],
    ['Local models', (m) => (m.localModels != null ? triState(m.localModels) : null)],
    ['Model provider families', (m) => (m.providers?.length ? listValue(m.providers) : null)],
  ];
  for (const [label, read] of modelRows) {
    if (any((t) => t.models && read(t.models) !== null))
      dims.push({
        label,
        value: (t) => (t.models ? (read(t.models) ?? NOT_RECORDED) : NOT_RECORDED),
        detail: modelDetail,
      });
  }

  for (const [kind, label] of privacyRows) {
    if (any((t) => t.privacy?.[kind]))
      dims.push({
        label,
        value: (t) => t.privacy?.[kind]?.text ?? NOT_RECORDED,
        detail: (t) => {
          const claim = t.privacy?.[kind];
          return claim ? { text: 'Retrieved ' + claim.retrievedAt, href: claim.sourceUrl } : null;
        },
      });
  }

  if (any((t) => t.bestFor?.length))
    dims.push({
      label: 'Best for (editorial)',
      value: (t) => (t.bestFor?.length ? t.bestFor.map((b) => b.text).join('; ') : NOT_RECORDED),
      detail: (t) => {
        const first = t.bestFor?.[0];
        return first ? { text: 'Reviewed by ' + first.reviewer + ' on ' + first.reviewedAt } : null;
      },
    });

  dims.push({ label: 'Status', value: (t) => (t.status ? statusLabels[t.status] : NOT_RECORDED) });
  if (any((t) => t.verifiedAt))
    dims.push({
      label: 'Source-checked',
      value: (t) => (t.verifiedAt ? 'Yes' : NOT_SOURCE_CHECKED),
      detail: (t) =>
        t.verifiedAt ? { text: t.verifiedAt + (t.verifiedBy ? ', by ' + t.verifiedBy : '') } : null,
    });
  dims.push(
    { label: 'Last checked', value: (t) => t.lastChecked || NOT_RECORDED },
    {
      label: 'Metadata source',
      value: (t) => t.metadataSourceUrl || NOT_RECORDED,
    },
    {
      label: 'Added to catalog',
      value: (t) =>
        t.sourceKind
          ? (t.sourceKind === 'community' ? 'Community addition' : 'Catalog migration') +
            (t.sourceDate ? ' ' + t.sourceDate : '')
          : NOT_RECORDED,
    },
  );
  return dims;
}

// ---- Server-side builder: record -> CompareTool ----

/** The slice of a catalog record the extra dimensions read. Structural, so no server imports. */
export interface CompareRecordExtras {
  entityType?: string;
  openness?: { kind: string; license?: string | null; selfHostable?: boolean | null } | null;
  deployment?: { selfHosted?: boolean | null } | null;
  lifecycle?: { status: string; changedAt?: string } | null;
  verification?: { retrievedAt: string; checkedBy: string } | null;
  capabilities?: string[];
  interfaces?: string[];
  protocols?: Array<{ kind: string }>;
  privacy?: { claims: PrivacyClaimInput[] } | null;
  modelCompatibility?: {
    byok?: boolean | null;
    byom?: boolean | null;
    openaiCompatibleEndpoint?: { consumes?: boolean | null; exposes?: boolean | null };
    localModels?: boolean | null;
    providers?: string[];
    sourceUrl?: string;
    retrievedAt?: string;
  } | null;
  bestFor?: Array<{ phrase: string; scope: string; reviewer: string; reviewedAt: string }>;
}

export interface CompareLabelers {
  entityType: (id: string) => string;
  openness: (kind: string) => string;
  lifecycle: (status: string) => string;
  capability: (id: string) => string;
  interface: (id: string) => string;
  protocol: (kind: string) => string;
  provider: (id: string) => string;
  bestFor: (id: string) => string;
  /** Text for one privacy claim, e.g. "Documented as not used for model training". */
  claim: (claim: PrivacyClaimInput) => string;
}

/**
 * The v2 / v2.1 part of a CompareTool. Returns only keys the record actually carries, so a
 * v1-shaped record adds nothing to the page payload.
 */
export function compareExtras(
  record: CompareRecordExtras,
  label: CompareLabelers,
): Partial<CompareTool> {
  const out: Partial<CompareTool> = {};
  if (record.entityType) out.entityType = label.entityType(record.entityType);
  if (record.openness && record.openness.kind !== 'unknown') {
    out.opennessKind = label.openness(record.openness.kind);
    if (record.openness.license) out.license = record.openness.license;
  }
  const selfHostable = record.openness?.selfHostable ?? record.deployment?.selfHosted;
  if (selfHostable != null) out.selfHostable = selfHostable;
  if (record.lifecycle) {
    out.lifecycle = label.lifecycle(record.lifecycle.status);
    if (record.lifecycle.changedAt) out.lifecycleDate = record.lifecycle.changedAt;
  }
  if (record.verification) {
    out.verifiedAt = record.verification.retrievedAt;
    out.verifiedBy = record.verification.checkedBy;
  }
  if (record.capabilities?.length) out.capabilities = record.capabilities.map(label.capability);
  if (record.interfaces?.length) out.interfaces = record.interfaces.map(label.interface);
  if (record.protocols?.length) out.protocols = record.protocols.map((p) => label.protocol(p.kind));
  if (record.privacy?.claims.length) {
    out.privacy = Object.fromEntries(
      record.privacy.claims.map((claim) => [
        claim.kind,
        {
          text: label.claim(claim),
          sourceUrl: claim.sourceUrl,
          retrievedAt: claim.retrievedAt,
        },
      ]),
    );
  }
  const mc = record.modelCompatibility;
  if (mc) {
    const models: CompareModels = {};
    if (mc.byok != null) models.byok = mc.byok;
    if (mc.byom != null) models.byom = mc.byom;
    if (mc.openaiCompatibleEndpoint?.consumes != null)
      models.openaiConsumes = mc.openaiCompatibleEndpoint.consumes;
    if (mc.openaiCompatibleEndpoint?.exposes != null)
      models.openaiExposes = mc.openaiCompatibleEndpoint.exposes;
    if (mc.localModels != null) models.localModels = mc.localModels;
    if (mc.providers?.length) models.providers = mc.providers.map(label.provider);
    if (Object.keys(models).length) {
      if (mc.sourceUrl) models.sourceUrl = mc.sourceUrl;
      if (mc.retrievedAt) models.retrievedAt = mc.retrievedAt;
      out.models = models;
    }
  }
  if (record.bestFor?.length)
    out.bestFor = record.bestFor.map((b) => ({
      text: label.bestFor(b.phrase) + ': ' + b.scope,
      reviewer: b.reviewer,
      reviewedAt: b.reviewedAt,
    }));
  return out;
}
