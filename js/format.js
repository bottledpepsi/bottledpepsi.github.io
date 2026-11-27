/* format.js — formatting helpers, exposed as window.BP_FORMAT */

(function () {
  'use strict';

  var MINUTE = 60 * 1000;
  var HOUR   = 60 * MINUTE;
  var DAY    = 24 * HOUR;
  var WEEK   = 7  * DAY;
  var MONTH  = 30 * DAY;
  var YEAR   = 365 * DAY;

  /** Short relative time like "3d ago"; returns "" for missing or invalid dates. */
  function formatRelativeTime(dateString) {
    if (!dateString) return '';
    var time = new Date(dateString).getTime();
    if (isNaN(time)) return '';

    var diff = Date.now() - time;
    if (diff < DAY)        return 'today';
    if (diff < 2 * DAY)    return 'yesterday';
    if (diff < WEEK)       return Math.floor(diff / DAY)   + 'd ago';
    if (diff < MONTH)      return Math.floor(diff / WEEK)  + 'w ago';
    if (diff < YEAR)       return Math.floor(diff / MONTH) + 'mo ago';
    return Math.floor(diff / YEAR) + 'y ago';
  }

  /** One decimal place, with a trailing ".0" removed. */
  function compact(value, suffix) {
    return value.toFixed(1).replace(/\.0$/, '') + suffix;
  }

  /** Compact count: 1234 → "1.2k", 1000 → "1k", 999999 → "1M". */
  function formatNumber(n) {
    if (n >= 999950) return compact(n / 1000000, 'M');
    if (n >= 1000)   return compact(n / 1000, 'k');
    return String(n);
  }

  /** Language colour, or neutral grey when unknown. */
  function languageColor(language) {
    var colors = (window.BP_CONFIG || {}).languageColors || {};
    if (!language) return '#8b949e';
    return colors[language] || '#8b949e';
  }

  window.BP_FORMAT = {
    formatRelativeTime: formatRelativeTime,
    formatNumber: formatNumber,
    languageColor: languageColor,
  };
})();
