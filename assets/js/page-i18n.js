// 안내 페이지(index · manual · faq · privacy · terms) 다국어 시작 — Pages 전용
// - i18n.js 다음, ottsub-icons.js 앞에 불러옴. <html data-i18n-extra="docs"> 라 안내 글 표(assets/i18n/docs/<lang>.json)도 함께 받음.
// - 언어 선택 칸: 개발 중이라 ?i18n=1 일 때만 머리글 오른쪽에 보임(설정 페이지와 같은 규칙). 바꾸면 새로고침.
(function () {
  'use strict';
  var I = window.OttSubI18n;
  if (!I) return;
  I.init({ reloadOnMismatch: true });

  function addPicker() {
    if (!I.devEnabled()) return;
    var host = document.querySelector('header.site .wrap') || document.querySelector('header .wrap') || document.querySelector('header');
    if (!host || document.getElementById('page-lang')) return;
    var sel = document.createElement('select');
    sel.id = 'page-lang';
    sel.className = 'page-lang';
    sel.setAttribute('aria-label', 'Language');
    sel.style.cssText = 'font:inherit;font-size:13px;padding:4px 6px;border:1px solid #d0d7de;border-radius:8px;background:#fff;color:#1f2328;';
    I.LANGS.forEach(function (code) {
      var o = document.createElement('option');
      o.value = code;
      o.textContent = I.NAMES[code] || code;
      sel.appendChild(o);
    });
    sel.value = I.lang();
    I.ready().then(function () { sel.value = I.lang(); });
    sel.addEventListener('change', function () {
      I.setLang(sel.value).then(function () { location.reload(); });
    });
    host.appendChild(sel);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addPicker);
  else addPicker();
})();
