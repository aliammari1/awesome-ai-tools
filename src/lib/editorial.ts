// Tool of the Week archive. The data file is validated by scripts/validate-editorial.mjs.
// import.meta.glob tolerates a missing file (the test fixture repo has no editorial folder).
const files = import.meta.glob<WeeklyPick[]>('../../catalog/editorial/tool-of-the-week.json', {
  eager: true,
  import: 'default',
});
const entries: WeeklyPick[] = Object.values(files)[0] ?? [];

export interface WeeklyPick {
  week: string;
  toolId: string;
  reason: string;
  reviewer: string;
  conflictOfInterest: 'none' | 'declared';
  disclosure?: string;
  illustrativeSeed?: boolean;
}

/** Monday (YYYY-MM-DD, UTC) of an ISO week such as 2026-W47. */
export function weekStart(week: string): string {
  const [year, w] = week.split('-W').map(Number);
  const jan4 = new Date(Date.UTC(year, 0, 4));
  const monday = new Date(jan4.getTime() - ((jan4.getUTCDay() + 6) % 7) * 86400000);
  return new Date(monday.getTime() + (w - 1) * 7 * 86400000).toISOString().slice(0, 10);
}

export const weekEnd = (week: string): string =>
  new Date(Date.parse(weekStart(week)) + 6 * 86400000).toISOString().slice(0, 10);

/** Newest first. */
export const weeklyPicks = (): WeeklyPick[] =>
  [...entries].sort((a, b) => b.week.localeCompare(a.week));
