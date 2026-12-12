// Astro-side glue: loads the catalog once per build and serves every Atom feed from it.
import { getCatalog } from './catalog';
import { siteOrigin } from './site';
import {
  RESERVED_FEED_SLUGS,
  buildFeedSet,
  readHistory,
  renderAtom,
  type AtomFeed,
  type FeedCategory,
  type FeedTool,
} from './feeds';

let cached: Promise<{ feeds: AtomFeed[]; available: boolean; reason: string }> | undefined;

export function loadFeeds() {
  cached ??= (async () => {
    const { tools, categories } = await getCatalog();
    for (const category of categories)
      if (RESERVED_FEED_SLUGS.includes(category.id))
        throw new Error(`Category id "${category.id}" collides with a reserved feed name`);
    const history = readHistory();
    const set = buildFeedSet({
      tools: tools as unknown as FeedTool[],
      categories: categories as unknown as FeedCategory[],
      history,
    });
    return { feeds: set.feeds, available: history.available, reason: history.reason };
  })();
  return cached;
}

export async function atomResponse(slug: string, site: URL | undefined): Promise<Response> {
  const { feeds } = await loadFeeds();
  const feed = feeds.find((f) => f.slug === slug);
  if (!feed) return new Response('Not found', { status: 404 });
  const origin = siteOrigin(site);
  return new Response(renderAtom(feed, origin), {
    headers: { 'Content-Type': 'application/atom+xml; charset=utf-8' },
  });
}
