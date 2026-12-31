export const ROTATION_WEEKS = 26;
const KEYS = new Set([
  'week',
  'toolId',
  'reason',
  'reviewer',
  'conflictOfInterest',
  'disclosure',
  'illustrativeSeed',
]);
// Superlatives and ranking language are not allowed: selections state recorded facts only.
const BANNED =
  /#1\b|\b(best|greatest|ultimate|unmatched|unrivaled|unrivalled|leading|top[- ]rated|number one|world[- ]class|must[- ]have|game[- ]changing|revolutionary|incredible|amazing|perfect|finest|superior|recommended)\b/i;

/** Monotonic week number so rotation distance can be computed without date libraries. */
export function weekIndex(week) {
  const [year, w] = week.split('-W').map(Number);
  return year * 53 + w;
}

export function validateEntries(entries, toolIds) {
  const errors = [];
  if (!Array.isArray(entries)) return ['File must contain a JSON array.'];
  const seenWeeks = new Set();
  const lastSeen = new Map();
  const sorted = entries
    .map((entry, index) => ({ entry, index }))
    .filter(({ entry }) => typeof entry?.week === 'string')
    .sort((a, b) => weekIndex(a.entry.week) - weekIndex(b.entry.week));
  entries.forEach((entry, index) => {
    const at = `entry ${index}${entry?.week ? ` (${entry.week})` : ''}`;
    if (!entry || typeof entry !== 'object' || Array.isArray(entry))
      return errors.push(`${at}: must be an object.`);
    for (const key of Object.keys(entry))
      if (!KEYS.has(key)) errors.push(`${at}: unknown field "${key}".`);
    if (!/^\d{4}-W(0[1-9]|[1-4]\d|5[0-3])$/.test(entry.week ?? ''))
      errors.push(`${at}: week must look like 2026-W47.`);
    else if (seenWeeks.has(entry.week)) errors.push(`${at}: duplicate week.`);
    else seenWeeks.add(entry.week);
    if (typeof entry.toolId !== 'string' || !toolIds.has(entry.toolId))
      errors.push(`${at}: toolId "${entry.toolId}" is not a catalog record.`);
    if (typeof entry.reason !== 'string' || entry.reason.length < 20 || entry.reason.length > 400)
      errors.push(`${at}: reason must be 20-400 characters.`);
    else if (BANNED.test(entry.reason))
      errors.push(
        `${at}: reason contains superlative or ranking language (${entry.reason.match(BANNED)[0]}).`,
      );
    if (typeof entry.reviewer !== 'string' || !entry.reviewer.trim())
      errors.push(`${at}: reviewer is required.`);
    if (!['none', 'declared'].includes(entry.conflictOfInterest))
      errors.push(`${at}: conflictOfInterest must be "none" or "declared".`);
    if (
      entry.conflictOfInterest === 'declared' &&
      (typeof entry.disclosure !== 'string' || !entry.disclosure.trim())
    )
      errors.push(`${at}: a declared conflict of interest needs a disclosure.`);
    if (entry.conflictOfInterest === 'none' && entry.disclosure)
      errors.push(`${at}: disclosure given but conflictOfInterest is "none".`);
    if ('illustrativeSeed' in entry && typeof entry.illustrativeSeed !== 'boolean')
      errors.push(`${at}: illustrativeSeed must be a boolean.`);
  });
  for (const { entry } of sorted) {
    if (!/^\d{4}-W\d\d$/.test(entry.week) || typeof entry.toolId !== 'string') continue;
    const previous = lastSeen.get(entry.toolId);
    if (previous !== undefined && weekIndex(entry.week) - previous < ROTATION_WEEKS)
      errors.push(
        `${entry.week}: ${entry.toolId} was already featured within the last ${ROTATION_WEEKS} weeks.`,
      );
    lastSeen.set(entry.toolId, weekIndex(entry.week));
  }
  return errors;
}
