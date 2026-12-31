import { locales, type Locale } from '../../lib/locales';

/**
 * OpenSearch 1.1 description document. Queries go to the directory search on the locale home
 * page (`/<locale>/?q=...#directory`), which runs the same client-side search as the site box.
 *
 * No `application/x-suggestions+json` Url is advertised on purpose: the site is static, so a
 * suggestion endpoint cannot filter by the typed prefix and browsers would show unrelated
 * names. /opensearch/suggest.json is published for clients that filter locally.
 */
export function openSearchXml(
  origin: string,
  locale: Locale,
  selfPath = `/opensearch/${locale}.xml`,
): string {
  const escape = (value: string) =>
    value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
  const self = `${origin}${selfPath}`;
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<OpenSearchDescription xmlns="http://a9.com/-/spec/opensearch/1.1/">',
    '  <ShortName>Awesome AI Tools</ShortName>',
    '  <Description>Search the open catalog of plainly described AI tools.</Description>',
    '  <InputEncoding>UTF-8</InputEncoding>',
    `  <Image width="32" height="32" type="image/svg+xml">${escape(origin)}/favicon.svg</Image>`,
    `  <Image width="180" height="180" type="image/png">${escape(origin)}/apple-touch-icon.png</Image>`,
    `  <Url type="text/html" method="get" template="${escape(origin)}/${locale}/?q={searchTerms}#directory" />`,
    `  <Url type="application/opensearchdescription+xml" rel="self" template="${escape(self)}" />`,
    '</OpenSearchDescription>',
    '',
  ].join('\n');
}

export const openSearchHeaders = {
  'Content-Type': 'application/opensearchdescription+xml; charset=utf-8',
};

export const openSearchLocales = locales;
