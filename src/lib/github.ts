// Build-time GitHub star count. Never throws and never blocks a build for long: offline or
// rate-limited builds simply render the star button without a number.
const REPO = 'aliammari1/awesome-ai-tools';

export const repoUrl = `https://github.com/${REPO}`;

let cached: Promise<number | null> | undefined;

export function getStarCount(): Promise<number | null> {
  cached ??= (async () => {
    try {
      const headers: Record<string, string> = { Accept: 'application/vnd.github+json' };
      if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
      const res = await fetch(`https://api.github.com/repos/${REPO}`, {
        headers,
        signal: AbortSignal.timeout(4000),
      });
      if (!res.ok) return null;
      const data = (await res.json()) as { stargazers_count?: unknown };
      return typeof data.stargazers_count === 'number' ? data.stargazers_count : null;
    } catch {
      return null;
    }
  })();
  return cached;
}

export function formatStars(count: number): string {
  return count >= 1000 ? `${(count / 1000).toFixed(count >= 10000 ? 0 : 1)}k` : String(count);
}
