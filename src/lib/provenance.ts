/**
 * Provenance, verification and freshness helpers for catalog records.
 *
 * Dependency-free and erasable-syntax only, so Astro pages, browser scripts and
 * plain Node scripts can all import it. Readers must use these helpers instead
 * of branching on `source.kind`, because the v1 `source` object and the v2
 * `provenance` object coexist during the expand phase of the migration.
 *
 * Rules: unknown stays unknown, nothing is guessed, and there is no score.
 */

export const provenanceOrigins = [
  'legacy-readme-import',
  'maintainer',
  'community-submission',
  'vendor-submission',
  'automated-import',
  'verified-refresh',
] as const;
export type ProvenanceOrigin = (typeof provenanceOrigins)[number];

export interface LegacySource {
  kind: 'readme-migration' | 'community';
  migratedAt?: string;
  addedAt?: string;
}

export interface ProvenanceLike {
  origin: ProvenanceOrigin;
  importedAt?: string;
  addedAt?: string;
}

export interface ProvenanceCarrier {
  source?: LegacySource;
  provenance?: ProvenanceLike;
}

/** Date used before real dates existed. Identical to the old catalog floor. */
export const IMPORT_FLOOR_DATE = '2026-09-21';

export interface NormalizedProvenance {
  origin: ProvenanceOrigin;
  /** `imported` dates are bulk migration dates, never real addition dates. */
  dateKind: 'added' | 'imported';
  date: string | null;
}

/** Normalised provenance, preferring the v2 object and falling back to v1 `source`. */
export function provenanceOf(tool: ProvenanceCarrier): NormalizedProvenance {
  const p = tool.provenance;
  if (p) {
    return p.origin === 'legacy-readme-import'
      ? { origin: p.origin, dateKind: 'imported', date: p.importedAt ?? null }
      : { origin: p.origin, dateKind: 'added', date: p.addedAt ?? null };
  }
  const s = tool.source;
  if (s?.kind === 'community')
    return { origin: 'community-submission', dateKind: 'added', date: s.addedAt ?? null };
  return { origin: 'legacy-readme-import', dateKind: 'imported', date: s?.migratedAt ?? null };
}

export function isLegacyImport(tool: ProvenanceCarrier): boolean {
  return provenanceOf(tool).dateKind === 'imported';
}

/** The real date a record was added, or null for bulk-imported legacy records. */
export function addedDate(tool: ProvenanceCarrier): string | null {
  const p = provenanceOf(tool);
  return p.dateKind === 'added' ? p.date : null;
}

/**
 * The date a record entered the catalog dataset: its real addition date, or the
 * shared import date for legacy records. Use for ordering, data versions and
 * lastmod, never to claim that a tool was "added" on that day.
 */
export function entryDate(tool: ProvenanceCarrier): string {
  return provenanceOf(tool).date ?? IMPORT_FLOOR_DATE;
}

const originLabels: Record<ProvenanceOrigin, string> = {
  'legacy-readme-import': 'Catalog migration',
  maintainer: 'Maintainer addition',
  'community-submission': 'Community addition',
  'vendor-submission': 'Vendor submission',
  'automated-import': 'Automated import',
  'verified-refresh': 'Verified refresh',
};

export function provenanceLabel(tool: ProvenanceCarrier): string {
  return originLabels[provenanceOf(tool).origin];
}

// ---- Editorial states: Catalogued, Verified and Awesome Pick are independent ----

export interface VerificationLike {
  sourceUrl: string;
  retrievedAt: string;
  checkedBy: string;
}
export interface AwesomePickLike {
  reviewer: string;
  reviewedAt: string;
  reason: string;
}
export interface EditorialCarrier {
  verification?: VerificationLike | null;
  awesomePick?: AwesomePickLike | null;
}

/** True only when a verification record with evidence exists. Never implied. */
export const isVerified = (tool: EditorialCarrier): boolean => Boolean(tool.verification);
/** True only for an explicit editorial decision. Independent of verification. */
export const isAwesomePick = (tool: EditorialCarrier): boolean => Boolean(tool.awesomePick);

// ---- Field-level freshness (derived, never stored, never a score) ----

export type Freshness = 'fresh' | 'needs-review' | 'stale' | 'unverified';

export interface EvidenceLike {
  field: string;
  retrievedAt: string;
  status: 'reviewed' | 'candidate';
}
export interface EvidenceCarrier {
  evidence?: EvidenceLike[];
}

/** Days after which reviewed evidence moves to needs-review / stale. */
export const FRESHNESS_WINDOWS = {
  volatile: { needsReview: 90, stale: 180 },
  stable: { needsReview: 180, stale: 365 },
} as const;
const VOLATILE_FIELDS = new Set([
  'pricing',
  'pricingDetail',
  'protocols',
  'lifecycle',
  // Vendor policies and model/provider support change often (docs/schema-v2.md, v2.1).
  'privacy',
  'modelCompatibility',
]);

const dayNumber = (day: string): number => Math.floor(Date.parse(`${day}T00:00:00Z`) / 86400000);

export function freshnessOf(
  retrievedAt: string | null | undefined,
  field: string,
  today: string,
): Freshness {
  if (!retrievedAt) return 'unverified';
  const age = dayNumber(today) - dayNumber(retrievedAt);
  const w = VOLATILE_FIELDS.has(field.split('.')[0]!)
    ? FRESHNESS_WINDOWS.volatile
    : FRESHNESS_WINDOWS.stable;
  if (age <= w.needsReview) return 'fresh';
  return age <= w.stale ? 'needs-review' : 'stale';
}

/** Freshness of one field from its newest reviewed evidence; candidates stay unverified. */
export function fieldFreshness(tool: EvidenceCarrier, field: string, today: string): Freshness {
  let newest: string | null = null;
  for (const e of tool.evidence ?? []) {
    if (e.status !== 'reviewed') continue;
    if (e.field !== field && !e.field.startsWith(`${field}.`)) continue;
    if (!newest || e.retrievedAt > newest) newest = e.retrievedAt;
  }
  return freshnessOf(newest, field, today);
}
