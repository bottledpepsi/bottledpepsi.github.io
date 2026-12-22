import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatCount,
  formatRelativeTime,
  indexConfiguredRepos,
  mergeProjectLinks,
  parseRateLimitUntil,
  sortProjectsByActivity,
  type ResolvedProject,
} from './repos';

test('formatRelativeTime handles boundaries and invalid dates', () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  assert.equal(formatRelativeTime(null, now), '');
  assert.equal(formatRelativeTime('invalid', now), '');
  assert.equal(formatRelativeTime('2026-12-21T08:00:00Z', now), 'today');
  assert.equal(formatRelativeTime('2026-12-20T08:00:00Z', now), 'yesterday');
  assert.equal(formatRelativeTime('2026-12-18T12:00:00Z', now), '3d ago');
  assert.equal(formatRelativeTime('2026-12-07T12:00:00Z', now), '2w ago');
  assert.equal(formatRelativeTime('2026-10-20T12:00:00Z', now), '2mo ago');
  assert.equal(formatRelativeTime('2024-12-01T12:00:00Z', now), '2y ago');
});

test('formatCount compacts thousands and millions', () => {
  assert.equal(formatCount(0), '0');
  assert.equal(formatCount(42), '42');
  assert.equal(formatCount(1000), '1k');
  assert.equal(formatCount(1234), '1.2k');
  assert.equal(formatCount(999950), '1M');
});

test('mergeProjectLinks deduplicates normalized URLs and blocks unsafe schemes', () => {
  const base = [{ kind: 'github' as const, label: 'GitHub', href: 'https://github.com/u/r' }];
  assert.equal(mergeProjectLinks(base, 'javascript:alert(1)').length, 1);
  assert.equal(
    mergeProjectLinks(
      [...base, { kind: 'website', label: 'Website', href: 'https://example.com/' }],
      'https://example.com',
    ).length,
    2,
  );
  const merged = mergeProjectLinks(base, 'https://example.com/docs');
  assert.equal(merged.length, 2);
  assert.equal(merged[1].kind, 'website');
});

test('indexConfiguredRepos keeps only configured repos from batched GitHub response', () => {
  const indexed = indexConfiguredRepos([
    { name: 'unrelated-repo', description: 'skip me' },
    { name: 'c-chess', description: 'Updated desc', language: 'C++', stargazers_count: 12 },
  ]);
  assert.equal(indexed['unrelated-repo'], undefined);
  assert.equal(indexed['C-Chess'].description, 'Updated desc');
  assert.equal(indexed['C-Chess'].stargazers_count, 12);
});

test('parseRateLimitUntil honors Retry-After and X-RateLimit-Reset when exhausted', () => {
  const now = 1_000_000;
  assert.equal(parseRateLimitUntil(200, '42', null, null, now), undefined);
  assert.equal(parseRateLimitUntil(429, null, null, '120', now), now + 120_000);
  assert.equal(parseRateLimitUntil(403, '0', '2000', null, now), 2_000_000);
  assert.equal(parseRateLimitUntil(403, '0', null, null, now), now + 600_000);
});

test('sortProjectsByActivity orders newest pushed_at first', () => {
  const make = (name: string, pushed_at: string): ResolvedProject => ({
    name,
    links: [],
    repo: {
      name,
      description: null,
      homepage: null,
      stargazers_count: 0,
      language: null,
      pushed_at,
      updated_at: null,
    },
  });
  const sorted = sortProjectsByActivity([
    make('MineTuner-HUD', '2026-10-24T11:45:43Z'),
    make('C-Chess', '2026-12-14T08:18:17Z'),
    make('Python-Chess', '2026-12-08T09:49:23Z'),
  ]);
  assert.deepEqual(
    sorted.map((p) => p.name),
    ['C-Chess', 'Python-Chess', 'MineTuner-HUD'],
  );
});
