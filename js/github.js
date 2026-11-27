/* github.js — GitHub API client with a localStorage cache, exposed as window.BP_GITHUB */

(function () {
  'use strict';

  var CACHE_PREFIX = 'bp_repo_';
  var DEFAULT_TTL = 30 * 60 * 1000;

  function config() {
    return window.BP_CONFIG || {};
  }

  /** Keeps only the fields the page uses. */
  function slim(repo) {
    return {
      name: repo.name,
      description: repo.description,
      stargazers_count: repo.stargazers_count,
      language: repo.language,
      pushed_at: repo.pushed_at,
      updated_at: repo.updated_at,
    };
  }

  /** Returns { data, fresh } for a cached repo, or null if none. */
  function readCache(repoName) {
    try {
      var raw = localStorage.getItem(CACHE_PREFIX + repoName);
      if (!raw) return null;
      var entry = JSON.parse(raw);
      if (!entry || !entry.data) return null;
      var ttl = config().cacheTtlMs || DEFAULT_TTL;
      return { data: entry.data, fresh: Date.now() - entry.ts <= ttl };
    } catch (e) {
      return null;
    }
  }

  function writeCache(repoName, data) {
    try {
      localStorage.setItem(
        CACHE_PREFIX + repoName,
        JSON.stringify({ data: data, ts: Date.now() })
      );
    } catch (e) {
      // storage full or blocked: skip caching
    }
  }

  /** Fetches one repo; falls back to stale cache if the request fails. */
  async function fetchRepo(repoName) {
    var cached = readCache(repoName);
    if (cached && cached.fresh) return { ok: true, repo: cached.data };

    function fail(reason) {
      if (cached) return { ok: true, repo: cached.data };
      return { ok: false, name: repoName, reason: reason };
    }

    var username = config().githubUsername || 'bottledpepsi';

    try {
      var response = await fetch(
        'https://api.github.com/repos/' + encodeURIComponent(username) +
          '/' + encodeURIComponent(repoName),
        { headers: { Accept: 'application/vnd.github.v3+json' } }
      );

      if (response.status === 403 || response.status === 429) return fail('rate-limited');
      if (response.status === 404) return { ok: false, name: repoName, reason: 'not-found' };
      if (!response.ok) {
        console.error('[bottledpepsi] GitHub returned HTTP ' + response.status + ' for "' + repoName + '"');
        return fail('network');
      }

      var data = slim(await response.json());
      writeCache(repoName, data);
      return { ok: true, repo: data };
    } catch (e) {
      console.error('[bottledpepsi] Failed to fetch "' + repoName + '":', e);
      return fail('network');
    }
  }

  /** Fetches all repos in parallel; never rejects. */
  async function fetchRepos(projectNames) {
    return Promise.all(projectNames.map(fetchRepo));
  }

  window.BP_GITHUB = { fetchRepos: fetchRepos, fetchRepo: fetchRepo };
})();
