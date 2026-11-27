/* theme.js — theme toggle; flips data-theme and lets CSS handle the fade */

(function () {
  'use strict';

  function currentTheme() {
    return document.documentElement.getAttribute('data-theme') || 'dark';
  }

  /** Sets the toggle's label to describe what a click will do. */
  function syncLabel() {
    var toggle = document.getElementById('theme-toggle');
    if (!toggle) return;
    toggle.setAttribute(
      'aria-label',
      currentTheme() === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'
    );
  }

  function setTheme(next) {
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem('theme', next); } catch (e) { /* storage blocked */ }
    syncLabel();
  }

  function init() {
    var toggle = document.getElementById('theme-toggle');
    if (!toggle) return;

    syncLabel();
    toggle.addEventListener('click', function () {
      setTheme(currentTheme() === 'dark' ? 'light' : 'dark');
    });
  }

  window.BP_THEME = { init: init, setTheme: setTheme, currentTheme: currentTheme };
})();
