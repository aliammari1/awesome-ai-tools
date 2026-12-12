import type { APIRoute, GetStaticPaths } from 'astro';
import { atomResponse, loadFeeds } from '../../lib/feed-routes';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = async () => {
  const { feeds } = await loadFeeds();
  return feeds
    .filter((feed) => feed.slug.startsWith('category-'))
    .map((feed) => ({ params: { category: feed.slug.slice('category-'.length) } }));
};

export const GET: APIRoute = ({ params, site }) =>
  atomResponse(`category-${params.category}`, site);
