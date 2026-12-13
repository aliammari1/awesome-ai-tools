import type { APIRoute, GetStaticPaths } from 'astro';
import { siteOrigin } from '../../lib/site';
import { openSearchHeaders, openSearchLocales, openSearchXml } from './_descriptor';

export const prerender = true;

export const getStaticPaths: GetStaticPaths = () =>
  openSearchLocales.map((locale) => ({ params: { locale } }));

export const GET: APIRoute = ({ site, params }) => {
  const locale = openSearchLocales.find((entry) => entry === params.locale);
  if (!locale) return new Response('Not found', { status: 404 });
  return new Response(openSearchXml(siteOrigin(site), locale), { headers: openSearchHeaders });
};
