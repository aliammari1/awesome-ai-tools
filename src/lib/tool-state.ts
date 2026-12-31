/**
 * Display vocabulary and small derived states for the v2 record fields.
 *
 * Everything returns "nothing" when the field is absent, so callers can render conditionally and
 * the UI lights up on its own when data appears. Verified ("Source-checked") and Awesome Pick
 * ("Editor's pick") are independent states and never imply each other.
 */
import { freshnessOf, type Freshness } from './provenance.ts';

export const entityTypeLabels: Record<string, string> = {
  product: 'Product',
  provider: 'Provider',
  model: 'Model',
  framework: 'Framework',
  library: 'Library',
  agent: 'Agent',
  infrastructure: 'Infrastructure',
};

export const opennessLabels: Record<string, string> = {
  'open-source': 'Open source',
  'source-available': 'Source available',
  'open-weights': 'Open weights',
  proprietary: 'Proprietary',
  unknown: 'Not recorded',
};

export const lifecycleLabels: Record<string, string> = {
  active: 'Active',
  beta: 'Beta',
  deprecated: 'Deprecated',
  acquired: 'Acquired',
  merged: 'Merged',
  rebranded: 'Rebranded',
  discontinued: 'Discontinued',
};

/** Lifecycle states that mean the product is no longer what it was. */
export const RETIRED_LIFECYCLE = ['deprecated', 'acquired', 'merged', 'rebranded', 'discontinued'];

export const interfaceLabels: Record<string, string> = {
  web: 'Web',
  cli: 'CLI',
  desktop: 'Desktop',
  mobile: 'Mobile',
  'browser-extension': 'Browser extension',
  'ide-extension': 'IDE extension',
  api: 'API',
  sdk: 'SDK',
};

export const platformLabels: Record<string, string> = {
  windows: 'Windows',
  macos: 'macOS',
  linux: 'Linux',
  ios: 'iOS',
  android: 'Android',
  web: 'Web',
};

export const freshnessLabels: Record<Freshness, string> = {
  fresh: 'Fresh',
  'needs-review': 'Needs review',
  stale: 'Stale',
  unverified: 'Not reviewed',
};

export const freshnessHelp: Record<Freshness, string> = {
  fresh: 'Reviewed evidence is recent for this kind of field.',
  'needs-review': 'Reviewed evidence is getting old and should be re-checked.',
  stale: 'Reviewed evidence is old. Treat this value as unconfirmed.',
  unverified: 'No reviewed evidence. Candidates and missing evidence do not count.',
};

export const VERIFIED_LABEL = 'Source-checked';
export const PICK_LABEL = "Editor's pick";
/** Where the rules for both states are written down (path inside the repository). */
export const RULES_DOC_PATH = '/blob/main/docs/schema-v2.md';
export const VERIFIED_RULE_ANCHOR = '#evidence-and-verification';
export const PICK_RULE_ANCHOR = '#evidence-and-verification';

interface StateInput {
  entityType?: string;
  openness?: { kind: string; license?: string | null } | null;
  lifecycle?: { status: string } | null;
  verification?: unknown;
  awesomePick?: unknown;
}

export interface StateChip {
  kind: 'verified' | 'pick' | 'lifecycle' | 'openness' | 'entity';
  label: string;
  /** Badge tone, mapped onto the Badge component variants. */
  variant: 'success' | 'info' | 'warning' | 'secondary';
}

/** Chips for a card or header. Only fields that carry data produce a chip. */
export function stateChips(tool: StateInput): StateChip[] {
  const chips: StateChip[] = [];
  if (tool.verification) chips.push({ kind: 'verified', label: VERIFIED_LABEL, variant: 'info' });
  if (tool.awesomePick) chips.push({ kind: 'pick', label: PICK_LABEL, variant: 'success' });
  const status = tool.lifecycle?.status;
  if (status && status !== 'active')
    chips.push({
      kind: 'lifecycle',
      label: lifecycleLabels[status] ?? status,
      variant: status === 'beta' ? 'secondary' : 'warning',
    });
  return chips;
}

/** Openness kind worth a chip beyond the legacy "Open source" badge. */
export function opennessChip(tool: StateInput & { openSource?: boolean | null }): string | null {
  const kind = tool.openness?.kind;
  if (!kind || kind === 'unknown') return null;
  if (kind === 'open-source' && tool.openSource === true) return null;
  return opennessLabels[kind] ?? null;
}

/** Effective open-source answer: v2 `openness` wins, the legacy flag is the fallback. */
export function isOpenSource(tool: StateInput & { openSource?: boolean | null }): boolean {
  const kind = tool.openness?.kind;
  if (kind && kind !== 'unknown') return kind === 'open-source';
  return tool.openSource === true;
}

export interface EvidenceRow {
  field: string;
  sourceUrl: string;
  retrievedAt: string;
  checkedBy: string;
  method: string;
  status: 'reviewed' | 'candidate';
  reviewedBy?: string;
  confidence?: 'high' | 'medium' | 'low';
  note?: string;
}

/** Evidence entries newest first, each with its derived freshness. Candidates stay "unverified". */
export function evidenceRows(
  evidence: EvidenceRow[] | undefined,
  today: string,
): Array<EvidenceRow & { freshness: Freshness }> {
  return [...(evidence ?? [])]
    .sort((a, b) => b.retrievedAt.localeCompare(a.retrievedAt) || a.field.localeCompare(b.field))
    .map((entry) => ({
      ...entry,
      freshness:
        entry.status === 'reviewed'
          ? freshnessOf(entry.retrievedAt, entry.field, today)
          : ('unverified' as Freshness),
    }));
}

export const todayIso = (): string => new Date().toISOString().slice(0, 10);

// ---- v2.1: privacy claims, model compatibility, Best For (ALI-322, ALI-323, ALI-299) ----

export const privacyKindLabels: Record<string, string> = {
  'training-on-customer-data': 'Training on customer data',
  retention: 'Data retention',
  'zero-data-retention': 'Zero data retention',
  'local-processing': 'Local processing',
  'data-residency': 'Data residency',
  'enterprise-deployment': 'Enterprise deployment',
};

/**
 * Wording for each enumerated value. Every phrase starts from what the vendor documents, never
 * from a verdict, so a reader cannot take it for a guarantee.
 */
const privacyValueText: Record<string, Record<string, string>> = {
  'training-on-customer-data': {
    'not-used': 'Documented as not used for model training',
    used: 'Documented as used for model training',
    'opt-out': 'Documented as used for training unless you opt out',
    'opt-in': 'Documented as used for training only if you opt in',
    'varies-by-plan': 'Documented as varying by plan',
  },
  retention: {
    none: 'Documented as not retained',
    'fixed-period': 'Documented as kept for a fixed period',
    configurable: 'Documented as configurable',
    indefinite: 'Documented as kept until deleted',
    'varies-by-plan': 'Documented as varying by plan',
  },
  'zero-data-retention': {
    default: 'Documented as the default',
    'available-on-request': 'Documented as available on request',
    'enterprise-only': 'Documented as enterprise-only',
  },
  'local-processing': {
    all: 'Documented as processed locally',
    optional: 'Documented as optionally local',
    none: 'Documented as not processed locally',
  },
  'data-residency': {
    fixed: 'Documented as a fixed region',
    selectable: 'Documented as a selectable region',
  },
  'enterprise-deployment': {
    'on-prem': 'Documented as available on-premises',
    'private-cloud': 'Documented as available in a private cloud',
    'dedicated-tenant': 'Documented as available as a dedicated tenant',
  },
};

export interface PrivacyClaimInput {
  kind: string;
  value: string;
  days?: number;
  regions?: string[];
  statement: string;
  sourceUrl: string;
  retrievedAt: string;
  checkedBy: string;
}

/** Short value text for one claim, with the documented days or regions when present. */
export function privacyClaimText(claim: PrivacyClaimInput): string {
  const base = privacyValueText[claim.kind]?.[claim.value] ?? claim.value;
  if (claim.days != null) return `${base} (${claim.days} days)`;
  if (claim.regions?.length) return `${base} (${claim.regions.join(', ')})`;
  return base;
}

export interface PrivacyClaimRow extends PrivacyClaimInput {
  kindLabel: string;
  text: string;
  /** Derived from the claim's own retrieval date. Volatile: fresh up to 90 days. */
  freshness: Freshness;
}

/** Claims in the schema's kind order, each with derived freshness. Empty when none recorded. */
export function privacyClaimRows(
  privacy: { claims: PrivacyClaimInput[] } | null | undefined,
  today: string,
): PrivacyClaimRow[] {
  const order = Object.keys(privacyKindLabels);
  return [...(privacy?.claims ?? [])]
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))
    .map((claim) => ({
      ...claim,
      kindLabel: privacyKindLabels[claim.kind] ?? claim.kind,
      text: privacyClaimText(claim),
      freshness: freshnessOf(claim.retrievedAt, 'privacy', today),
    }));
}

export interface ModelCompatibilityInput {
  byok?: boolean | null;
  byom?: boolean | null;
  openaiCompatibleEndpoint?: { consumes?: boolean | null; exposes?: boolean | null };
  localModels?: boolean | null;
  providers?: string[];
  sourceUrl?: string;
  retrievedAt?: string;
  checkedBy?: string;
}

const yesNoUnknown = (value: boolean | null | undefined): string | null =>
  value === true ? 'Yes' : value === false ? 'No' : null;

export interface ModelCompatibilityRow {
  label: string;
  value: string;
}

/**
 * Rows for the model-compatibility panel. A row exists only when the record states a value, so
 * an unknown sub-field is simply absent and never reads as "no". `providerLabel` resolves ids.
 */
export function modelCompatibilityRows(
  mc: ModelCompatibilityInput | null | undefined,
  providerLabel: (id: string) => string,
): ModelCompatibilityRow[] {
  if (!mc) return [];
  const rows: ModelCompatibilityRow[] = [];
  const add = (label: string, value: string | null) => {
    if (value) rows.push({ label, value });
  };
  add('Bring your own key (BYOK)', yesNoUnknown(mc.byok));
  add('Bring your own model (BYOM)', yesNoUnknown(mc.byom));
  const consumes = yesNoUnknown(mc.openaiCompatibleEndpoint?.consumes);
  const exposes = yesNoUnknown(mc.openaiCompatibleEndpoint?.exposes);
  add('Can use an OpenAI-compatible endpoint', consumes);
  add('Offers an OpenAI-compatible API', exposes);
  add('Local models', yesNoUnknown(mc.localModels));
  if (mc.providers?.length) add('Provider families', mc.providers.map(providerLabel).join(', '));
  return rows;
}

export interface BestForInput {
  phrase: string;
  scope: string;
  reason: string;
  reviewer: string;
  reviewedAt: string;
  evidenceUrl?: string;
}

export interface BestForView {
  entries: Array<BestForInput & { label: string }>;
  /** Set when every entry shares one reviewer and date, so the heading can name them once. */
  shared: { reviewer: string; reviewedAt: string } | null;
}

export function bestForView(
  bestFor: BestForInput[] | null | undefined,
  phraseLabel: (id: string) => string,
): BestForView | null {
  if (!bestFor?.length) return null;
  const first = bestFor[0]!;
  const same = bestFor.every(
    (e) => e.reviewer === first.reviewer && e.reviewedAt === first.reviewedAt,
  );
  return {
    entries: bestFor.map((e) => ({ ...e, label: phraseLabel(e.phrase) })),
    shared: same ? { reviewer: first.reviewer, reviewedAt: first.reviewedAt } : null,
  };
}
