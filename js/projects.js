/* projects.js — renders the project cards, exposed as window.BP_PROJECTS */

(function () {
  'use strict';

  function config() { return window.BP_CONFIG || {}; }
  function format() { return window.BP_FORMAT || {}; }
  function github() { return window.BP_GITHUB || {}; }

  // Static icon markup (never contains user or API data)
  var STAR_SVG =
    '<svg class="star-icon" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">' +
      '<path d="M8 .25a.75.75 0 01.673.418l1.882 3.815 4.21.612a.75.75 0 01.416 1.279l-3.046 2.97.719 4.192a.75.75 0 01-1.088.791L8 12.347l-3.766 1.98a.75.75 0 01-1.088-.79l.72-4.194L.818 6.374a.75.75 0 01.416-1.28l4.21-.611L7.327.668A.75.75 0 018 .25z"/>' +
    '</svg>';

  var CLOCK_SVG =
    '<svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" focusable="false">' +
      '<path d="M1.5 8a6.5 6.5 0 1 1 13 0 6.5 6.5 0 0 1-13 0ZM8 0a8 8 0 1 0 0 16A8 8 0 0 0 8 0Zm.5 4.75a.75.75 0 0 0-1.5 0v3.5a.75.75 0 0 0 .471.696l2.5 1a.75.75 0 0 0 .557-1.392L8.5 7.742V4.75Z"/>' +
    '</svg>';

  var EXTERNAL_SVG =
    '<svg class="external-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false">' +
      '<path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6M15 3h6v6M10 14L21 3"/>' +
    '</svg>';

  /** Creates an element, optionally with a class and text (set as text, never HTML). */
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function metaItem(iconHTML) {
    var item = el('span', 'meta-item');
    if (iconHTML) item.insertAdjacentHTML('beforeend', iconHTML);
    return item;
  }

  /** Newest activity date for a repo. */
  function lastActivity(repo) {
    return repo.pushed_at || repo.updated_at;
  }

  function repoUrl(name) {
    var username = config().githubUsername || 'bottledpepsi';
    return 'https://github.com/' + encodeURIComponent(username) + '/' + encodeURIComponent(name) + '/';
  }

  /** Builds the stars / language / last-updated items for a repo. */
  function buildMeta(repo) {
    var F = format();
    var items = [];

    if (repo.stargazers_count > 0) {
      var stars = metaItem(STAR_SVG);
      var count = el('span', null, F.formatNumber(repo.stargazers_count));
      count.appendChild(el('span', 'sr-only', repo.stargazers_count === 1 ? ' star' : ' stars'));
      stars.appendChild(count);
      items.push(stars);
    }

    if (repo.language) {
      var lang = metaItem();
      var dot = el('span', 'language-dot');
      dot.setAttribute('aria-hidden', 'true');
      dot.style.setProperty('--dot', F.languageColor(repo.language));
      lang.appendChild(dot);
      lang.appendChild(el('span', null, repo.language));
      items.push(lang);
    }

    var activity = lastActivity(repo);
    var relTime = F.formatRelativeTime(activity);
    if (relTime) {
      var updated = metaItem(CLOCK_SVG);
      var time = el('time', null, relTime);
      time.dateTime = activity;
      updated.appendChild(el('span', 'sr-only', 'Updated '));
      updated.appendChild(time);
      items.push(updated);
    }

    return items;
  }

  /** Builds a card in its loading state; it is a real link. */
  function buildCard(name) {
    var card = el('a', 'project-card skeleton');
    card.href = repoUrl(name);
    card.target = '_blank';
    card.rel = 'noopener noreferrer';
    card.setAttribute('aria-busy', 'true');
    card.setAttribute('aria-label', 'Loading ' + name);

    // Static markup only
    card.innerHTML =
      '<div class="project-header">' +
        '<h3 class="project-name skeleton-text">Loading…</h3>' +
        EXTERNAL_SVG +
        '<span class="sr-only"> (opens in new tab)</span>' +
      '</div>' +
      '<p class="project-description skeleton-text">Fetching…</p>' +
      '<div class="project-meta"></div>';

    return card;
  }

  /** Fills a loading card with a fetch result. */
  function renderIntoCard(card, result) {
    card.classList.remove('skeleton');
    card.classList.add('loaded');
    card.removeAttribute('aria-busy');
    card.removeAttribute('aria-label');

    var nameEl = card.querySelector('.project-name');
    var descEl = card.querySelector('.project-description');
    var metaEl = card.querySelector('.project-meta');

    nameEl.classList.remove('skeleton-text');
    descEl.classList.remove('skeleton-text');

    if (!result.ok) {
      nameEl.textContent = result.name;
      descEl.textContent = result.reason === 'rate-limited'
        ? 'GitHub API rate limit reached — try again shortly.'
        : 'Could not load repository details.';
      metaEl.replaceChildren(el('span', 'meta-item', 'Unavailable'));
      // a missing repo has nothing to link to
      if (result.reason === 'not-found') card.removeAttribute('href');
      return;
    }

    var repo = result.repo;
    nameEl.textContent = repo.name;
    descEl.textContent = repo.description || 'No description available.';
    metaEl.replaceChildren.apply(metaEl, buildMeta(repo));
  }

  /** Sort key: newest activity first, failed repos last. */
  function activityTime(result) {
    if (!result.ok) return -Infinity;
    var time = new Date(lastActivity(result.repo)).getTime();
    return isNaN(time) ? -Infinity : time;
  }

  async function renderProjects() {
    var grid = document.getElementById('projects-grid');
    if (!grid) return;

    var names = config().projectNames || [];
    var cards = names.map(buildCard);
    grid.replaceChildren.apply(grid, cards);

    var results = await github().fetchRepos(names);

    var entries = results.map(function (result, i) {
      return { result: result, card: cards[i] };
    });
    entries.sort(function (a, b) {
      var ta = activityTime(a.result);
      var tb = activityTime(b.result);
      return ta === tb ? 0 : (tb > ta ? 1 : -1);
    });

    // Reorder the existing cards and fill them in with a small stagger.
    entries.forEach(function (entry, index) {
      grid.appendChild(entry.card);
      setTimeout(function () { renderIntoCard(entry.card, entry.result); }, index * 50);
    });
  }

  window.BP_PROJECTS = { renderProjects: renderProjects };
})();
