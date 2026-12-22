// OttSub Pages — 내장 사전 (확장 extension/data/*ko.json을 assets/dict/에 같은 파일로 복사해 씀)
// - 찾는 규칙은 확장 background.js의 lookupZhkoEntry · lookupJakoEntry · lookupLangDictEntry와 같게 유지
//   (normalizeLangDictKey · langDictFallbacks · viToneCanon · parseLangDictRaw — 확장 쪽을 고치면 여기도)
// - 사전 파일은 그 언어를 처음 찾을 때만 받음(1MB 안팎). sw.js가 따로 캐시(DICT_CACHE)에 두어 Pages를 고쳐도 다시 받지 않음
// - 일본어 활용형은 ja-deinflect.js, 스페인어는 es-deinflect.js, 중국어 · 일본어 기능어(了 · 的 · 看 · は …)는
//   zh-function-words.js · ja-function-words.js (모두 확장 lib/와 같은 파일 — 확장처럼 기능어를 사전보다 먼저 봄)
// window.OttSubDict.lookup(word, lang) → Promise<{ lang, meanings[], reading, note, guessed } | null>
// 한국어 학습자('내 언어'가 한국어가 아님)가 한국어 단어를 찾으면 ko{en,ja,zh}.json + ko-deinflect.js (lang 'ko', note에 기본형 · 품사 · 꼬리표)
(function () {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };
  if (window.OttSubDict) return;

  var DICT_VER = '3'; // 사전 파일을 바꾸면 올림 (sw.js DICT_CACHE에 남은 예전 파일 대신 새로 받게)
  var FILES = { zh: 'zhko', ja: 'jako', en: 'enko', es: 'esko', fr: 'frko', de: 'deko', pt: 'ptko', ar: 'arko', ms: 'msko', vi: 'viko', ru: 'ruko' };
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
    if (/[가-힣]/.test(word) && koTarget()) return 'ko'; // 한국어 학습자: 한국어 단어 → 내 언어 사전
    if (/[぀-ヿ]/.test(word)) return 'ja';
    if (/^[㐀-鿿豈-﫿]+$/.test(word)) return l === 'ja' ? 'ja' : 'zh';
    return FILES[l] && l !== 'zh' && l !== 'ja' ? l : '';
  }

  // ── 한국어 → 내 언어 (한국어 학습자 — '내 언어'가 en · ja · zh-*) ──
  // 확장 background.js lookupKoDictEntry와 같은 규칙: 사전 f(규칙으로 못 푸는 활용형) → ko-deinflect.js로 원형 · 꼬리표
  // 파일: koen · koja · kozh · kozh-hant.json (scripts/build-ko-dict.mjs · build-kozh-hant.mjs — 국립국어원 한국어기초사전, CC BY-SA 2.0 KR)
  var KO_POS = { n: N_('명사'), bn: N_('의존 명사'), pron: N_('대명사'), num: N_('수사'), v: N_('동사'), a: N_('형용사'), adv: N_('부사'), det: N_('관형사'), int: N_('감탄사') };
  var koLoading = {};
  function koTarget() {
    var I = globalThis.OttSubI18n;
    if (!I || !I.learnsKorean || !I.learnsKorean()) return '';
    var full = String(I.lang() || '');
    if (/^zh-(Hant|TW|HK|MO)\b/i.test(full)) return 'zh-hant'; // kozh-hant.json (scripts/build-kozh-hant.mjs — OpenCC 번체)
    var l = full.split('-')[0];
    return l === 'en' || l === 'ja' || l === 'zh' ? l : '';
  }
  function loadKo(to) {
    if (!koLoading[to]) {
      koLoading[to] = fetch(BASE + 'ko' + to + '.json?v=' + DICT_VER)
        .then(function (r) { return r.ok ? r.json() : null; })
        .then(function (data) { return data && data.d && typeof data.d === 'object' ? data : null; })
        .catch(function () { delete koLoading[to]; return null; });
    }
    return koLoading[to];
  }
  function parseKoRaw(raw) {
    if (!raw || typeof raw !== 'string') return [];
    return raw.split('\n').map(function (line) {
      var p = line.split('\t');
      return { pos: p[0] || '', level: Number(p[1]) || 0, hanja: p[2] || '', meanings: String(p[3] || '').split('|').filter(Boolean) };
    }).filter(function (h) { return h.meanings.length > 0; });
  }
  function lookupKo(w) {
    var to = koTarget();
    var K = window.StudySub && window.StudySub.KoDeinflect;
    if (!to || /\s/.test(w) || w.length > 20) return Promise.resolve(null);
    return loadKo(to).then(function (data) {
      if (!data) return null;
      var d = data.d;
      var f = data.f || {};
      var bare = w.replace(/^[^가-힣]+|[^가-힣]+$/g, '');
      var has = function (base, pos) {
        var hs = parseKoRaw(d[base]);
        if (!hs.length) return false;
        if (pos === 'verb') return /다$/.test(base) && hs.some(function (h) { return h.pos === 'v' || h.pos === 'a'; });
        if (pos === 'noun') return hs.some(function (h) { return h.pos !== 'v' && h.pos !== 'a'; });
        return true;
      };
      var final = /[.!?…~]$/.test(w);
      var lemma = '';
      var tags = [];
      if (K && K.resolve) {
        // 활용형 표(f)와 원형 찾기를 함께(f가 틀리는 흔한 말은 KoDeinflect FORMS_FIX — 확장 background와 같게)
        var hit = K.resolve(w, has, { final: final, forms: f });
        if (!hit) return null;
        lemma = hit.base;
        tags = hit.tags || [];
      } else if (bare && f[bare] && d[f[bare]]) {
        lemma = f[bare];
      } else if (d[bare]) {
        lemma = bare;
      } else {
        return null;
      }
      var homs = parseKoRaw(d[lemma]);
      if (!homs.length) return null;
      var meanings = [];
      // 첫 동형어 뜻 + 다른 동형어는 초급 · 중급만(너 '네(4)' 같은 드문 뜻은 뺌)
      homs.slice(0, 3).forEach(function (h, i) {
        if (i > 0 && !(h.level === 1 || h.level === 2)) return;
        h.meanings.forEach(function (m) { if (meanings.indexOf(m) < 0 && meanings.length < 6) meanings.push(m); });
      });
      var pos = KO_POS[homs[0].pos] ? T(KO_POS[homs[0].pos]) : '';
      // 말투(합니다체 · 해요체 · 반말 · 해라체 — 문장부호로 끝난 어절이면 이음 어미도 판정)
      var verb = homs.some(function (h) { return h.pos === 'v' || h.pos === 'a'; });
      var speech = K && K.speechLevel ? K.speechLevel(w, { base: lemma, tags: tags, verb: verb }, { final: final }) : '';
      var note = [speech ? T(speech) : '', lemma !== bare ? T('기본형') + ' ' + lemma : '', pos].concat(tags.map(function (t) { return T(t); })).filter(Boolean).join(' · ');
      var reading = K && K.romanize ? K.romanize(bare) : ''; // 개정 로마자(보인 꼴 그대로)
      var pron = K && K.pronounce ? K.pronounce(bare, { tags: tags }) : ''; // 소리 나는 대로(글자와 다를 때만 붙임)
      if (pron && pron !== bare) reading = (reading ? reading + ' ' : '') + '[' + pron + ']';
      return { lang: 'ko', meanings: meanings, reading: reading, note: note, guessed: false, lemma: lemma, tags: tags };
    });
  }

  function lookup(word, lang) {
    var w = String(word || '').trim();
    var L = pickLang(w, lang);
    if (!w || !L || w.length > 40) return Promise.resolve(null);
    if (L === 'ko') return lookupKo(w);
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
