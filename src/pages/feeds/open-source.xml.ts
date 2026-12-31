import type { APIRoute } from 'astro';
import { atomResponse } from '../../lib/feed-routes';

export const prerender = true;

export const GET: APIRoute = ({ site }) => atomResponse('open-source', site);
