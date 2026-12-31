import type { APIRoute } from 'astro';
import { siteOrigin } from '../lib/site';
import { openSearchHeaders, openSearchXml } from './opensearch/_descriptor';

export const prerender = true;

/** Default (English) descriptor. Locale variants live at /opensearch/<locale>.xml. */
export const GET: APIRoute = ({ site }) =>
  new Response(openSearchXml(siteOrigin(site), 'en', '/opensearch.xml'), {
    headers: openSearchHeaders,
  });
