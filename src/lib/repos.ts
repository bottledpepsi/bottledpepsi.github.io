import { SITE, type ProjectLink, type RepoData } from '../data/site';

export interface ResolvedProject {
  name: string;
  repo: RepoData;
  links: ProjectLink[];
}

const CACHE_KEY = 'bp_repos_v3';
const DAY = 24 * 60 * 60 * 1000;

export function formatRelativeTime(dateString: string | null, nowMs = Date.now()): string {
  if (!dateString) return '';
  const time = Date.parse(dateString);
  if (Number.isNaN(time)) return '';
  const diff = Math.max(0, nowMs - time);
  if (diff < DAY) return 'today';
  if (diff < 2 * DAY) return 'yesterday';
  if (diff < 7 * DAY) return `${Math.floor(diff / DAY)}d ago`;
  if (diff < 30 * DAY) return `${Math.floor(diff / (7 * DAY))}w ago`;
  if (diff < 365 * DAY) return `${Math.floor(diff / (30 * DAY))}mo ago`;
  return `${Math.floor(diff / (365 * DAY))}y ago`;
}

export function formatCount(count: number): string {
  if (count >= 999_950) return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(count);
}

export function mergeProjectLinks(configured: ProjectLink[], homepage: string | null): ProjectLink[] {
  if (!homepage) return configured;
  let safeUrl: string;
  try {
    const parsed = new URL(homepage);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return configured;
    safeUrl = parsed.href;
  } catch {
    return configured;
  }
  const normalize = (url: string) => url.replace(/\/+$/, '').toLowerCase();
  if (configured.some((link) => normalize(link.href) === normalize(safeUrl))) {
    return configured;
  }
  return [...configured, { kind: 'website', label: 'Website', href: safeUrl }];
}

export function sortProjectsByActivity(items: ResolvedProject[]): ResolvedProject[] {
  return [...items].sort((a, b) => {
    const ta = Date.parse(a.repo.pushed_at ?? '');
    const tb = Date.parse(b.repo.pushed_at ?? '');
    return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
  });
}

/** Keeps only configured repositories from a batched GitHub list response. */
export function indexConfiguredRepos(
  payload: Array<Partial<RepoData>>,
): Record<string, RepoData> {
  const byLower = new Map(SITE.projects.map((p) => [p.name.toLowerCase(), p]));
  const out: Record<string, RepoData> = {};

  for (const item of payload) {
    if (!item?.name) continue;
    const entry = byLower.get(item.name.toLowerCase());
    if (!entry) continue;
    out[entry.name] = {
      name: item.name,
      description: item.description ?? entry.fallback.description,
      homepage: item.homepage ?? entry.fallback.homepage,
      stargazers_count: typeof item.stargazers_count === 'number' ? item.stargazers_count : 0,
      language: item.language ?? entry.fallback.language,
      pushed_at: item.pushed_at ?? entry.fallback.pushed_at,
    };
  }
  return out;
}

export function resolveFromMap(repos: Record<string, RepoData> | undefined): ResolvedProject[] {
  return sortProjectsByActivity(
    SITE.projects.map((project) => {
      const repo = repos?.[project.name] ?? project.fallback;
      return {
        name: project.name,
        repo,
        links: mergeProjectLinks(project.links, repo.homepage),
      };
    }),
  );
}

export async function loadAllProjects(): Promise<ResolvedProject[]> {
  let cached: { repos: Record<string, RepoData>; ts: number } | undefined;
  try {
    cached = JSON.parse(localStorage.getItem(CACHE_KEY)!) ?? undefined;
  } catch {
    // Storage blocked or corrupt
  }
  if (cached && Date.now() - cached.ts <= SITE.cacheTtlMs) return resolveFromMap(cached.repos);

  let repos = cached?.repos ?? {};
  try {
    // The browser's HTTP cache handles ETag revalidation.
    const res = await fetch(
      `https://api.github.com/users/${SITE.githubUsername}/repos?per_page=100&sort=pushed`,
    );
    if (res.ok) repos = { ...repos, ...indexConfiguredRepos(await res.json()) };
    // Stamped on errors too, so a rate-limited visitor waits out the TTL before retrying.
    localStorage.setItem(CACHE_KEY, JSON.stringify({ repos, ts: Date.now() }));
  } catch {
    // Offline, bad response or storage full
  }
  return resolveFromMap(repos);
}
