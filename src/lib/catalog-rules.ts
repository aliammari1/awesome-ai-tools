/**
 * Cross-field and cross-record rules that a per-record Zod schema cannot express.
 * Pure and dependency-free: used by scripts/catalog.mjs (validate, build-data).
 * Returns hard errors (fail the build) and warnings (editorial review prompts).
 */
import { evidenceFieldValues } from './catalog-schema.ts';
import { taxonomyFiles, termIndex, type TaxonomyId } from './taxonomy.ts';

interface Rec {
  id: string;
  url: string;
  category: string;
  status: string;
  openSource: boolean | null;
  source: { kind: string; migratedAt?: string; addedAt?: string };
  provenance?: { origin: string; importedAt?: string; addedAt?: string };
  entityType?: string;
  providerId?: string;
  openness?: {
    kind: string;
    license?: string | null;
    commercialUseRestricted?: boolean | null;
    selfHostable?: boolean | null;
  };
  deployment?: { selfHosted?: boolean | null };
  lifecycle?: {
    status: string;
    sourceUrl?: string;
    successorId?: string;
    successorOf?: string[];
    acquiredBy?: string;
  };
  evidence?: Array<{
    field: string;
    method: string;
    status: string;
    reviewedBy?: string;
  }>;
  verification?: { scope?: string[] };
  awesomePick?: unknown;
  tags?: string[];
  capabilities?: string[];
  useCases?: string[];
  relationships?: Array<{
    type: string;
    target: string;
    evidenceUrl?: string;
    retrievedAt?: string;
    editorial?: { reviewer: string };
    note?: string;
  }>;
  bestFor?: Array<{
    phrase: string;
    scope: string;
    reason: string;
    reviewer: string;
    reviewedAt: string;
  }>;
  privacy?: { claims: Array<{ kind: string; statement: string; sourceUrl: string }> };
  modelCompatibility?: {
    byok?: boolean | null;
    byom?: boolean | null;
    openaiCompatibleEndpoint?: { consumes?: boolean | null; exposes?: boolean | null };
    localModels?: boolean | null;
    providers?: string[];
    sourceUrl?: string;
    retrievedAt?: string;
    checkedBy?: string;
  };
}

export interface RuleResult {
  errors: string[];
  warnings: string[];
}

/**
 * Superlatives and ranking language are not allowed in editorial text (Best For, relationship
 * notes): entries state a recorded fit, never a ranking. Same list as validate-editorial.mjs.
 */
export const SUPERLATIVES =
  /\b(best|greatest|ultimate|unmatched|unrivaled|unrivalled|leading|top[- ]rated|#1|number one|world[- ]class|must[- ]have|game[- ]changing|revolutionary|incredible|amazing|perfect|finest|superior|recommended|fastest|cheapest|most (?:powerful|popular|accurate|advanced|capable)|no\.? ?1)\b/i;

/** Vocabulary integrity: unique ids and aliases, existing parents, no cycles, valid replacedBy. */
export function checkTaxonomies(): string[] {
  const errors: string[] = [];
  for (const [name, file] of Object.entries(taxonomyFiles)) {
    const err = (m: string) => errors.push(`taxonomy ${name}: ${m}`);
    if (file.id !== name) err(`file id "${file.id}" must equal "${name}"`);
    const ids = new Set<string>();
    const aliasOwner = new Map<string, string>();
    for (const t of file.terms) {
      if (ids.has(t.id)) err(`duplicate term id "${t.id}"`);
      ids.add(t.id);
    }
    for (const t of file.terms) {
      if (t.broader && !ids.has(t.broader)) err(`${t.id}: broader "${t.broader}" does not exist`);
      if (t.broader === t.id) err(`${t.id}: broader points at itself`);
      if (t.status === 'deprecated' && t.replacedBy && !ids.has(t.replacedBy))
        err(`${t.id}: replacedBy "${t.replacedBy}" does not exist`);
      if (t.status !== 'deprecated' && t.replacedBy)
        err(`${t.id}: replacedBy needs status deprecated`);
      const seen = new Set<string>([t.id]);
      for (let c = t.broader; c; c = file.terms.find((x) => x.id === c)?.broader) {
        if (seen.has(c)) {
          err(`${t.id}: broader chain has a cycle at "${c}"`);
          break;
        }
        seen.add(c);
      }
      for (const key of [t.label, ...t.aliases].map((a) => a.trim().toLowerCase())) {
        const owner = aliasOwner.get(key);
        if (owner && owner !== t.id) err(`"${key}" is used by both ${owner} and ${t.id}`);
        aliasOwner.set(key, t.id);
      }
      if (name === 'best-for' && SUPERLATIVES.test(`${t.label} ${t.definition}`))
        err(`${t.id}: superlative wording is not allowed`);
    }
  }
  return errors;
}

const knownFields = new Set<string>(evidenceFieldValues);
const lifecycleNeedsSource = new Set([
  'deprecated',
  'acquired',
  'merged',
  'rebranded',
  'discontinued',
]);

export function checkCatalogRules(tools: Rec[]): RuleResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const byId = new Map(tools.map((t) => [t.id, t]));
  errors.push(...checkTaxonomies());

  for (const t of tools) {
    const err = (message: string) => errors.push(`${t.id}: ${message}`);

    // Provenance must agree with the v1 source marker while both exist.
    if (t.provenance) {
      const legacy = t.provenance.origin === 'legacy-readme-import';
      if (legacy !== (t.source.kind === 'readme-migration'))
        err(
          `provenance.origin "${t.provenance.origin}" conflicts with source.kind "${t.source.kind}"`,
        );
      const date = legacy ? t.provenance.importedAt : t.provenance.addedAt;
      const sourceDate = t.source.migratedAt ?? t.source.addedAt;
      if (date !== sourceDate)
        err(`provenance date ${date} differs from source date ${sourceDate}`);
    }

    // Evidence.
    const reviewedFields = new Set<string>();
    for (const e of t.evidence ?? []) {
      const top = e.field.split('.')[0]!;
      if (!knownFields.has(top))
        err(
          `evidence field "${e.field}" is unknown (expected one of ${[...knownFields].join(', ')})`,
        );
      if (e.method === 'automated' && e.status === 'reviewed' && !e.reviewedBy)
        err(`automated evidence for "${e.field}" cannot be "reviewed" without reviewedBy`);
      if (e.status === 'reviewed') reviewedFields.add(top);
    }

    // Verified requires evidence: its own source/date/checker are schema-required, and
    // every field it claims to cover needs reviewed evidence.
    for (const field of t.verification?.scope ?? [])
      if (!reviewedFields.has(field))
        err(`verification covers "${field}" but there is no reviewed evidence for it`);

    if (t.awesomePick && t.status !== 'listed')
      err(`awesomePick requires status "listed", found "${t.status}"`);

    // Lifecycle.
    const lc = t.lifecycle;
    if (lc) {
      if (lifecycleNeedsSource.has(lc.status) && !lc.sourceUrl)
        err(`lifecycle "${lc.status}" requires lifecycle.sourceUrl`);
      if (lc.acquiredBy && lc.status !== 'acquired')
        err('lifecycle.acquiredBy is only valid with status "acquired"');
      for (const [label, ref] of [
        ['successorId', lc.successorId ? [lc.successorId] : []],
        ['successorOf', lc.successorOf ?? []],
      ] as const)
        for (const id of ref) {
          if (id === t.id) err(`lifecycle.${label} points at itself`);
          else if (!byId.has(id)) err(`lifecycle.${label} "${id}" does not exist in the catalog`);
        }
    }

    // Provider relationship.
    if (t.providerId) {
      const provider = byId.get(t.providerId);
      if (t.providerId === t.id) err('providerId points at itself');
      else if (!provider) err(`providerId "${t.providerId}" does not exist in the catalog`);
      else if (provider.entityType && provider.entityType !== 'provider')
        err(
          `providerId "${t.providerId}" has entityType "${provider.entityType}", expected "provider"`,
        );
      if (t.entityType === 'provider') err('a provider record cannot have a providerId');
    }

    // Controlled vocabulary membership. Deprecated terms are flagged, retired ones are not valid.
    const checkTerms = (field: string, vocab: TaxonomyId, values: string[] | undefined) => {
      const index = termIndex(vocab);
      for (const v of values ?? []) {
        const term = index.get(v);
        if (!term) err(`${field} "${v}" is not in the ${vocab} vocabulary`);
        else if (term.status === 'deprecated')
          err(
            `${field} "${v}" is deprecated${term.replacedBy ? `; use "${term.replacedBy}"` : ''}`,
          );
      }
    };
    checkTerms('capabilities', 'capabilities', t.capabilities);
    checkTerms('useCases', 'use-cases', t.useCases);
    checkTerms('modelCompatibility.providers', 'model-providers', t.modelCompatibility?.providers);

    // Relationships: typed edges to existing records, backed by evidence or editorial review.
    const seenEdges = new Set<string>();
    for (const r of t.relationships ?? []) {
      const at = `relationships ${r.type} -> ${r.target}`;
      if (r.target === t.id) err(`${at}: points at itself`);
      else if (!byId.has(r.target)) err(`${at}: target does not exist in the catalog`);
      const key = `${r.type}:${r.target}`;
      if (seenEdges.has(key)) err(`${at}: duplicate relationship`);
      seenEdges.add(key);
      if (r.type === 'alternative-to') {
        if (!r.evidenceUrl && !r.editorial)
          err(`${at}: needs evidenceUrl or an editorial review (reviewer, reviewedAt, reason)`);
      } else if (!r.evidenceUrl) {
        err(`${at}: "${r.type}" requires evidenceUrl`);
      }
      if (r.evidenceUrl && !r.retrievedAt) err(`${at}: evidenceUrl needs retrievedAt`);
      if (r.note && SUPERLATIVES.test(r.note)) err(`${at}: superlative wording in note`);
      if (r.type === 'successor-of' || r.type === 'rebrand-of') {
        const back = byId
          .get(r.target)
          ?.relationships?.some((x) => x.target === t.id && x.type === r.type);
        if (back) err(`${at}: ${r.target} also declares ${r.type} ${t.id} (cycle)`);
      }
    }

    // Best For: editorial. Needs reviewer, date, reason and scope (schema), no superlatives,
    // and the reviewer cannot be the person who submitted the record.
    const submitter = (t.provenance as { submittedBy?: string } | undefined)?.submittedBy;
    const bestIndex = termIndex('best-for');
    const seenPhrases = new Set<string>();
    for (const b of t.bestFor ?? []) {
      const at = `bestFor "${b.phrase}"`;
      const term = bestIndex.get(b.phrase);
      if (!term) err(`${at} is not in the best-for vocabulary`);
      else if (term.status === 'deprecated') err(`${at} is deprecated`);
      if (seenPhrases.has(b.phrase)) err(`${at} is listed twice`);
      seenPhrases.add(b.phrase);
      for (const [label, value] of [
        ['scope', b.scope],
        ['reason', b.reason],
      ] as const)
        if (SUPERLATIVES.test(value)) err(`${at}: superlative or ranking wording in ${label}`);
      if (submitter && b.reviewer.trim().toLowerCase() === submitter.trim().toLowerCase())
        err(`${at}: reviewer "${b.reviewer}" submitted this record and cannot self-certify`);
      if (t.status !== 'listed') err(`${at} requires status "listed"`);
    }

    // Privacy: only documented claims; no marketing superlatives or guarantees.
    for (const c of t.privacy?.claims ?? [])
      if (
        SUPERLATIVES.test(c.statement) ||
        /\b(guarantee[sd]?|100%|military[- ]grade|unhackable)\b/i.test(c.statement)
      )
        err(
          `privacy claim "${c.kind}": quote the documented wording, not a guarantee or superlative`,
        );

    // Model compatibility: any positive or negative claim needs a source, date and checker.
    const mc = t.modelCompatibility;
    if (mc) {
      const claims =
        [
          mc.byok,
          mc.byom,
          mc.localModels,
          mc.openaiCompatibleEndpoint?.consumes,
          mc.openaiCompatibleEndpoint?.exposes,
        ].some((v) => v != null) || (mc.providers?.length ?? 0) > 0;
      if (claims && (!mc.sourceUrl || !mc.retrievedAt || !mc.checkedBy))
        err('modelCompatibility claims need sourceUrl, retrievedAt and checkedBy');
      if (t.tags?.includes('byok') && mc.byok === false)
        err('tag "byok" conflicts with modelCompatibility.byok = false');
    }

    // Openness must not contradict the legacy boolean or itself.
    const o = t.openness;
    if (o) {
      if (t.openSource === true && o.kind === 'proprietary')
        err('openSource is true but openness.kind is "proprietary"');
      if (t.openSource === false && o.kind === 'open-source')
        err('openSource is false but openness.kind is "open-source"');
      if (o.kind === 'proprietary' && o.license)
        err('openness.license is set on a proprietary record; use source-available instead');
      if (o.commercialUseRestricted != null && !reviewedFields.has('openness'))
        err('openness.commercialUseRestricted needs reviewed evidence for "openness"');
      if (
        o.selfHostable != null &&
        t.deployment?.selfHosted != null &&
        o.selfHostable !== t.deployment.selfHosted
      )
        err('openness.selfHostable conflicts with deployment.selfHosted');
    }
  }

  // Editorial policy: one product = one primary entity. Same host in several records is a
  // prompt for human review (feature-splitting), not an error.
  const byHost = new Map<string, string[]>();
  for (const t of tools) {
    const host = new URL(t.url).hostname.replace(/^www\./, '');
    byHost.set(host, [...(byHost.get(host) ?? []), t.id]);
  }
  for (const [host, ids] of byHost) {
    if (ids.length < 2) continue;
    const linked = ids.every(
      (id) =>
        byId.get(id)!.entityType === 'provider' ||
        byId.get(id)!.providerId ||
        byId.get(id)!.lifecycle?.successorId,
    );
    if (!linked)
      warnings.push(
        `${host}: ${ids.length} records share a host (${ids.join(', ')}). Confirm they are distinct products, not features of one product.`,
      );
  }
  return { errors, warnings };
}
