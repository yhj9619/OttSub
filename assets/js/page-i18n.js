// 안내 페이지(index · manual · faq · privacy · terms) 다국어 시작 — Pages 전용
// - i18n.js 다음, ottsub-icons.js 앞에 불러옴. <html data-i18n-extra="docs"> 라 안내 글 표(assets/i18n/docs/<lang>.json)도 함께 받음.
// - 언어 선택 칸: 머리글 오른쪽(설정 페이지와 같은 규칙). 바꾸면 새로고침.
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
    // 언어 칸과 ☰ 버튼을 한 묶음으로 → 머리글 오른쪽 끝에 (휴대폰에서 ☰가 가운데로 밀리지 않게, ☰가 맨 끝)
    var toggle = host.querySelector('.menu-toggle');
    if (toggle) {
      var tools = document.createElement('span');
      tools.className = 'page-tools';
      tools.style.cssText = 'display:flex;align-items:center;gap:8px;flex-shrink:0;';
      host.insertBefore(tools, toggle);
      tools.appendChild(sel);
      tools.appendChild(toggle);
    } else {
      host.appendChild(sel);
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addPicker);
  else addPicker();

  // 한국어를 배우는 언어(en · ja · zh) 화면 = 한국어 학습자용으로 바꿈 (한국어 화면은 HTML 그대로)
  // - 소개 영상(index.html .promo-video iframe): data-video-learn의 영어 영상(YouTube 영상 ID 11자)
  // - 그림 img[data-learn-src]: 주소의 {lang}을 지금 언어로 바꾼 그림 + class is-learn (첫 화면 사전 창 그림)
  // - [data-audience="ko"]: 한국어 사용자에게만 맞는 줄(일본어 · 중국어 영상 DeepL 시간, 중국어 · 일본어 · 영어 사전 설명 등) → 숨김
  // - [data-audience="learner"]: 학습자에게만 보이는 줄(처음에는 hidden) → 보임
  function applyLearnerView() {
    if (!I.learnsKorean()) return;
    var frame = document.querySelector('iframe[data-video-learn]');
    var id = frame ? frame.getAttribute('data-video-learn') || '' : '';
    if (frame && /^[A-Za-z0-9_-]{11}$/.test(id)) {
      var src = 'https://www.youtube.com/embed/' + id;
      if (frame.getAttribute('src') !== src) frame.setAttribute('src', src);
    }
    var lang = I.lang();
    if (/^[A-Za-z-]+$/.test(lang)) {
      var imgs = document.querySelectorAll('img[data-learn-src]');
      for (var i = 0; i < imgs.length; i++) {
        var u = (imgs[i].getAttribute('data-learn-src') || '').replace('{lang}', lang);
        if (!/^\.\/assets\/[\w./-]+$/.test(u) || imgs[i].getAttribute('src') === u) continue;
        imgs[i].setAttribute('src', u);
        imgs[i].classList.add('is-learn');
      }
    }
    var koOnly = document.querySelectorAll('[data-audience="ko"]');
    for (var j = 0; j < koOnly.length; j++) koOnly[j].setAttribute('hidden', '');
    var onlyLearner = document.querySelectorAll('[data-audience="learner"]');
    for (var m = 0; m < onlyLearner.length; m++) onlyLearner[m].removeAttribute('hidden');
    // 숨긴 줄이 있으면 알림(faq 질문 개수 다시 셈)
    try { document.dispatchEvent(new CustomEvent('ottsub-learner-view')); } catch (_) {}
  }
  I.ready().then(function () {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', applyLearnerView);
    else applyLearnerView();
  });
})();
