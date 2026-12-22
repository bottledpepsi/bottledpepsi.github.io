import { SITE, type ProjectLink, type RepoData } from '../data/site';

export interface ResolvedProject {
  name: string;
  repo: RepoData;
  links: ProjectLink[];
}

interface RepoCachePayload {
  repos: Record<string, RepoData>;
  ts: number;
  etag?: string;
  rateLimitUntil?: number;
}

const CACHE_KEY = 'bp_repos_v3';
const DAY = 24 * 60 * 60 * 1000;
const FALLBACK_BACKOFF_MS = 10 * 60 * 1000;

let inflight: Promise<ResolvedProject[]> | null = null;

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
    const ta = Date.parse(a.repo.pushed_at || a.repo.updated_at || '');
    const tb = Date.parse(b.repo.pushed_at || b.repo.updated_at || '');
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
      updated_at: item.updated_at ?? entry.fallback.updated_at,
    };
  }
  return out;
}

/** Parses GitHub rate-limit headers into a future epoch ms when exhausted. */
export function parseRateLimitUntil(
  status: number,
  remaining: string | null,
  resetSec: string | null,
  retryAfterSec: string | null,
  nowMs = Date.now(),
): number | undefined {
  const exhausted = status === 429 || (status === 403 && remaining === '0') || remaining === '0';
  if (!exhausted) return undefined;
  const retry = retryAfterSec ? Number(retryAfterSec) : NaN;
  if (Number.isFinite(retry) && retry > 0) return nowMs + retry * 1000;
  const reset = resetSec ? Number(resetSec) : NaN;
  if (Number.isFinite(reset) && reset * 1000 > nowMs) return reset * 1000;
  return nowMs + FALLBACK_BACKOFF_MS;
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

function readCache(): RepoCachePayload | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RepoCachePayload;
    return parsed?.repos && typeof parsed.ts === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

function writeCache(payload: RepoCachePayload): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify(payload));
  } catch {
    // Storage blocked or full
  }
}

async function fetchProjectsOnce(): Promise<ResolvedProject[]> {
  const now = Date.now();
  const cached = readCache();
  const isFresh = cached && now >= cached.ts && now - cached.ts <= SITE.cacheTtlMs;
  const isBackedOff = cached?.rateLimitUntil && now < cached.rateLimitUntil;

  // Serve cached data immediately when fresh or during a rate-limit cooldown.
  if (cached && (isFresh || isBackedOff)) {
    return resolveFromMap(cached.repos);
  }

  try {
    const headers: Record<string, string> = { Accept: 'application/vnd.github.v3+json' };
    if (cached?.etag) headers['If-None-Match'] = cached.etag;

    // Single list request fetches all configured repos in 1 call (3x fewer than per-repo calls).
    const url = `https://api.github.com/users/${encodeURIComponent(SITE.githubUsername)}/repos?per_page=100&sort=pushed`;
    const res = await fetch(url, { headers });

    const rateLimitUntil = parseRateLimitUntil(
      res.status,
      res.headers.get('X-RateLimit-Remaining'),
      res.headers.get('X-RateLimit-Reset'),
      res.headers.get('Retry-After'),
    );

    // 304 Not Modified reuses cached data without counting against GitHub's rate limit.
    if (res.status === 304 && cached) {
      writeCache({ ...cached, ts: Date.now(), rateLimitUntil });
      return resolveFromMap(cached.repos);
    }

    if (!res.ok) {
      if (rateLimitUntil) {
        writeCache({
          repos: cached?.repos ?? {},
          ts: cached?.ts ?? Date.now(),
          etag: cached?.etag,
          rateLimitUntil,
        });
      }
      return resolveFromMap(cached?.repos);
    }

    const list = (await res.json()) as Array<Partial<RepoData>>;
    const repos = { ...(cached?.repos ?? {}), ...indexConfiguredRepos(list) };
    const etag = res.headers.get('ETag') ?? cached?.etag;
    writeCache({ repos, ts: Date.now(), etag, rateLimitUntil });
    return resolveFromMap(repos);
  } catch {
    return resolveFromMap(cached?.repos);
  }
}

export function loadAllProjects(): Promise<ResolvedProject[]> {
  if (!inflight) {
    inflight = fetchProjectsOnce().finally(() => {
      inflight = null;
    });
  }
  return inflight;
}
