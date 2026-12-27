/*
 * OttSub 아이콘 이미지 (PC 확장 ↔ Pages 공용 — 두 저장소에 같은 파일로 유지)
 * window.OttSubIcons
 *  - 화면 글자 속 이모지(FILES 목록)를 직접 만든 아이콘 PNG로 바꿔 그림 (MutationObserver)
 *    · 퀴즈 보기 버튼(.quiz-opt, .ai-choice-btn)과 [data-no-ico] 안쪽, 입력칸·select·canvas는 제외
 *  - 버튼 · 탭 · 칩(CTRL_SEL) 글자 맨 앞의 장식 이모지는 아이콘으로 바꾸지 않고 아예 지움 (UI 정돈 A안, 2026-12-28 —
 *    버튼마다 그림이 붙으면 화면이 어수선해서). 예외: ✨(AI 표시), 이모지만 있는 버튼(🔊 등), 하단 메뉴 · 메뉴 탭 · 퀴즈 종류 칸(KEEP_SEL),
 *    [data-keep-ico] 안쪽. 번역 키 · 원문은 그대로 두고 그릴 때만 지움
 *  - avatar(emoji): 랭킹 캐릭터 16종(3D 점토 그림) / theme(id): 카드 테마 21종
 * 아이콘 폴더: <html data-icon-base="…/">가 있으면 그 경로, 없으면 이 스크립트 옆 icons/
 */
(function (global) {
  'use strict';

  var FILES = {
    '📖': 'vocab', '💬': 'sentences', '🗂': 'cards', '✏': 'quiz', '📊': 'stats', '🏆': 'rank', '⚙': 'settings',
    '📝': 'mc', '⚡': 'speed', '🎙': 'speak', '🃏': 'match', '🧩': 'scramble', '🌧': 'rain',
    '✨': 'ai', '🔀': 'shuffle', '🎬': 'movie', '🎧': 'listen', '☀': 'sun', '🔥': 'fire',
    '🔄': 'refresh', '🔁': 'refresh', '💧': 'drop', '🙈': 'hide', '👁': 'eye',
    '🌊': 'wave', '🎯': 'target', '🏅': 'medal', '🧊': 'ice', '📦': 'box', '📈': 'chart_up',
    '📅': 'calendar', '🗓': 'calendar', '📚': 'books', '💯': 'perfect', '🌍': 'globe', '🌐': 'globe',
    '🥇': 'gold', '🥈': 'silver', '🥉': 'bronze', '🦉': 'owl', '🌅': 'sunrise', '🏖': 'beach',
    '🏃': 'runner', '🎪': 'tent', '🎉': 'party', '💡': 'bulb', '🔊': 'speaker', '📸': 'camera',
    '🏁': 'flag', '💪': 'dumbbell', '👍': 'thumbs', '⭐': 'star', '🌟': 'star', '🏄': 'surf',
    '⏱': 'timer', '⏳': 'timer', '🫧': 'bubbles', '🌀': 'whirl', '🌌': 'galaxy', '🐳': 'whale',
    '🔒': 'lock', '⭕': 'ox_o', '❌': 'ox_x', '🔔': 'bell', '✅': 'check', '🏠': 'home', '📘': 'manual', '❓': 'faq', '📄': 'terms', '🔍': 'search', '🔑': 'key', '📲': 'phone', '📱': 'phone', '🌙': 'moon', '🪟': 'window', '📜': 'scroll', '🗣': 'talk', '📒': 'notebook', '🔢': 'numbers', '📋': 'clipboard', '👤': 'user', '🎤': 'mic', '✍': 'write', '📌': 'pin', '🎨': 'palette', '⏹': 'stop'
  };

  var AVATARS = {
    '🐳': 'av_whale', '🐬': 'av_dolphin', '🦦': 'av_otter', '🦊': 'av_fox',
    '🐼': 'av_panda', '🐱': 'av_cat', '🐶': 'av_dog', '🐰': 'av_rabbit',
    '🦉': 'av_owl', '🐧': 'av_penguin', '🐻': 'av_bear', '🦁': 'av_lion',
    '🐯': 'av_tiger', '🐸': 'av_frog', '🦄': 'av_unicorn', '🐝': 'av_bee',
    '🐩': 'av_maltese'
  };

  var THEMES = ['default', 'flashcard', 'sticky', 'forest', 'paper', 'pastel', 'dark', 'chalk', 'ocean', 'sheet',
    'hanji', 'obang', 'bangwi', 'irworobong', 'dancheong', 'taegeuk', 'jogakbo', 'celadon', 'najeon', 'munsal', 'minhwa'];

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, CANVAS: 1, svg: 1, SVG: 1, NOSCRIPT: 1 };
  var SKIP_SEL = '.quiz-opt, .ai-choice-btn, [data-no-ico], [contenteditable="true"]';
  var CTRL_SEL = 'button, .btn, [role="tab"], .chip, .lang-chip, .ott-mini-btn';
  var KEEP_SEL = '.nav-tab, .view-tab, .quiz-mode-tab, .bottom-nav, [data-keep-ico]';
  // 글자 맨 앞 이모지(+ 이음 · 변형 선택자) 뒤에 띄어쓰기와 다른 글자가 이어질 때
  var RE_LEAD = /^(\s*)((?:\p{Extended_Pictographic}\uFE0F?(?:\u200D\p{Extended_Pictographic}\uFE0F?)*))\s+(?=\S)/u;

  var scriptBase = '';
  try {
    var cs = document.currentScript;
    if (cs && cs.src) scriptBase = cs.src.replace(/[^/]*$/, '') + 'icons/';
  } catch (e) { /* ignore */ }

  function base() {
    var b = document.documentElement && document.documentElement.getAttribute('data-icon-base');
    return b || scriptBase || 'icons/';
  }

  function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  var keys = Object.keys(FILES).sort(function (a, b) { return b.length - a.length; });
  var ALT = keys.map(escapeRe).join('|');
  var RE_ANY = new RegExp('(?:' + ALT + ')');
  var RE_ALL = new RegExp('(' + ALT + ')\\uFE0F?', 'g');

  function stripVs(s) { return String(s || '').replace(/️/g, ''); }

  function url(name) { return base() + name + '.png'; }

  function img(name, cls) {
    var el = document.createElement('img');
    el.className = 'oi' + (cls ? ' ' + cls : '');
    el.src = url(name);
    el.alt = '';
    el.draggable = false;
    el.decoding = 'async';
    el.setAttribute('data-oi', name);
    return el;
  }

  function fileFor(emoji) { return FILES[stripVs(emoji)] || ''; }

  function avatarFile(emoji) { return AVATARS[stripVs(emoji)] || ''; }
  function avatarUrl(emoji) { var f = avatarFile(emoji); return f ? url(f) : ''; }

  // 캐릭터: 그림이 있으면 <img>, 없으면 이모지 글자
  function avatar(emoji, cls) {
    var f = avatarFile(emoji);
    if (f) {
      var el = img(f, 'oi-avatar' + (cls ? ' ' + cls : ''));
      el.alt = String(emoji || '');
      return el;
    }
    var sp = document.createElement('span');
    sp.setAttribute('data-no-ico', '');
    sp.textContent = String(emoji || '🐳');
    return sp;
  }

  // 엘리먼트 안을 캐릭터 그림으로 채움 (글자 비교용 값은 data-avatar에 보관)
  function setAvatar(el, emoji) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    el.setAttribute('data-no-ico', '');
    el.setAttribute('data-avatar', String(emoji || ''));
    el.appendChild(avatar(emoji));
  }

  function theme(id, fallback) {
    if (THEMES.indexOf(id) !== -1) {
      var el = img('theme_' + id, 'oi-theme');
      el.setAttribute('data-no-ico', '');
      return el;
    }
    var sp = document.createElement('span');
    sp.setAttribute('data-no-ico', '');
    sp.textContent = fallback || '';
    return sp;
  }

  function skipped(node) {
    var p = node.parentNode;
    if (!p || p.nodeType !== 1) return true;
    if (SKIP_TAGS[p.nodeName]) return true;
    if (p.closest && p.closest(SKIP_SEL)) return true;
    return false;
  }

  // 버튼 · 탭 · 칩 맨 앞 장식 이모지 지우기 — 지웠으면 true
  function stripLead(node) {
    var p = node.parentNode;
    if (!p || !p.closest) return false;
    var ctl = p.closest(CTRL_SEL);
    if (!ctl || p.closest(KEEP_SEL)) return false;
    var m = RE_LEAD.exec(node.nodeValue || '');
    if (!m || stripVs(m[2]) === '✨') return false;
    // 버튼 글자 전체의 맨 앞일 때만 (문장 중간 이모지는 그대로)
    if (String(ctl.textContent || '').replace(/^\s+/, '').indexOf(m[2]) !== 0) return false;
    node.nodeValue = m[1] + node.nodeValue.slice(m[0].length);
    return true;
  }

  function convertText(node) {
    if (!node.nodeValue || skipped(node)) return;
    stripLead(node);
    var text = node.nodeValue;
    if (!text || !RE_ANY.test(text)) return;
    RE_ALL.lastIndex = 0;
    var frag = document.createDocumentFragment();
    var last = 0;
    var changed = false;
    var m;
    while ((m = RE_ALL.exec(text))) {
      var name = fileFor(m[1]);
      if (!name) continue;
      var before = text.slice(last, m.index);
      var atStart = before.replace(/\s+$/, '') === '' && last === 0;
      var after = text.slice(m.index + m[0].length);
      var atEnd = after.replace(/^\s+/, '') === '';
      if (before) frag.appendChild(document.createTextNode(atStart ? before : before.replace(/\s$/, '')));
      frag.appendChild(img(name, atStart && atEnd ? 'oi-solo' : (atStart ? 'oi-lead' : (atEnd ? 'oi-tail' : 'oi-mid'))));
      last = m.index + m[0].length;
      if (!atEnd && text.charAt(last) === ' ') last++;
      changed = true;
    }
    if (!changed) return;
    if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
    node.parentNode.replaceChild(frag, node);
  }
  function scan(root) {
    if (!root) return;
    if (root.nodeType === 3) { convertText(root); return; }
    if (root.nodeType !== 1 && root.nodeType !== 11) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null);
    var list = [];
    var n;
    while ((n = walker.nextNode())) {
      if (RE_ANY.test(n.nodeValue) || RE_LEAD.test(n.nodeValue)) list.push(n);
    }
    for (var i = 0; i < list.length; i++) convertText(list[i]);
  }

  var observer = null;
  function observe(root) {
    root = root || document.body;
    if (!root || observer || typeof MutationObserver === 'undefined') return;
    scan(root);
    observer = new MutationObserver(function (records) {
      for (var i = 0; i < records.length; i++) {
        var r = records[i];
        if (r.type === 'characterData') convertText(r.target);
        else for (var j = 0; j < r.addedNodes.length; j++) scan(r.addedNodes[j]);
      }
    });
    observer.observe(root, { childList: true, subtree: true, characterData: true });
  }

  global.OttSubIcons = {
    url: url,
    img: img,
    fileFor: fileFor,
    avatar: avatar,
    avatarUrl: avatarUrl,
    setAvatar: setAvatar,
    theme: theme,
    scan: scan,
    observe: observe
  };

  function start() {
    var off = document.documentElement && document.documentElement.getAttribute('data-icon-auto') === 'off';
    if (!off) observe(document.body);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})(typeof window !== 'undefined' ? window : this);
