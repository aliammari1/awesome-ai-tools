import type { APIRoute } from 'astro';
import { getCatalog, newestCatalogDate, toolDate } from '../../lib/catalog';

export const prerender = true;

export const GET: APIRoute = async () => {
  const { tools, categories } = await getCatalog();
  const categoryNames = Object.fromEntries(categories.map((c) => [c.id, c.name]));

  const payload = {
    version: 1,
    updatedAt: newestCatalogDate(tools),
    count: tools.length,
    tools: tools.map((tool) => ({
      id: tool.id,
      name: tool.name,
      url: tool.url,
      description: tool.description,
      category: tool.category,
      categoryName: categoryNames[tool.category] ?? tool.category,
      subcategory: tool.subcategory,
      pricing: tool.pricing,
      openSource: tool.openSource,
      tags: tool.tags ?? [],
      lastChecked: tool.lastChecked ?? null,
      metadataSourceUrl: tool.metadataSourceUrl ?? null,
      status: tool.status,
      source: tool.source,
      addedDate: toolDate(tool),
      ...(tool.schemaVersion !== undefined ? { schemaVersion: tool.schemaVersion } : {}),
      ...(tool.provenance ? { provenance: tool.provenance } : {}),
      ...(tool.entityType ? { entityType: tool.entityType } : {}),
      ...(tool.providerId ? { providerId: tool.providerId } : {}),
      ...(tool.capabilities?.length ? { capabilities: tool.capabilities } : {}),
      ...(tool.openness ? { openness: tool.openness } : {}),
      ...(tool.protocols?.length ? { protocols: tool.protocols } : {}),
      ...(tool.interfaces?.length ? { interfaces: tool.interfaces } : {}),
      ...(tool.platforms?.length ? { platforms: tool.platforms } : {}),
      ...(tool.deployment ? { deployment: tool.deployment } : {}),
      ...(tool.pricingDetail ? { pricingDetail: tool.pricingDetail } : {}),
      ...(tool.lifecycle ? { lifecycle: tool.lifecycle } : {}),
      ...(tool.evidence?.length ? { evidence: tool.evidence } : {}),
      ...(tool.verification ? { verification: tool.verification } : {}),
      ...(tool.awesomePick ? { awesomePick: tool.awesomePick } : {}),
      ...(tool.useCases?.length ? { useCases: tool.useCases } : {}),
      ...(tool.relationships?.length ? { relationships: tool.relationships } : {}),
      ...(tool.bestFor?.length ? { bestFor: tool.bestFor } : {}),
      ...(tool.privacy ? { privacy: tool.privacy } : {}),
      ...(tool.modelCompatibility ? { modelCompatibility: tool.modelCompatibility } : {}),
    })),
  };

  return new Response(JSON.stringify(payload, null, 2) + '\n', {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
