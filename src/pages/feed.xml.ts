import type { APIRoute } from 'astro';
import { atomResponse } from '../lib/feed-routes';

export const prerender = true;

// Global feed: new tools plus record changes (changes need git history at build time).
export const GET: APIRoute = ({ site }) => atomResponse('all', site);
