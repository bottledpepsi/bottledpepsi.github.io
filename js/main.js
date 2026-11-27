/* main.js — starts each module once the page is ready */

(function () {
  'use strict';

  function initCopyrightYear() {
    var el = document.getElementById('copyright-year');
    if (el) el.textContent = new Date().getFullYear();
  }

  function boot() {
    if (window.BP_PROJECTS) window.BP_PROJECTS.renderProjects();
    if (window.BP_THEME)    window.BP_THEME.init();
    initCopyrightYear();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
