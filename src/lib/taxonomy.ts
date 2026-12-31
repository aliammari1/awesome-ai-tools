/**
 * Controlled vocabularies (catalog/taxonomy/*.json), loaded once and indexed.
 *
 * Term ids are stable and never reused. Changing a label or alias is a patch; deprecating
 * a term needs `replacedBy` (or none for retired terms) and keeps the id resolvable.
 * Browser-safe and erasable-syntax only, like provenance.ts.
 */
import capabilitiesFile from '../../catalog/taxonomy/capabilities.json' with { type: 'json' };
import useCasesFile from '../../catalog/taxonomy/use-cases.json' with { type: 'json' };
import modelProvidersFile from '../../catalog/taxonomy/model-providers.json' with { type: 'json' };
import bestForFile from '../../catalog/taxonomy/best-for.json' with { type: 'json' };

export interface TaxonomyTerm {
  id: string;
  label: string;
  definition: string;
  broader?: string;
  aliases: string[];
  status: 'active' | 'deprecated';
  replacedBy?: string;
}

export interface TaxonomyFile {
  id: string;
  title: string;
  description: string;
  version: string;
  updated: string;
  terms: TaxonomyTerm[];
}

export const taxonomyFiles = {
  capabilities: capabilitiesFile as TaxonomyFile,
  'use-cases': useCasesFile as TaxonomyFile,
  'model-providers': modelProvidersFile as TaxonomyFile,
  'best-for': bestForFile as TaxonomyFile,
} as const;

export type TaxonomyId = keyof typeof taxonomyFiles;

export const taxonomyIds = Object.keys(taxonomyFiles) as TaxonomyId[];

/** Term lookup by id for one vocabulary. */
export function termIndex(id: TaxonomyId): Map<string, TaxonomyTerm> {
  return new Map(taxonomyFiles[id].terms.map((t) => [t.id, t]));
}

/** Normalised alias -> term id, including labels and ids, for search expansion. */
export function aliasIndex(id: TaxonomyId): Map<string, string> {
  const map = new Map<string, string>();
  for (const t of taxonomyFiles[id].terms) {
    if (t.status === 'deprecated' && !t.replacedBy) continue;
    for (const key of [t.id.replaceAll('-', ' '), t.label, ...t.aliases])
      map.set(key.trim().toLowerCase(), t.replacedBy ?? t.id);
  }
  return map;
}

/** Id plus every ancestor id, nearest first. Safe against cycles. */
export function ancestors(id: TaxonomyId, termId: string): string[] {
  const index = termIndex(id);
  const chain: string[] = [];
  let current = index.get(termId)?.broader;
  while (current && !chain.includes(current)) {
    chain.push(current);
    current = index.get(current)?.broader;
  }
  return chain;
}
