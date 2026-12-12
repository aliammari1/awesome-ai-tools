/**
 * What a tool's mark shows: initials by default, a single-colour brand icon only for a mapping a
 * maintainer has reviewed (catalog/icons/map.json, docs/brand-icons.md). Candidates never render.
 */
import iconMap from '../../catalog/icons/map.json' with { type: 'json' };
import { iconPaths } from './icons-data';

interface IconMapping {
  toolId: string;
  iconSlug: string;
  matchBasis: 'exact-name' | 'exact-hostname';
  status: 'candidate' | 'reviewed' | 'rejected';
  verifiedBy: string | null;
  verifiedAt: string | null;
}

/** First letters of the first two words: the safe default for every tool. */
export function toolInitials(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join('');
}

const reviewed = new Map<string, IconMapping>(
  (iconMap.mappings as IconMapping[])
    .filter((m) => m.status === 'reviewed' && m.verifiedBy && m.verifiedAt && iconPaths[m.iconSlug])
    .map((m) => [m.toolId, m]),
);

export interface ToolMarkData {
  initials: string;
  /** SVG path data (24x24 viewBox) when a reviewed icon exists, otherwise null. */
  iconPath: string | null;
  iconSlug: string | null;
}

export function toolMark(tool: { id: string; name: string }): ToolMarkData {
  const mapping = reviewed.get(tool.id);
  return {
    initials: toolInitials(tool.name),
    iconPath: mapping ? (iconPaths[mapping.iconSlug] ?? null) : null,
    iconSlug: mapping?.iconSlug ?? null,
  };
}
