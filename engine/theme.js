/* Loaded in <head> so the theme is set before the first paint and the page never flashes the wrong one. */
(function (global) {
  'use strict';

  var STORAGE_KEY = 'slide-templates-theme';
  var root = document.documentElement;
  var parameters = new URLSearchParams(global.location.search);

  function stored() {
    /* Storage throws in some private modes and embedded views; the theme still works, it just is not remembered. */
    try {
      return global.localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      return null;
    }
  }

  function isTheme(value) {
    return value === 'light' || value === 'dark';
  }

  function initial() {
    var requested = parameters.get('theme');
    if (isTheme(requested)) return requested;
    /* Paper is white: a printed deck defaults to light unless the URL asks for dark. */
    if (parameters.has('print-pdf')) return 'light';
    var saved = stored();
    if (isTheme(saved)) return saved;
    return global.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function set(theme, remember) {
    if (!isTheme(theme)) return;
    root.setAttribute('data-theme', theme);
    if (remember) {
      try {
        global.localStorage.setItem(STORAGE_KEY, theme);
      } catch (error) {
        /* Not remembered; see stored(). */
      }
    }
    document.dispatchEvent(new CustomEvent('deck:themechange', { detail: { theme: theme } }));
  }

  function current() {
    return root.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  }

  set(initial(), false);

  global.DeckTheme = {
    current: current,
    set: set,
    toggle: function () {
      set(current() === 'dark' ? 'light' : 'dark', true);
    }
  };
})(window);
