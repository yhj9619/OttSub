// OttSub 화면 다국어 (공용 — Pages assets/js/i18n.js = 확장 extension/src/lib/i18n.js, 같은 파일)
//
// ■ 원칙
// - 번역 키는 '한국어 원문 그대로'다: t('마이크 권한') → 영어 표에 있으면 'Microphone access', 없으면 원문.
//   한국어 화면은 표 없이 원문을 쓰므로 지금 동작과 똑같다. 원문 문장을 고치면 번역 표의 키도 함께 고칠 것
//   (scripts/i18n-check.mjs가 빠진 · 남는 키를 알려 줌).
// - 바뀌는 값은 {이름} 자리로: t('단어 {n}개', { n: 3 }). 문장을 + 로 이어 붙이지 말 것(언어마다 어순이 다름).
//   단수 · 복수: 번역 값에 ' || '가 있으면 vars.n === 1 이면 앞, 아니면 뒤 ("{n} word || {n} words").
// - 정적 HTML은 글자만 있는 요소에 data-i18n 을 달고 applyDom(root) — 원문은 처음 한 번 data-i18n 값으로 보관.
//   속성은 data-i18n-attr="placeholder,title,aria-label" (원문은 data-i18n-src-<속성>에 보관).
//   ottsub-icons.js가 DOMContentLoaded에 이모지를 <img>로 바꾸면 '글자만' 조건이 깨지므로, 이 파일은 그보다 먼저
//   불러와 원문을 잡아 둔다(captureKeys — 불러올 때 + DOMContentLoaded 첫 순서). HTML에서 ottsub-icons.js보다 앞에 둘 것.
// - '내 언어'(appLang) 하나가 화면 언어이자 학습 방향: ko = 지금처럼 외국어 공부, 그 밖 = 한국어 공부(learnsKorean).
//
// ■ 저장
// - 확장: chrome.storage.local settings.appLang · Pages: localStorage ottsub_app_lang_v1 (이 기기).
// - 값이 없으면: 기존 사용 흔적이 없는 새 사용자만 브라우저 언어로 정함(AUTO_DETECT — 다국어 5단계에서 켬, 지원 안 하는 언어 → en),
//   기존 사용자는 한국어. 흔적: 확장은 settings에 appLang 말고 다른 값이 있음, Pages는 다른 ottsub_* · sb- 키.
//   확장 background onInstalled는 업데이트한 기존 사용자에게 'ko'를 미리 적어 둔다(rememberKoForExistingUsers).
//
// - 주소에 ?lang=en · ja · zh-Hans · zh-Hant · ko 가 있으면 그 언어로 열고 저장(공유 링크 · 스토어 안내용 — StudyWithWanzi와 같은 방식).
//
// - 빠른 시작: 마지막으로 쓴 언어 · 번역 표를 localStorage ottsub_i18n_cache_v1 에 보관해, 다음에 열 때는 스크립트를
//   불러오는 순간부터 t()가 그 언어로 동작한다(파일을 불러오자마자 만드는 문구 상수도 번역됨). init()이 저장된 언어 ·
//   새 표를 확인해 다르면 보관본을 고치고, init({ reloadOnMismatch: true })면 한 번 새로고침한다(10초 안에 다시는 안 함).
//
// ■ 번역 표
// - JSON { "한국어 원문": "번역" } — Pages assets/i18n/<lang>.json = 확장 extension/i18n/<lang>.json (같은 파일).
// - 불러오기: init({ base }) 의 base(없으면 <html data-i18n-base="…/">, 그것도 없으면 이 스크립트 옆 i18n/) + '<lang>.json'. 영상 사이트 content script는
//   확장 파일을 직접 fetch할 수 없으므로 init({ loader: function (lang) { return Promise<표> } })로 넘긴다.
// - 덧붙는 표: <html data-i18n-extra="docs"> 면 <base>docs/<lang>.json 도 받아 합침(Pages 안내 페이지 전용 — 확장 표를
//   키우지 않으려고). 보관본도 따로(ottsub_i18n_cache_v1:docs).
//
// ■ 글 속에 링크 · 굵은 글씨가 섞인 문장 (안내 페이지)
// - 요소에 data-i18n-rich 를 달면 안쪽 요소를 번호 태그로 바꾼 문장이 키가 된다:
//   <p>설정은 <a href="…">설정 페이지</a>에서 <b>저장</b>.</p> → '설정은 <0>설정 페이지</0>에서 <1>저장</1>.'
//   글자가 없는 요소(<img> · <br>)는 <n/>. 번역 값에도 같은 번호 태그를 두면 원래 요소(링크 주소 · 꾸밈)를 복제해 그 안에 번역 글을 넣는다
//   (innerHTML 안 씀). 태그 번호가 맞지 않으면 그 요소는 원문 그대로.
(function (root) {
  'use strict';
  if (root.OttSubI18n) return;

  var LANGS = ['ko', 'en', 'ja', 'zh-Hans', 'zh-Hant'];
  var NAMES = { ko: '한국어', en: 'English', ja: '日本語', 'zh-Hans': '简体中文', 'zh-Hant': '繁體中文' };
  var LOCALE = { ko: 'ko-KR', en: 'en', ja: 'ja-JP', 'zh-Hans': 'zh-CN', 'zh-Hant': 'zh-TW' };
  var AUTO_DETECT = true;
  var LS_KEY = 'ottsub_app_lang_v1';
  var EXTRA = (function () {
    try {
      var v = typeof document !== 'undefined' && document.documentElement ? document.documentElement.getAttribute('data-i18n-extra') : '';
      return v ? String(v).split(',').map(function (x) { return x.trim(); }).filter(function (x) { return /^[\w-]+$/.test(x); }) : [];
    } catch (_) { return []; }
  })();
  var CACHE_KEY = 'ottsub_i18n_cache_v1' + (EXTRA.length ? ':' + EXTRA.join(',') : '');
  var RELOAD_KEY = 'ottsub_i18n_reloaded_at';
  var hasOwn = Object.prototype.hasOwnProperty;

  var cur = 'ko';
  var table = null;
  var listeners = [];
  var readyPromise = null;
  var opts = {};

  var scriptBase = (function () {
    try {
      var s = typeof document !== 'undefined' && document.currentScript;
      if (s && s.src) return s.src.replace(/[^/]*$/, '');
    } catch (_) {}
    return '';
  })();

  // 'zh-TW' · 'zh-Hant-HK' · 'ja-JP' · 'en-US' … → 지원 언어 코드 (모르면 '')
  function normalize(code) {
    var c = String(code || '').trim().replace(/_/g, '-').toLowerCase();
    if (!c) return '';
    if (c === 'ko' || c.indexOf('ko-') === 0) return 'ko';
    if (c === 'ja' || c.indexOf('ja-') === 0) return 'ja';
    if (c === 'en' || c.indexOf('en-') === 0) return 'en';
    if (c === 'zh' || c.indexOf('zh-') === 0) {
      if (/hant|-tw|-hk|-mo/.test(c)) return 'zh-Hant';
      return 'zh-Hans';
    }
    return '';
  }

  // 브라우저 언어 목록에서 첫 번째로 지원하는 언어, 없으면 영어
  function detect(list) {
    var arr = list || (typeof navigator !== 'undefined' && (navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language])) || [];
    for (var i = 0; i < arr.length; i++) {
      var n = normalize(arr[i]);
      if (n) return n;
    }
    return 'en';
  }

  // 다른 곳(background · supabase · Gemini 호출)에서 한국어 원문 그대로 넘어온 글(주로 오류) 번역 — I18n.err(글).
  // 그쪽은 chat-core explainError가 정규식으로 가리므로 원문으로 두고, 보여 줄 때만 이걸로 바꾼다.
  // ① 표에 그대로 있으면 번역 ② 표의 '{이름}' 자리 키와 모양이 맞으면 그 키로(자리에 든 글도 다시 시도, 3단계까지)
  // ③ '문장 (세부)'는 문장만 번역 ④ 모르면 그대로. 원문 쪽은 그 문구를 N_('… {v} …')로 표에 올려 둘 것.
  var errTpl = null;
  var errTplFor = null;
  function errTemplates() {
    if (errTplFor === table && errTpl) return errTpl;
    errTpl = [];
    errTplFor = table;
    for (var k in table) {
      if (!hasOwn.call(table, k) || !table[k] || k.indexOf('{') === -1) continue;
      var lit = k.replace(/\{\w+\}/g, '');
      if (!/[\uAC00-\uD7A3]/.test(lit)) continue; // 한글 고정 글자가 없는 키('{v}' 등)는 아무 글에나 맞으므로 뺌
      var names = [];
      var src = k.replace(/\{(\w+)\}|[.*+?^$|()[\]\\{}]/g, function (m, n) {
        if (n) { names.push(n); return '([\\s\\S]+?)'; }
        return '\\' + m;
      });
      try { errTpl.push({ key: k, re: new RegExp('^' + src + '$'), names: names, len: lit.length }); } catch (_) {}
    }
    errTpl.sort(function (x, y) { return y.len - x.len; });
    return errTpl;
  }
  function errText(msg, depth) {
    var s = String(msg == null ? '' : msg);
    depth = depth || 0;
    if (cur === 'ko' || !table || !s || depth > 3) return s;
    if (hasOwn.call(table, s) && table[s]) return t(s);
    var list = errTemplates();
    for (var i = 0; i < list.length; i++) {
      var m = list[i].re.exec(s);
      if (!m) continue;
      var vars = {};
      for (var j = 0; j < list[i].names.length; j++) vars[list[i].names[j]] = errText(m[j + 1], depth + 1);
      return t(list[i].key, vars);
    }
    var p = /^([\s\S]+?) \(([^()]*)\)$/.exec(s);
    if (p && hasOwn.call(table, p[1]) && table[p[1]]) return t(p[1]) + ' (' + p[2] + ')';
    return s;
  }

  function fill(s, vars) {
    if (!vars) return s;
    return String(s).replace(/\{(\w+)\}/g, function (m, k) {
      return hasOwn.call(vars, k) && vars[k] != null ? String(vars[k]) : m;
    });
  }

  function t(text, vars) {
    var src = String(text == null ? '' : text);
    var out = src;
    if (cur !== 'ko' && table && hasOwn.call(table, src) && table[src]) {
      out = String(table[src]);
      if (out.indexOf(' || ') !== -1) {
        var forms = out.split(' || ');
        out = vars && Number(vars.n) === 1 ? forms[0] : forms[forms.length - 1];
      }
    }
    return fill(out, vars);
  }

  // ── 저장소 ──
  function hasChromeStorage() {
    return typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local && typeof chrome.storage.local.get === 'function';
  }
  // 영상 사이트 안(content script — chrome.storage가 있고 주소가 http(s))이면 그 사이트의 localStorage · 주소(?lang=)는 쓰지 않음.
  // 언어는 chrome.storage settings.appLang, 표는 init({ loader })로 background에서 받음.
  function onSitePage() {
    try { return hasChromeStorage() && typeof location !== 'undefined' && /^https?:$/.test(location.protocol); } catch (_) { return false; }
  }
  function lsGet(k) { if (onSitePage()) return null; try { return root.localStorage ? root.localStorage.getItem(k) : null; } catch (_) { return null; } }
  function lsSet(k, v) { if (onSitePage()) return; try { if (root.localStorage) root.localStorage.setItem(k, v); } catch (_) {} }

  // Pages: 이 기기에 OttSub를 써 온 흔적(다른 ottsub_* 키 · Supabase 세션)이 있으면 기존 사용자
  function pagesHasHistory() {
    try {
      var ls = root.localStorage;
      if (!ls) return false;
      for (var i = 0; i < ls.length; i++) {
        var k = ls.key(i) || '';
        if (k === LS_KEY) continue;
        if (k.indexOf('ottsub_') === 0 || k.indexOf('sb-') === 0) return true;
      }
    } catch (_) {}
    return false;
  }

  function readStored() {
    if (hasChromeStorage()) {
      return new Promise(function (resolve) {
        try {
          chrome.storage.local.get('settings', function (r) {
            var s = r && r.settings;
            // 새로 설치하면 settings가 비어 있음 — appLang 말고 다른 설정이 있으면 기존 사용자
            var existing = Boolean(s && typeof s === 'object' && Object.keys(s).some(function (k) { return k !== 'appLang'; }));
            resolve({ lang: normalize(s && s.appLang), existing: existing });
          });
        } catch (_) { resolve({ lang: '', existing: true }); }
      });
    }
    return Promise.resolve({ lang: normalize(lsGet(LS_KEY)), existing: pagesHasHistory() });
  }

  function writeStored(lang) {
    if (hasChromeStorage()) {
      return new Promise(function (resolve) {
        try {
          chrome.storage.local.get('settings', function (r) {
            var s = (r && r.settings && typeof r.settings === 'object') ? r.settings : {};
            var next = {};
            for (var k in s) if (hasOwn.call(s, k)) next[k] = s[k];
            next.appLang = lang;
            chrome.storage.local.set({ settings: next }, function () { resolve(); });
          });
        } catch (_) { resolve(); }
      });
    }
    lsSet(LS_KEY, lang);
    return Promise.resolve();
  }

  // ── 번역 표 ──
  var tableCache = {};

  // 보관본으로 바로 시작
  var startLang = 'ko';
  var startTableJson = '';
  (function boot() {
    try {
      var raw = lsGet(CACHE_KEY);
      if (!raw) return;
      var c = JSON.parse(raw);
      var n = normalize(c && c.lang);
      if (n && n !== 'ko' && c.table && typeof c.table === 'object') {
        cur = n;
        table = c.table;
        tableCache[n] = c.table;
        startTableJson = JSON.stringify(c.table);
      }
    } catch (_) {}
    startLang = cur;
  })();
  function writeCache(lang, tb) {
    try { lsSet(CACHE_KEY, JSON.stringify({ lang: lang, table: lang === 'ko' ? null : (tb || null) })); } catch (_) {}
  }
  function maybeReload(lang, tb) {
    if (!opts.reloadOnMismatch || typeof location === 'undefined' || onSitePage()) return false; // 영상 사이트는 절대 새로고침 안 함
    var same = lang === startLang && (lang === 'ko' || JSON.stringify(tb || null) === (startTableJson || 'null'));
    if (same) return false;
    try {
      var ss = root.sessionStorage;
      var last = ss ? Number(ss.getItem(RELOAD_KEY) || 0) : 0;
      if (Date.now() - last < 10000) return false;
      if (ss) ss.setItem(RELOAD_KEY, String(Date.now()));
    } catch (_) {}
    location.reload();
    return true;
  }
  function loadTable(lang) {
    if (lang === 'ko') return Promise.resolve(null);
    if (tableCache[lang]) return Promise.resolve(tableCache[lang]);
    var p;
    if (typeof opts.loader === 'function') {
      p = Promise.resolve().then(function () { return opts.loader(lang); });
    } else {
      var htmlBase = typeof document !== 'undefined' && document.documentElement ? document.documentElement.getAttribute('data-i18n-base') : '';
      var base = opts.base || htmlBase || scriptBase + 'i18n/';
      var get = function (u) { return fetch(u, { cache: 'no-cache' }).then(function (r) { return r.ok ? r.json() : null; }); };
      p = get(base + lang + '.json');
      if (EXTRA.length) {
        p = Promise.all([p].concat(EXTRA.map(function (x) { return get(base + x + '/' + lang + '.json').catch(function () { return null; }); }))).then(function (list) {
          if (!list[0]) return null;
          var all = {};
          list.forEach(function (tb) { if (tb && typeof tb === 'object') for (var k in tb) if (hasOwn.call(tb, k)) all[k] = tb[k]; });
          return all;
        });
      }
    }
    return p.then(function (tb) {
      var ok = tb && typeof tb === 'object' ? tb : null;
      if (ok) tableCache[lang] = ok;
      return ok;
    }).catch(function () { return null; });
  }

  function applyLang(lang, tb) {
    cur = lang;
    table = tb;
    try {
      if (typeof document !== 'undefined' && document.documentElement && opts.setHtmlLang !== false && lang !== 'ko' && !onSitePage()) {
        document.documentElement.setAttribute('lang', LOCALE[lang] || lang);
      }
    } catch (_) {}
    listeners.slice().forEach(function (fn) { try { fn(cur); } catch (_) {} });
  }

  // 주소의 ?lang= (지원하는 값만)
  function urlLang() {
    try {
      if (onSitePage()) return '';
      var m = root.location && /[?&]lang=([^&#]+)/.exec(root.location.search || '');
      return m ? normalize(decodeURIComponent(m[1])) : '';
    } catch (_) { return ''; }
  }

  // init(o): o.base(번역 표 폴더) · o.loader(lang → Promise<표>) · o.lang(강제) · o.setHtmlLang(false면 <html lang> 안 건드림)
  // 여러 번 불러도 한 번만 실행. 끝나기 전 t()는 한국어 원문을 돌려줌.
  function init(o) {
    if (readyPromise) return readyPromise;
    opts = o || {};
    readyPromise = readStored().then(function (st) {
      var fromUrl = urlLang();
      if (fromUrl && fromUrl !== st.lang) writeStored(fromUrl);
      var lang = normalize(opts.lang) || fromUrl || st.lang;
      if (!lang) {
        if (AUTO_DETECT && !st.existing) {
          lang = detect();
          writeStored(lang);
        } else {
          lang = 'ko';
        }
      }
      if (lang === 'ko') { writeCache('ko', null); maybeReload('ko', null); applyLang('ko', null); return cur; }
      // 보관본이 있으면 그것으로 이미 시작했으니, 새 표는 받아서 비교만
      tableCache[lang] = null;
      return loadTable(lang).then(function (tb) {
        if (!tb && lang === startLang && table) tb = table; // 받기 실패 → 보관본 유지
        writeCache(lang, tb);
        maybeReload(lang, tb);
        applyLang(lang, tb);
        return cur;
      });
    });
    return readyPromise;
  }

  // 언어 바꾸기 (저장 + 표 불러오기 + 알림). 화면을 다시 그리는 건 onChange 받는 쪽(또는 새로고침).
  function setLang(lang) {
    var n = normalize(lang) || 'ko';
    return writeStored(n).then(function () { return loadTable(n); }).then(function (tb) {
      writeCache(n, tb);
      applyLang(n, tb);
      return cur;
    });
  }

  function onChange(fn) {
    if (typeof fn === 'function') listeners.push(fn);
    return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
  }

  // 원문 잡아 두기: 아직 키가 없고 글자만 있는 [data-i18n] 요소의 글자를 data-i18n 값으로
  function captureKeys(rootEl) {
    var r = rootEl || (typeof document !== 'undefined' ? document : null);
    if (!r || !r.querySelectorAll) return;
    var els = r.querySelectorAll('[data-i18n=""]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.children && el.children.length) continue; // 안에 요소가 있으면 건드리지 않음 (글자만 감쌀 것)
      el.setAttribute('data-i18n', (el.textContent || '').replace(/\s+/g, ' ').trim());
    }
    captureRich(r);
  }

  // ── 글 속 요소가 섞인 문장: data-i18n-rich ──
  // 키 = 안쪽 요소를 차례대로 <0>…</0> · <1/> 로 바꾼 글(공백은 하나로). 원래 요소는 처음 잡을 때 통째로 복제해 둠.
  function richSer(node, st) {
    var s = '';
    for (var c = node.firstChild; c; c = c.nextSibling) {
      if (c.nodeType === 3) s += c.data;
      else if (c.nodeType === 1) {
        var k = st.i++;
        s += c.firstChild ? '<' + k + '>' + richSer(c, st) + '</' + k + '>' : '<' + k + '/>';
      }
    }
    return s;
  }
  function richKey(el) { return richSer(el, { i: 0 }).replace(/\s+/g, ' ').trim(); }
  function richList(node, out) {
    for (var c = node.firstChild; c; c = c.nextSibling) if (c.nodeType === 1) { out.push(c); richList(c, out); }
    return out;
  }
  // 번역 글 → 조각(DocumentFragment). 태그가 맞지 않으면 null
  function richBuild(text, src) {
    var list = richList(src, []);
    var doc = src.ownerDocument || document;
    var frag = doc.createDocumentFragment();
    var stack = [{ node: frag, k: -1 }];
    var re = /<(\/?)(\d+)(\/?)>/g;
    var last = 0, m;
    var push = function (s) { if (s) stack[stack.length - 1].node.appendChild(doc.createTextNode(s)); };
    while ((m = re.exec(text))) {
      push(text.slice(last, m.index));
      last = re.lastIndex;
      var k = Number(m[2]);
      var orig = list[k];
      if (!orig) return null;
      if (m[3]) { stack[stack.length - 1].node.appendChild(orig.cloneNode(true)); }
      else if (!m[1]) { var n = orig.cloneNode(false); stack[stack.length - 1].node.appendChild(n); stack.push({ node: n, k: k }); }
      else { if (stack.length < 2 || stack[stack.length - 1].k !== k) return null; stack.pop(); }
    }
    push(text.slice(last));
    if (stack.length !== 1) return null;
    return frag;
  }
  function captureRich(r) {
    var els = r.querySelectorAll('[data-i18n-rich]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (el.__ottsubRichSrc) continue;
      el.__ottsubRichSrc = el.cloneNode(true);
      if (!el.getAttribute('data-i18n-rich')) el.setAttribute('data-i18n-rich', richKey(el));
    }
  }
  function applyRich(r) {
    var els = r.querySelectorAll('[data-i18n-rich]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var key = el.getAttribute('data-i18n-rich');
      if (!key || !el.__ottsubRichSrc) continue;
      var done = el.hasAttribute('data-i18n-done');
      if (cur === 'ko' && !done) continue;
      var out = t(key);
      if (out === key && !done) continue;
      var frag = richBuild(out, el.__ottsubRichSrc) || richBuild(key, el.__ottsubRichSrc);
      if (!frag) continue;
      while (el.firstChild) el.removeChild(el.firstChild);
      el.appendChild(frag);
      el.setAttribute('data-i18n-done', '');
    }
  }

  // 정적 HTML 번역: [data-i18n](글자만 있는 요소) · [data-i18n-attr]
  // 한국어이고 한 번도 바꾼 적 없는 요소는 건드리지 않음(아이콘 그림 유지).
  // 비교용: 공백 · 이모지 빼고 (ottsub-icons가 이모지를 <img>로 바꿔도 같은 글자로 봄)
  var PICTO = /[\s\uFE0F\u200D\u20E3]/g;
  var PICTO2;
  try { PICTO2 = new RegExp('\\p{Extended_Pictographic}', 'gu'); } catch (_) { PICTO2 = null; }
  function bare(s) {
    if (s == null) return null;
    s = String(s).replace(PICTO, '');
    return PICTO2 ? s.replace(PICTO2, '') : s;
  }
  function applyDom(rootEl) {
    var r = rootEl || (typeof document !== 'undefined' ? document : null);
    if (!r || !r.querySelectorAll) return;
    captureKeys(r);
    var els = r.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var key = el.getAttribute('data-i18n');
      if (!key) continue;
      if (cur === 'ko' && !el.hasAttribute('data-i18n-done')) continue;
      // JS가 이미 다른 글자(상태 · 개수)로 바꾼 요소는 건드리지 않음 — 원문이나 지난번에 넣은 번역 그대로일 때만
      var now = bare(el.textContent);
      if (now !== bare(key) && now !== bare(el.__ottsubI18nOut)) continue;
      var out = t(key);
      el.textContent = out;
      el.__ottsubI18nOut = out;
      el.setAttribute('data-i18n-done', '');
    }
    var aels = r.querySelectorAll('[data-i18n-attr]');
    for (var j = 0; j < aels.length; j++) {
      var a = aels[j];
      String(a.getAttribute('data-i18n-attr') || '').split(',').forEach(function (name) {
        name = name.trim();
        if (!name) return;
        var srcAttr = 'data-i18n-src-' + name;
        var src = a.getAttribute(srcAttr);
        if (src == null) {
          src = a.getAttribute(name);
          if (src == null) return;
          a.setAttribute(srcAttr, src);
        }
        a.setAttribute(name, t(src));
      });
    }
    applyRich(r);
  }

  function locale() { return LOCALE[cur] || 'ko-KR'; }
  function fmtNumber(n, o) {
    try { return new Intl.NumberFormat(locale(), o).format(n); } catch (_) { return String(n); }
  }
  function fmtDate(d, o) {
    try { return new Intl.DateTimeFormat(locale(), o).format(d instanceof Date ? d : new Date(d)); } catch (_) { return String(d); }
  }

  if (typeof document !== 'undefined' && document.querySelectorAll && !onSitePage()) {
    captureKeys(document);
    // 보관본 언어가 한국어가 아니면 정적 글자를 바로 바꿈 (아이콘 모듈보다 먼저)
    var early = function () {
      captureKeys(document);
      if (cur !== 'ko') {
        applyDom(document);
        try { if (opts.setHtmlLang !== false) document.documentElement.setAttribute('lang', LOCALE[cur] || cur); } catch (_) {}
      }
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', early);
    else early();
  }

  root.OttSubI18n = {
    LANGS: LANGS.slice(),
    NAMES: NAMES,
    AUTO_DETECT: AUTO_DETECT,
    STORAGE_KEY: LS_KEY,
    normalize: normalize,
    detect: detect,
    t: t,
    err: errText,
    init: init,
    ready: function () { return readyPromise || init(); },
    setLang: setLang,
    lang: function () { return cur; },
    startLang: function () { return startLang; },
    learnsKorean: function () { return cur !== 'ko'; },
    N_: function (s) { return s; },
    onChange: onChange,
    applyDom: applyDom,
    captureKeys: captureKeys,
    richKey: richKey,
    locale: locale,
    fmtNumber: fmtNumber,
    fmtDate: fmtDate,
    // '내 언어' 선택 칸을 보일지 — 다국어 5단계(공개)부터 늘 보임. 이름은 예전 호출(개발 중 ?i18n=1)과 맞춰 둠.
    devEnabled: function () { return true; }
  };
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : window));
