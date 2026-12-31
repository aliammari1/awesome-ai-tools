/**
 * Provider (company) profiles, derived only from the catalog.
 *
 * A provider exists when a record has `entityType: "provider"`. A product belongs to it when its
 * `providerId` names that record. Nothing is inferred from names or URLs, and a provider is not a
 * category: products stay in their own categories and are only grouped on the provider page.
 */
import type { Tool } from './catalog';

export interface ProviderProfile {
  provider: Tool;
  products: Tool[];
}

export function providerProfiles(tools: Tool[]): ProviderProfile[] {
  const providers = tools.filter((tool) => tool.entityType === 'provider');
  return providers
    .map((provider) => ({
      provider,
      products: tools
        .filter((tool) => tool.providerId === provider.id && tool.id !== provider.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'en')),
    }))
    .sort((a, b) => a.provider.name.localeCompare(b.provider.name, 'en'));
}

export interface HistoryItem {
  label: string;
  value: string;
}

/** Lifecycle facts as recorded. A source link is carried only when the record has one. */
export function providerHistory(provider: Tool): { items: HistoryItem[]; sourceUrl?: string } {
  const life = provider.lifecycle;
  if (!life) return { items: [] };
  const items: HistoryItem[] = [{ label: 'Status', value: life.status }];
  if (life.changedAt) items.push({ label: 'Changed', value: life.changedAt });
  if (life.previousNames?.length)
    items.push({ label: 'Previously named', value: life.previousNames.join(', ') });
  if (life.acquiredBy) items.push({ label: 'Acquired by', value: life.acquiredBy });
  if (life.note) items.push({ label: 'Note', value: life.note });
  return { items, sourceUrl: life.sourceUrl };
}
