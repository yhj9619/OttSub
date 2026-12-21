// OttSub Pages — 내장 사전 (확장 extension/data/*ko.json을 assets/dict/에 같은 파일로 복사해 씀)
// - 찾는 규칙은 확장 background.js의 lookupZhkoEntry · lookupJakoEntry · lookupLangDictEntry와 같게 유지
//   (normalizeLangDictKey · langDictFallbacks · viToneCanon · parseLangDictRaw — 확장 쪽을 고치면 여기도)
// - 사전 파일은 그 언어를 처음 찾을 때만 받음(1MB 안팎). sw.js가 따로 캐시(DICT_CACHE)에 두어 Pages를 고쳐도 다시 받지 않음
// - 일본어 활용형은 ja-deinflect.js, 스페인어는 es-deinflect.js, 중국어 · 일본어 기능어(了 · 的 · 看 · は …)는
//   zh-function-words.js · ja-function-words.js (모두 확장 lib/와 같은 파일 — 확장처럼 기능어를 사전보다 먼저 봄)
// window.OttSubDict.lookup(word, lang) → Promise<{ lang, meanings[], reading, note, guessed } | null>
(function () {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };
  if (window.OttSubDict) return;

  var DICT_VER = '1'; // 사전 파일을 바꾸면 올림 (sw.js DICT_CACHE에 남은 예전 파일 대신 새로 받게)
  var FILES = { zh: 'zhko', ja: 'jako', en: 'enko', es: 'esko', fr: 'frko', de: 'deko', pt: 'ptko', ar: 'arko', ms: 'msko', vi: 'viko' };
  var LANG_DICT_ALIAS = { id: 'ms', in: 'ms', zsm: 'ms', ind: 'ms', msa: 'ms', may: 'ms' };
  var PHRASE_LANGS = { vi: true };
  var loading = {};

  function base() {
    var s = document.currentScript && document.currentScript.src;
    // 이 파일은 assets/js/, 사전은 assets/dict/ — 스크립트 폴더의 한 단계 위
    return s ? s.replace(/[^/]*$/, '') + '../dict/' : './assets/dict/';
  }
  var BASE = base();

  function load(lang) {
    if (!loading[lang]) {
      loading[lang] = fetch(BASE + FILES[lang] + '.json?v=' + DICT_VER)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) { return data && data.d && typeof data.d === 'object' ? data.d : null; })
        .catch(function () { delete loading[lang]; return null; });
    }
    return loading[lang];
  }

  // ── 확장 background.js와 같은 규칙 ──
  var VI_TONED = { o: 'òóỏõọ', u: 'ùúủũụ', a: 'àáảãạ', e: 'èéẻẽẹ', y: 'ỳýỷỹỵ' };
  function viToneCanon(s) {
    return s.replace(/([òóỏõọ])([ae])(?![a-zà-ỹđ])|([ùúủũụ])(y)(?![a-zà-ỹđ])/g, function (m, o, ae, u, y) {
      var b = o ? 'o' : 'u';
      var tone = VI_TONED[b].indexOf(o || u);
      return b + VI_TONED[ae || y][tone];
    });
  }
  function normalizeLangDictKey(lang, word) {
    var s = String(word || '')
      .trim()
      .normalize('NFC')
      .toLowerCase()
      .replace(/[’‘]/g, "'")
      .replace(/^[¿¡"'«“„(\[]+/, '')
      .replace(/[?!.,;:"»”)\]…؟،]+$/, '');
    if (lang === 'ru') s = s.replace(/́/g, '').replace(/ё/g, 'е');
    if (lang === 'ar') s = s.replace(/[ً-ٰٟـ]/g, '');
    s = s.replace(/\s+/g, ' ');
    if (lang === 'vi') s = viToneCanon(s);
    return s;
  }
  var FR_ELISION_RE = /^(l|d|j|qu|n|s|c|m|t|jusqu|lorsqu|puisqu|quoiqu)'(.{2,})$/;
  var IT_ELISION_RE = /^(l|un|d|dell|all|dall|nell|sull|coll|c|quest|quell|com|dov|cos|tutt|anch|nessun|bell|sant)'(.{2,})$/;
  var EN_NT_BASE = { ca: 'can', wo: 'will', sha: 'shall' };
  var AR_PREFIXES = ['وال', 'فال', 'بال', 'كال', 'لل', 'ال', 'و', 'ف', 'ب', 'ل'];
  function langDictFallbacks(lang, key) {
    var out = [];
    var m;
    if (lang === 'fr' && (m = FR_ELISION_RE.exec(key))) out.push({ base: m[2], note: m[1] + "' + " + m[2], guessed: false });
    if (lang === 'it' && (m = IT_ELISION_RE.exec(key))) out.push({ base: m[2], note: m[1] + "' + " + m[2], guessed: false });
    if (lang === 'en') {
      if ((m = /^(.+)n't$/.exec(key))) out.push({ base: EN_NT_BASE[m[1]] || m[1], note: (EN_NT_BASE[m[1]] || m[1]) + ' + not', guessed: true });
      else if ((m = /^(.+)'(s|ll|re|ve|d|m)$/.exec(key))) out.push({ base: m[1], note: m[1] + " + '" + m[2], guessed: true });
    }
    if (lang === 'es') {
      var lib = window.StudySub && window.StudySub.EsDeinflect;
      if (lib && typeof lib.deinflect === 'function') {
        lib.deinflect(key).forEach(function (c) { out.push({ base: c.base, note: c.reason ? T('{v} 추정', { v: c.reason }) : T('추정'), guessed: true }); });
      }
    }
    if (lang === 'ar') {
      if (/^[اأإآ]/.test(key)) {
        ['ا', 'أ', 'إ', 'آ'].forEach(function (a) { if (a !== key[0]) out.push({ base: a + key.slice(1), note: T('철자 변형'), guessed: true }); });
      }
      AR_PREFIXES.forEach(function (p) {
        if (key.indexOf(p) === 0 && key.length - p.length >= 2) out.push({ base: key.slice(p.length), note: T('{v}+ 추정', { v: p }), guessed: true });
      });
    }
    if (lang === 'ms') {
      if ((m = /^([a-z]{2,})-\1$/.exec(key))) out.push({ base: m[1], note: T('중복형(복수·반복)'), guessed: true });
      [['nya', T('+nya 그의·그것')], ['lah', T('+lah 강조')], ['kah', T('+kah 의문')], ['pun', T('+pun ~도')], ['ku', T('+ku 나의')], ['mu', T('+mu 너의')]].forEach(function (x) {
        if (key.slice(-x[0].length) === x[0] && key.length - x[0].length >= 3) out.push({ base: key.slice(0, -x[0].length), note: T('{v} 추정', { v: x[1] }), guessed: true });
      });
    }
    return out;
  }
  function parseLangDictRaw(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var parts = raw.split('\t');
    var lemma = parts.length >= 3 ? parts[0].trim() : '';
    var form = parts.length >= 3 ? parts[1].trim() : '';
    var meanings = parts[parts.length - 1].split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    return meanings.length ? { lemma: lemma, form: form, meanings: meanings } : null;
  }
  function parseJakoRaw(raw) {
    if (!raw || typeof raw !== 'string') return null;
    var tab = raw.indexOf('\t');
    var meanings = (tab >= 0 ? raw.slice(tab + 1) : raw).split('|').map(function (s) { return s.trim(); }).filter(Boolean);
    return meanings.length ? { reading: tab >= 0 ? raw.slice(0, tab).trim() : '', meanings: meanings } : null;
  }

  // 어느 사전을 볼지: 가나가 있으면 일본어, 한자만이면 채팅 언어가 일본어일 때 일본어 · 아니면 중국어, 그 밖은 채팅 언어
  function pickLang(word, lang) {
    var l = String(lang || '').toLowerCase().split(/[-_]/)[0];
    l = LANG_DICT_ALIAS[l] || l;
    if (/[぀-ヿ]/.test(word)) return 'ja';
    if (/^[㐀-鿿豈-﫿]+$/.test(word)) return l === 'ja' ? 'ja' : 'zh';
    return FILES[l] && l !== 'zh' && l !== 'ja' ? l : '';
  }

  function lookup(word, lang) {
    var w = String(word || '').trim();
    var L = pickLang(w, lang);
    if (!w || !L || w.length > 40) return Promise.resolve(null);
    var FW = window.StudySub && window.StudySub[L === 'zh' ? 'ZhFunctionWords' : L === 'ja' ? 'JaFunctionWords' : ''];
    var fw = FW && typeof FW.lookup === 'function' ? FW.lookup(w) : null;
    if (fw) {
      var ws = [];
      (fw.terms || []).forEach(function (t) { (t.words || []).forEach(function (x) { if (ws.indexOf(x) < 0) ws.push(x); }); });
      if (!ws.length && fw.translation) ws.push(fw.translation);
      if (ws.length) return Promise.resolve({ lang: L, meanings: ws, reading: fw.romanization || '', note: '', guessed: false });
    }
    return load(L).then(function (d) {
      if (!d) return null;
      var p;
      if (L === 'zh') {
        p = parseLangDictRaw(d[w]);
        return p ? { lang: L, meanings: p.meanings, reading: '', note: '', guessed: false } : null;
      }
      if (L === 'ja') {
        p = parseJakoRaw(d[w]);
        if (p) return { lang: L, meanings: p.meanings, reading: p.reading, note: '', guessed: false };
        var JD = window.StudySub && window.StudySub.JaDeinflect;
        var cands = JD && typeof JD.deinflect === 'function' ? JD.deinflect(w) : [];
        for (var i = 0; i < cands.length; i++) {
          p = parseJakoRaw(d[cands[i].base]);
          if (p) return { lang: L, meanings: p.meanings, reading: p.reading, note: T('원형 {v}', { v: cands[i].base + (cands[i].reason ? ' (' + cands[i].reason + ')' : '') }), guessed: false };
        }
        return null;
      }
      var key = normalizeLangDictKey(L, w);
      if (!key || (/\s/.test(key) && !PHRASE_LANGS[L])) return null;
      p = parseLangDictRaw(d[key]);
      if (p) {
        var meanings = p.meanings.slice();
        if (p.lemma) {
          var b = parseLangDictRaw(d[p.lemma]);
          if (b && !b.lemma) b.meanings.forEach(function (x) { if (meanings.indexOf(x) < 0) meanings.push(x); });
        }
        return { lang: L, meanings: meanings, reading: '', note: p.lemma ? T('원형 {v}', { v: p.lemma + (p.form ? ' (' + p.form + ')' : '') }) : '', guessed: false };
      }
      var fb = langDictFallbacks(L, key);
      for (var j = 0; j < fb.length; j++) {
        p = parseLangDictRaw(d[fb[j].base]);
        if (!p) continue;
        return { lang: L, meanings: p.meanings, reading: '', note: T('원형 {v}', { v: (p.lemma || fb[j].base) + ' (' + fb[j].note + ')' }), guessed: fb[j].guessed };
      }
      return null;
    });
  }

  window.OttSubDict = { lookup: lookup, pickLang: pickLang };
})();
