// Static SVG badges for tool owners (ALI-276). Wording and trust rules: docs/BADGES-DESIGN.md
// and docs/badges.md. Pure functions so the route and any script can share them.
import type { Tool } from '../../lib/catalog';

const FONT = 'Verdana,DejaVu Sans,system-ui,sans-serif';
const HEIGHT = 20;
const NOTE = 'Listing is not an endorsement.';

const escape = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Approximate rendered width at 11px; cheap and stable, no font metrics dependency. */
const textWidth = (text: string) => Math.ceil(text.length * 6.6 + 1);

export function renderBadge(label: string, message: string, title: string): string {
  const pad = 8;
  const labelW = textWidth(label) + pad * 2;
  const messageW = textWidth(message) + pad * 2;
  const width = labelW + messageW;
  const text = (x: number, content: string, fill: string) =>
    `<text x="${x}" y="14" text-anchor="middle" fill="${fill}" font-family="${FONT}" font-size="11">${escape(content)}</text>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-label="${escape(label + ': ' + message)}">`,
    `<title>${escape(title)}</title>`,
    `<clipPath id="r"><rect width="${width}" height="${HEIGHT}" rx="3"/></clipPath>`,
    `<g clip-path="url(#r)">`,
    `<rect width="${labelW}" height="${HEIGHT}" fill="#3b4559"/>`,
    `<rect x="${labelW}" width="${messageW}" height="${HEIGHT}" fill="#2b62ff"/>`,
    `</g>`,
    text(labelW / 2, label, '#ffffff'),
    text(labelW + messageW / 2, message, '#ffffff'),
    `</svg>`,
    '',
  ].join('');
}

type BadgeTool = Pick<Tool, 'id' | 'name' | 'status'> & {
  verification?: { retrievedAt: string; checkedBy: string } | null;
};

/** Every listed tool gets a Listed badge. Nothing else qualifies. */
export const listedBadge = (tool: BadgeTool): string | null =>
  tool.status === 'listed'
    ? renderBadge(
        'Listed on',
        'Awesome AI Tools',
        `${tool.name}: listed on Awesome AI Tools. ${NOTE}`,
      )
    : null;

/**
 * Source-checked requires a maintainer-recorded `verification` record with a date and checker.
 * Provenance (vendor-submission, claimed, community) is never consulted, so it cannot unlock
 * this badge. The date shown is the last check date, not the build date.
 */
export const checkedBadge = (tool: BadgeTool): string | null =>
  tool.status === 'listed' && tool.verification?.retrievedAt && tool.verification.checkedBy
    ? renderBadge(
        'Source-checked',
        tool.verification.retrievedAt,
        `${tool.name}: record compared with the tool's public sources on ${tool.verification.retrievedAt}. ${NOTE}`,
      )
    : null;

export const BADGE_NOTE = NOTE;
