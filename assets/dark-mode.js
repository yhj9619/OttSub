(function (global) {
  'use strict';

  var LS_SITE_THEME = 'ottsub_site_theme';

  function isDark() {
    try {
      return localStorage.getItem(LS_SITE_THEME) === 'dark';
    } catch (_) {
      return false;
    }
  }

  function applyDom(dark) {
    var root = document.documentElement;
    if (!root) return;
    if (dark) root.setAttribute('data-theme', 'dark');
    else root.removeAttribute('data-theme');
  }

  function syncButtons() {
    var dark = isDark();
    var btns = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      b.textContent = dark ? '☀️' : '🌙';
      b.setAttribute('aria-pressed', dark ? 'true' : 'false');
      b.title = dark ? '라이트 모드로 전환' : '다크 모드로 전환';
      b.classList.toggle('is-active', dark);
    }
  }

  function setDark(nextDark) {
    var dark = Boolean(nextDark);
    try {
      localStorage.setItem(LS_SITE_THEME, dark ? 'dark' : 'light');
    } catch (_) {}
    applyDom(dark);
    syncButtons();
    try {
      global.dispatchEvent(new CustomEvent('ottsub-theme-change', { detail: { dark: dark } }));
    } catch (_) {}
    return dark;
  }

  function toggle() {
    return setDark(!isDark());
  }

  // Apply immediately in <head> before paint
  applyDom(isDark());

  document.addEventListener('DOMContentLoaded', function () {
    syncButtons();
    var btns = document.querySelectorAll('[data-theme-toggle]');
    for (var i = 0; i < btns.length; i++) {
      btns[i].addEventListener('click', function () {
        toggle();
      });
    }
  });

  global.OttSubTheme = {
    isDark: isDark,
    setDark: setDark,
    toggle: toggle,
    syncButtons: syncButtons
  };
})(window);
