/*
 * OttSub Pages 카드 복습 모듈 (window.OttSubCards)
 * - study.html의 🗂️ 카드 탭(#cards) 전용. 예전 카드 복습 페이지의 21종 테마 · SM-2 간격 반복 엔진을 옮김
 * - 로그인·세션·REST는 assets/js/auth-core.js(window.OttSubAuth), 단어·표현 데이터는 study.js가 setData()로 전달
 * - 카드 설정(webCardsPrefs) · SRS(webCardsSrs) · 일일 학습량(webCardsDaily)은 user_settings와 병합 동기화
 * - innerHTML 미사용 (순수 DOM API)
 */
(function () {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };
  // 한국어 학습자('내 언어'가 한국어가 아님): 한국어 사용자용으로 쓴 해설 · 점검 · 퀴즈 지시 앞에 붙여 설명 언어를 바꿈
  function learnerAiNote() {
    var I = globalThis.OttSubI18n;
    if (!I || !I.learnsKorean || !I.learnsKorean()) return '';
    var L = ({ en: 'English', ja: 'Japanese', 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese' })[I.lang()] || 'English';
    return 'LEARNER NOTE (overrides any language choice below): the learner\'s own language is ' + L + ' and they are learning KOREAN, so the words and sentences to explain are Korean. ' +
      'Write every explanation, meaning, hint and translation in ' + L + ' (not Korean), keep Korean examples in Korean, and treat any instruction to answer in Korean as ' + L + '.\n\n';
  }


  var LS_SRS = 'ottsub_cards_srs';
  var LS_LEGACY_SRS = 'ottsub_web_srs';
  var LS_PREFS = 'ottsub_cards_prefs';
  var LS_DAILY = 'ottsub_cards_daily';
  var LS_UID = 'ottsub_cards_uid';

  // study.js가 mount()로 넘겨주는 연결부
  var host = {
    speakText: function () {},
    showToast: function () {},
    saveCache: function () {},
    isActive: function () { return false; }
  };

  function showToast(msg) { host.showToast(msg); }
  function ensureSession() { return window.OttSubAuth.ensureSession(); }
  function restFetch(path, opts) { return window.OttSubAuth.restFetch(path, opts); }

  function clearChildren(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function createSpeakerSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '14');
    svg.setAttribute('height', '14');
    svg.setAttribute('aria-hidden', 'true');
    var path = document.createElementNS(ns, 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', 'M3 9v6h4l5 5V4L7 9H3zm13.5 3c0-1.77-1.02-3.29-2.5-4.03v8.05c1.48-.73 2.5-2.25 2.5-4.02zM14 3.23v2.06c2.89.86 5 3.54 5 6.71s-2.11 5.85-5 6.71v2.06c4.01-.91 7-4.49 7-8.77s-2.99-7.86-7-8.77z');
    svg.appendChild(path);
    return svg;
  }

  // ===== Language & Dictionary Helpers =====
  var LANG_LABELS = {
    all: T('전체'), zh: T('중국어'), 'zh-Hans': T('중국어(간체)'), 'zh-Hant': T('중국어(번체)'),
    en: T('영어'), ja: T('일본어'), ko: T('한국어'), es: T('스페인어'), fr: T('프랑스어'),
    de: T('독일어'), pt: T('포르투갈어'), it: T('이탈리아어'), ru: T('러시아어'),
    vi: T('베트남어'), th: T('태국어'), id: T('인도네시아어'), ar: T('아랍어'), other: T('기타')
  };

  var TTS_LOCALE = {
    zh: 'zh-CN', 'zh-hans': 'zh-CN', 'zh-hant': 'zh-TW',
    en: 'en-US', ja: 'ja-JP', ko: 'ko-KR', es: 'es-ES',
    fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR', it: 'it-IT',
    ru: 'ru-RU', vi: 'vi-VN', th: 'th-TH', id: 'id-ID', ar: 'ar-SA'
  };

  // 네이버 사전이 따로 있는 언어 → 그 언어 사전 (확장 languages.js NAVER_DICT_LIST와 같은 목록 유지)
  var NK = 'https://dict.naver.com/';
  var NQ = '/#/search?query=';
  var NAVER_DICT_BASE = {
    en: 'https://en.dict.naver.com' + NQ, ja: 'https://ja.dict.naver.com' + NQ,
    zh: 'https://zh.dict.naver.com' + NQ, yue: 'https://zh.dict.naver.com' + NQ,
    fr: NK + 'frkodict' + NQ, de: NK + 'dekodict' + NQ, es: NK + 'eskodict' + NQ,
    ru: NK + 'rukodict' + NQ, it: NK + 'itkodict' + NQ, pt: 'https://ptdic.naver.com' + NQ,
    th: NK + 'thkodict' + NQ, vi: NK + 'vikodict' + NQ, id: NK + 'idkodict' + NQ,
    ms: NK + 'idkodict' + NQ, ar: NK + 'arkodict' + NQ, ne: NK + 'nekodict' + NQ,
    lo: NK + 'lokodict' + NQ, mn: NK + 'mnkodict' + NQ, my: NK + 'mykodict' + NQ,
    sw: NK + 'swkodict' + NQ, ur: NK + 'urkodict' + NQ, uz: NK + 'uzkodict' + NQ,
    kk: NK + 'kkkodict' + NQ, km: NK + 'kmkodict' + NQ, tl: NK + 'tlkodict' + NQ,
    tet: NK + 'tetkodict' + NQ, fa: NK + 'fakodict' + NQ, ha: NK + 'hakodict' + NQ,
    he: NK + 'hekodict' + NQ, hbo: NK + 'hbokodict' + NQ, hi: NK + 'hikodict' + NQ,
    el: NK + 'elkodict' + NQ, grc: NK + 'elkodict' + NQ, nl: NK + 'nlkodict' + NQ,
    no: NK + 'nokodict' + NQ, da: NK + 'dakodict' + NQ, la: NK + 'lakodict' + NQ,
    ro: NK + 'rokodict' + NQ, sv: 'https://svdic.naver.com' + NQ, sq: 'https://sqdic.naver.com' + NQ,
    uk: NK + 'ukkodict' + NQ, ka: NK + 'kakodict' + NQ, cs: 'https://csdic.naver.com' + NQ,
    hr: 'https://hrdic.naver.com' + NQ, tr: 'https://trdic.naver.com' + NQ,
    pl: 'https://pldic.naver.com' + NQ, fi: 'https://fidic.naver.com' + NQ, hu: 'https://hudic.naver.com' + NQ
  };
  // 예전 코드·3글자 코드 → 사전 목록의 코드
  var NAVER_DICT_ALIAS = {
    iw: 'he', 'in': 'id', nb: 'no', nn: 'no', fil: 'tl', tgl: 'tl', zsm: 'ms', msa: 'ms', may: 'ms', cmn: 'zh', zho: 'zh', chi: 'zh',
    eng: 'en', jpn: 'ja', spa: 'es', fra: 'fr', fre: 'fr', deu: 'de', ger: 'de', ita: 'it', por: 'pt', rus: 'ru',
    tha: 'th', vie: 'vi', ind: 'id', ara: 'ar', hin: 'hi', tur: 'tr', nld: 'nl', dut: 'nl', pol: 'pl', swe: 'sv',
    dan: 'da', nor: 'no', nob: 'no', fin: 'fi', ces: 'cs', cze: 'cs', hun: 'hu', ell: 'el', gre: 'el', heb: 'he',
    ukr: 'uk', fas: 'fa', per: 'fa', urd: 'ur', ron: 'ro', rum: 'ro', hrv: 'hr', sqi: 'sq', alb: 'sq', kat: 'ka',
    geo: 'ka', mon: 'mn', mya: 'my', bur: 'my', khm: 'km', lao: 'lo', nep: 'ne', swa: 'sw', uzb: 'uz', kaz: 'kk',
    hau: 'ha', lat: 'la'
  };
  function naverDictUrl(word, lang) {
    var raw = String(lang || '').trim().toLowerCase().split(/[-_]/)[0];
    var key = NAVER_DICT_ALIAS[raw] || raw;
    var base = Object.prototype.hasOwnProperty.call(NAVER_DICT_BASE, key) ? NAVER_DICT_BASE[key] : 'https://dict.naver.com/search.dict?query=';
    return base + encodeURIComponent(String(word || ''));
  }

  function normalizeLangKey(lang) {
    var s = String(lang || '').trim();
    if (!s) return 'other';
    var low = s.toLowerCase();
    if (low === 'zh-hans' || low === 'zh-cn' || low === 'zh-sg') return 'zh-Hans';
    if (low === 'zh-hant' || low === 'zh-tw' || low === 'zh-hk') return 'zh-Hant';
    var base = low.split(/[-_]/)[0];
    if (LANG_LABELS[base]) return base;
    return LANG_LABELS[s] ? s : 'other';
  }

  function getTtsLocale(lang) {
    var low = String(lang || '').trim().toLowerCase().replace(/_/g, '-');
    if (TTS_LOCALE[low]) return TTS_LOCALE[low];
    var base = low.split('-')[0];
    return TTS_LOCALE[base] || 'en-US';
  }

  function speakText(text, lang) {
    host.speakText(text, lang);
  }

  function cleanDictQuery(text) {
    var raw = String(text || '');
    var stripped = raw
      .replace(/\[[^\]]*\]|［[^］]*］|【[^】]*】|\([^)]*\)|（[^）]*）|<[^>]*>/g, '')
      .split(/[,;，、；/]/)[0]
      .replace(/^[:\-~·/\s]+/, '')
      .trim();
    return stripped || raw.trim();
  }

  // ===== 21 StudyWithWanzi Themes & Color Engine =====
  var FONT_PRESETS = {
    gothic: "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans CJK KR', 'Noto Sans KR', 'PingFang SC', 'Hiragino Sans', Roboto, 'Segoe UI', sans-serif",
    serif: "'AppleMyungjo', 'Batang', 'Noto Serif CJK KR', 'Noto Serif KR', 'Songti SC', Georgia, 'Times New Roman', serif",
    mono: "Menlo, Consolas, 'Droid Sans Mono', 'Courier New', 'Malgun Gothic', monospace"
  };

  var DECO_DEFAULTS = {
    bgType: 'solid', bgColor: '#ffffff', bgColor2: '#dbeafe', bgDir: 'down', bgPattern: 'dots',
    box: 'none', boxColor: '#ffffff', border: 'none', borderColor: '#cbd5e1',
    divider: 'solid', dividerColor: '#cbd5e1', ornament: 'none',
    textColor: '#202124', mutedColor: '#64748b'
  };

  var STRIPE_COLORS = {
    obang: ['#1f4e9c', '#c8102e', '#f2b705', '#e3dccb', '#1a1a1a'],
    dancheong: ['#1d3f8f', '#f4efe4', '#2e7d5b', '#e8b51a', '#b8321f', '#e8b51a', '#2e7d5b', '#f4efe4', '#1d3f8f'],
    najeon: ['#e9f3f1', '#bfe3e6', '#d9c9ef', '#f3d6e4', '#c9eadb', '#f6efd9', '#c4d7f2']
  };
  var NIGHT_BLACK = '#777777';
  var BANGWI_COLORS = { top: '#1a1a1a', right: '#1f4e9c', bottom: '#c8102e', left: '#fbfaf5' };
  var BG_DIR_CSS = { down: 'to bottom', right: 'to right', diagonal: '135deg' };
  var TAEGEUK_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='-50 -50 100 100'><g transform='rotate(33.7)'><circle r='50' fill='#0047a0'/><path fill='#cd2e3a' d='M-50 0A50 50 0 0 1 50 0A25 25 0 0 0 0 0A25 25 0 0 1-50 0Z'/></g></svg>";
  var TAEGEUK_DATA_URI = 'url("data:image/svg+xml,' + encodeURIComponent(TAEGEUK_SVG) + '")';
  var TRIGRAMS = [
    { bars: [1, 1, 1], x: 'left', y: 'top' },
    { bars: [0, 1, 0], x: 'right', y: 'top' },
    { bars: [1, 0, 1], x: 'left', y: 'bottom' },
    { bars: [0, 0, 0], x: 'right', y: 'bottom' }
  ];

  var THEMES = [
    { id: 'default', name: T('기본'), group: 'basic', icon: '🤍', font: 'gothic', colors: ['#202124', '#1a73e8', '#5f6368'], deco: {} },
    { id: 'flashcard', name: T('링 단어장'), group: 'basic', icon: '🏷️', font: 'gothic', colors: ['#0f172a', '#2563eb', '#64748b'], deco: { bgType: 'pattern', bgColor: '#f8f7f2', bgColor2: '#e2e8f0', bgPattern: 'lines', box: 'shadow', boxColor: '#ffffff', border: 'thin', borderColor: '#e2e8f0', divider: 'solid', dividerColor: '#cbd5e1', textColor: '#0f172a', mutedColor: '#64748b' } },
    { id: 'sticky', name: T('스티키 메모'), group: 'basic', icon: '🟨', font: 'gothic', colors: ['#292524', '#b45309', '#78716c'], deco: { bgType: 'solid', bgColor: '#f4f4f5', box: 'shadow', boxColor: '#fef9c3', border: 'none', borderColor: '#fde047', divider: 'dashed', dividerColor: '#ca8a04', textColor: '#292524', mutedColor: '#78716c' } },
    { id: 'forest', name: T('포레스트'), group: 'basic', icon: '🌿', font: 'gothic', colors: ['#1b382b', '#2d6a4f', '#52796f'], deco: { bgType: 'solid', bgColor: '#edf3ee', box: 'round', boxColor: '#ffffff', border: 'thin', borderColor: '#b7d5bf', divider: 'solid', dividerColor: '#a3c9ad', textColor: '#1b382b', mutedColor: '#52796f' } },
    { id: 'paper', name: T('종이 노트'), group: 'basic', icon: '📒', font: 'gothic', colors: ['#3a3631', '#2f6496', '#6f6658'], deco: { bgType: 'pattern', bgColor: '#fcf7ea', bgColor2: '#d3e0ec', bgPattern: 'lines', border: 'left', borderColor: '#eba9a3', divider: 'dashed', dividerColor: '#c8bba2', textColor: '#3a3631', mutedColor: '#6f6658' } },
    { id: 'pastel', name: T('파스텔'), group: 'basic', icon: '🌸', font: 'gothic', colors: ['#4a4358', '#b83d70', '#6b6480'], deco: { bgType: 'gradient', bgColor: '#fde4ec', bgColor2: '#dcebfd', bgDir: 'diagonal', box: 'shadow', boxColor: '#ffffff', divider: 'dashed', dividerColor: '#f1bfd0', textColor: '#4a4358', mutedColor: '#6b6480' } },
    { id: 'dark', name: T('고급 다크'), group: 'basic', icon: '🖤', font: 'serif', colors: ['#f2ead8', '#e2bf68', '#a9aec0'], deco: { bgType: 'gradient', bgColor: '#161c2f', bgColor2: '#0b0f1b', bgDir: 'down', box: 'shadow', boxColor: '#1c2339', border: 'thin', borderColor: '#9c8240', divider: 'double', dividerColor: '#b8954a', textColor: '#f2ead8', mutedColor: '#a9aec0' } },
    { id: 'chalk', name: T('칠판'), group: 'basic', icon: '🟩', font: 'gothic', colors: ['#f3f1e7', '#f6d76b', '#b9c8bc'], deco: { bgType: 'pattern', bgColor: '#2c4a3e', bgColor2: '#e8f0e8', bgPattern: 'fiber', border: 'thick', borderColor: '#8a5a36', divider: 'dashed', dividerColor: '#d9d6c4', textColor: '#f3f1e7', mutedColor: '#b9c8bc' } },
    { id: 'ocean', name: T('바다'), group: 'basic', icon: '🌊', font: 'gothic', colors: ['#12324a', '#0b7a8a', '#587386'], deco: { bgType: 'gradient', bgColor: '#b5e3ec', bgColor2: '#4f8fc0', bgDir: 'down', box: 'shadow', boxColor: '#ffffff', divider: 'solid', dividerColor: '#a7d3e2', textColor: '#12324a', mutedColor: '#587386' } },
    { id: 'sheet', name: T('스프레드시트'), group: 'basic', icon: '📊', font: 'gothic', colors: ['#1f1f1f', '#217346', '#595959'], deco: { bgType: 'solid', bgColor: '#ffffff', box: 'sheet', boxColor: '#ffffff', border: 'none', borderColor: '#217346', divider: 'solid', dividerColor: '#d4d4d4', textColor: '#1f1f1f', mutedColor: '#595959' } },
    { id: 'hanji', name: T('한지'), group: 'trad', icon: '📜', font: 'serif', colors: ['#1f1a16', '#9e2a2b', '#6b5d4f'], deco: { bgType: 'pattern', bgColor: '#faf6ec', bgColor2: '#a08560', bgPattern: 'fiber', border: 'thin', borderColor: '#ddd0b6', divider: 'double', dividerColor: '#9e2a2b', textColor: '#1f1a16', mutedColor: '#6b5d4f' } },
    { id: 'obang', name: T('오방색'), group: 'trad', icon: '🌈', font: 'gothic', colors: ['#1f4e9c', '#c8102e', '#6b6252'], deco: { bgType: 'solid', bgColor: '#fbf8f1', border: 'obang', borderColor: '#1f4e9c', divider: 'obang', dividerColor: '#c8102e', textColor: '#1a1a1a', mutedColor: '#6b6252' } },
    { id: 'bangwi', name: T('방위 오방색'), group: 'trad', icon: '🧭', font: 'gothic', colors: ['#1f4e9c', '#c8102e', '#6b6252'], deco: { bgType: 'solid', bgColor: '#e8e2d2', box: 'round', boxColor: '#fdf6d6', border: 'bangwi', borderColor: '#1f4e9c', divider: 'solid', dividerColor: '#e0c35a', textColor: '#1a1a1a', mutedColor: '#6b6252' } },
    { id: 'irworobong', name: T('일월오봉도'), group: 'trad', icon: '🌄', font: 'serif', colors: ['#2b2118', '#b8321f', '#6b5d4f'], deco: { bgType: 'solid', bgColor: '#23406e', box: 'shadow', boxColor: '#f8f3e6', border: 'thin', borderColor: '#c9a24a', ornament: 'irworobong', divider: 'double', dividerColor: '#c9a24a', textColor: '#2b2118', mutedColor: '#6b5d4f' } },
    { id: 'dancheong', name: T('단청'), group: 'trad', icon: '🖌️', font: 'serif', colors: ['#2b2118', '#b8321f', '#6b5d4f'], deco: { bgType: 'solid', bgColor: '#2b5547', box: 'round', boxColor: '#f6efe0', border: 'dancheong', borderColor: '#b8321f', divider: 'dancheong', dividerColor: '#b8321f', textColor: '#2b2118', mutedColor: '#6b5d4f' } },
    { id: 'taegeuk', name: T('태극'), group: 'trad', icon: '☯️', font: 'gothic', colors: ['#cd2e3a', '#0047a0', '#5f6368'], deco: { bgType: 'solid', bgColor: '#ffffff', border: 'thin', borderColor: '#d5d9e0', ornament: 'taegeuk', divider: 'solid', dividerColor: '#9fb3d1', textColor: '#1a1a1a', mutedColor: '#5f6368' } },
    { id: 'jogakbo', name: T('조각보'), group: 'trad', icon: '🧵', font: 'gothic', colors: ['#3b3330', '#b5446e', '#7a6d66'], deco: { bgType: 'pattern', bgColor: '#f7f2e8', bgColor2: '#ffffff', bgPattern: 'jogakbo', box: 'shadow', boxColor: '#fffdf8', divider: 'dashed', dividerColor: '#e7a9b4', textColor: '#3b3330', mutedColor: '#7a6d66' } },
    { id: 'celadon', name: T('청자'), group: 'trad', icon: '🏺', font: 'serif', colors: ['#1f3a31', '#2e6b5a', '#5d7a6e'], deco: { bgType: 'gradient', bgColor: '#d7e8de', bgColor2: '#a8c9b6', bgDir: 'down', box: 'shadow', boxColor: '#f3f8f3', border: 'thin', borderColor: '#86ad99', divider: 'double', dividerColor: '#86ad99', textColor: '#1f3a31', mutedColor: '#5d7a6e' } },
    { id: 'najeon', name: T('자개'), group: 'trad', icon: '🐚', font: 'serif', colors: ['#f1ece4', '#f0b7c9', '#a9a4b0'], deco: { bgType: 'solid', bgColor: '#141216', box: 'shadow', boxColor: '#1c1a1f', border: 'najeon', borderColor: '#c4d7f2', divider: 'najeon', dividerColor: '#c4d7f2', textColor: '#f1ece4', mutedColor: '#a9a4b0' } },
    { id: 'munsal', name: T('문살'), group: 'trad', icon: '🪟', font: 'serif', colors: ['#2b2118', '#8a3b1f', '#6b5d4f'], deco: { bgType: 'pattern', bgColor: '#efe3c8', bgColor2: '#8a5a36', bgPattern: 'munsal', box: 'round', boxColor: '#f8f2e4', border: 'thick', borderColor: '#7a5230', divider: 'solid', dividerColor: '#b08a5f', textColor: '#2b2118', mutedColor: '#6b5d4f' } },
    { id: 'minhwa', name: T('민화'), group: 'trad', icon: '🌺', font: 'gothic', colors: ['#3d2b2b', '#c43d6b', '#7a6a62'], deco: { bgType: 'gradient', bgColor: '#fbe1e7', bgColor2: '#e9f3d6', bgDir: 'diagonal', box: 'shadow', boxColor: '#fffaf5', divider: 'dashed', dividerColor: '#e79bb1', textColor: '#3d2b2b', mutedColor: '#7a6a62' } }
  ];

  function normalizeHex(val) {
    var v = String(val || '').trim();
    if (/^[0-9a-f]{3}$/i.test(v) || /^[0-9a-f]{6}$/i.test(v)) v = '#' + v;
    if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#ffffff';
  }

  function hexToRgb(hex) {
    var v = normalizeHex(hex);
    return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)];
  }

  function getLuminance(hex) {
    var rgb = hexToRgb(hex);
    return 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];
  }

  function isDarkColor(hex) { return getLuminance(hex) < 128; }

  function mixHex(a, b, ratio) {
    var ca = hexToRgb(a), cb = hexToRgb(b);
    return '#' + ca.map(function (v, i) {
      var h = Math.round(v + (cb[i] - v) * ratio).toString(16);
      return h.length === 1 ? '0' + h : h;
    }).join('');
  }

  function hexToRgba(hex, alpha) {
    var rgb = hexToRgb(hex);
    return 'rgba(' + rgb[0] + ',' + rgb[1] + ',' + rgb[2] + ',' + alpha + ')';
  }

  function hslToHex(h, s, l) {
    var c = (1 - Math.abs(2 * l - 1)) * s;
    var x = c * (1 - Math.abs((h / 60) % 2 - 1));
    var m = l - c / 2;
    var r = 0, g = 0, b = 0;
    if (0 <= h && h < 60) { r = c; g = x; }
    else if (60 <= h && h < 120) { r = x; g = c; }
    else if (120 <= h && h < 180) { g = c; b = x; }
    else if (180 <= h && h < 240) { g = x; b = c; }
    else if (240 <= h && h < 300) { r = x; b = c; }
    else { r = c; b = x; }
    var toH = function (v) { var s2 = Math.round((v + m) * 255).toString(16); return s2.length === 1 ? '0' + s2 : s2; };
    return '#' + toH(r) + toH(g) + toH(b);
  }

  function toNightTone(hex, lightness, maxSat) {
    var satCap = maxSat == null ? 0.35 : maxSat;
    var rgb = hexToRgb(hex).map(function (v) { return v / 255; });
    var max = Math.max(rgb[0], rgb[1], rgb[2]);
    var min = Math.min(rgb[0], rgb[1], rgb[2]);
    var delta = max - min;
    var l = (max + min) / 2;
    var s = delta === 0 ? 0 : delta / (1 - Math.abs(2 * l - 1));
    var h = 0;
    if (delta !== 0) {
      if (max === rgb[0]) h = ((rgb[1] - rgb[2]) / delta) % 6;
      else if (max === rgb[1]) h = (rgb[2] - rgb[0]) / delta + 2;
      else h = (rgb[0] - rgb[1]) / delta + 4;
      h = Math.round(h * 60);
      if (h < 0) h += 360;
    }
    return hslToHex(h, Math.min(s, satCap), lightness);
  }

  function getNightFieldColor(hex) {
    if (getLuminance(hex) >= 150) return normalizeHex(hex);
    var rgb = hexToRgb(hex).map(function (v) { return v / 255; });
    var max = Math.max(rgb[0], rgb[1], rgb[2]);
    var min = Math.min(rgb[0], rgb[1], rgb[2]);
    var l = (max + min) / 2;
    var s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
    return toNightTone(hex, s < 0.25 ? 0.8 : 0.72, s < 0.25 ? 0.15 : 0.85);
  }

  function getContrastRatio(a, b) {
    var lum = function (hex) {
      var c = hexToRgb(hex).map(function (v) {
        var x = v / 255;
        return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    };
    var la = lum(a), lb = lum(b);
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }

  function ensureContrast(color, bg, minRatio) {
    var res = color;
    for (var i = 1; i <= 10 && getContrastRatio(res, bg) < minRatio; i++) {
      res = mixHex(color, '#ffffff', i * 0.1);
    }
    return res;
  }

  function getDecoLook(theme, isNight) {
    var d = Object.assign({}, DECO_DEFAULTS, theme.deco || {});
    var hasBox = d.box !== 'none';
    var bgAvg = d.bgType === 'gradient' ? mixHex(d.bgColor, d.bgColor2, 0.5) : d.bgColor;
    var surfaceDark = isDarkColor(hasBox ? d.boxColor : bgAvg);
    var text = d.textColor;
    if (surfaceDark && isDarkColor(text)) text = '#f1f5f9';
    if (!surfaceDark && !isDarkColor(text)) text = '#202124';

    var look = {
      d: d,
      hasBox: hasBox,
      hasWrapper: hasBox || d.border !== 'none' || d.ornament !== 'none',
      surfaceDark: surfaceDark,
      text: text,
      accent: theme.colors[1] || '#2563eb',
      muted: theme.colors[2] || d.mutedColor || '#64748b',
      bgColor: d.bgColor,
      bgColor2: d.bgColor2,
      boxColor: d.boxColor,
      borderColor: d.borderColor,
      dividerColor: d.dividerColor,
      isNight: isNight,
      shadow: '0 8px 26px rgba(15, 23, 42, 0.11)',
      ornamentLine: surfaceDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.5)'
    };

    if (!isNight) return look;

    if (!isDarkColor(bgAvg)) {
      look.bgColor = (d.bgType === 'solid' && d.bgColor === '#ffffff')
        ? '#23262d'
        : toNightTone(d.bgColor, d.bgType === 'gradient' ? 0.14 : 0.13);
      if (d.bgType === 'gradient') look.bgColor2 = toNightTone(d.bgColor2, 0.09);
      else if (d.bgType === 'pattern') {
        look.bgColor2 = d.bgPattern === 'fiber' ? toNightTone(d.bgColor2, 0.7, 0.3) : toNightTone(d.bgColor2, 0.3, 0.3);
      }
    }
    if (hasBox && !isDarkColor(d.boxColor)) {
      look.boxColor = d.box === 'sheet'
        ? toNightTone(d.boxColor, 0.12, 0.05)
        : toNightTone(mixHex(d.boxColor, bgAvg, 0.5), 0.18);
      look.shadow = '0 8px 28px rgba(0, 0, 0, 0.48)';
    }
    if (!surfaceDark) {
      var nightSurface = hasBox ? look.boxColor : look.bgColor;
      look.text = '#f8fafc';
      look.accent = ensureContrast(getNightFieldColor(look.accent), nightSurface, 4.5);
      look.muted = ensureContrast(getNightFieldColor(look.muted), nightSurface, 3.8);
      look.ornamentLine = 'rgba(255,255,255,0.45)';
      look.borderColor = getLuminance(d.borderColor) >= 140
        ? mixHex(d.borderColor, nightSurface, 0.6)
        : mixHex(getNightFieldColor(d.borderColor), nightSurface, 0.3);
      look.dividerColor = d.dividerColor === DECO_DEFAULTS.dividerColor
        ? '#475569'
        : mixHex(getNightFieldColor(d.dividerColor), nightSurface, 0.35);
    }
    return look;
  }

  function getPatternCss(pattern, color, base) {
    if (pattern === 'jogakbo') {
      var dark = isDarkColor(base);
      var pals = ['#f3c9cf', '#cfe5da', '#f5e4ab', '#d8cfe8'].map(function (c) {
        return mixHex(c, base, dark ? 0.72 : 0.08);
      });
      return {
        image: [
          'linear-gradient(90deg,' + color + ' 0 2px,transparent 2px 35px,' + color + ' 35px 37px,transparent 37px)',
          'linear-gradient(' + color + ' 0 2px,transparent 2px 43px,' + color + ' 43px 45px,transparent 45px)',
          'conic-gradient(from 90deg at 36px 44px,' + pals[0] + ' 0 25%,' + pals[1] + ' 0 50%,' + pals[2] + ' 0 75%,' + pals[3] + ' 0)'
        ].join(', '),
        size: '96px 72px'
      };
    }
    if (pattern === 'munsal') {
      return { image: 'linear-gradient(' + color + ' 3px,transparent 3px),linear-gradient(90deg,' + color + ' 3px,transparent 3px)', size: '28px 40px' };
    }
    if (pattern === 'grid') {
      return { image: 'linear-gradient(' + color + ' 1px,transparent 1px),linear-gradient(90deg,' + color + ' 1px,transparent 1px)', size: '22px 22px' };
    }
    if (pattern === 'lines') {
      return { image: 'linear-gradient(transparent 31px,' + color + ' 31px)', size: '100% 32px' };
    }
    if (pattern === 'fiber') {
      return {
        image: [
          'repeating-linear-gradient(115deg,' + hexToRgba(color, 0.06) + ' 0 1px,transparent 1px 7px)',
          'repeating-linear-gradient(35deg,' + hexToRgba(color, 0.05) + ' 0 1px,transparent 1px 11px)',
          'radial-gradient(circle at 25% 20%,' + hexToRgba(color, 0.1) + ',transparent 45%)',
          'radial-gradient(circle at 80% 75%,' + hexToRgba(color, 0.08) + ',transparent 50%)'
        ].join(', '),
        size: ''
      };
    }
    return { image: 'radial-gradient(' + color + ' 1.2px,transparent 1.6px)', size: '18px 18px' };
  }

  function getStripeImage(kind, seg, night) {
    var cols = (STRIPE_COLORS[kind] || []).map(function (c) {
      return (night && c === '#1a1a1a') ? NIGHT_BLACK : c;
    });
    if (kind === 'obang') {
      return 'linear-gradient(90deg,' + cols.map(function (c, i) {
        var p0 = (i * (100 / cols.length)) + '%';
        var p1 = ((i + 1) * (100 / cols.length)) + '%';
        return c + ' ' + p0 + ' ' + p1;
      }).join(',') + ')';
    }
    return 'repeating-linear-gradient(90deg,' + cols.map(function (c, i) {
      return c + ' ' + (i * seg) + 'px ' + ((i + 1) * seg) + 'px';
    }).join(',') + ')';
  }

  function getOrnamentLayers(kind, lineColor, s) {
    var px = function (n) { return Number((n * s).toFixed(2)) + 'px'; };
    if (kind === 'irworobong') {
      var band = px(s < 1 ? 12 : 98);
      var SKY = '#23406e', SUN = '#d23a2f', MOON = '#f3efe2', WATER = '#3f78ad', MOUNTAIN = '#2f7a6a';
      var scale = s < 1 ? 0.18 : 0.82;
      var pxs = function (n) { return Number((n * scale).toFixed(2)) + 'px'; };
      var layers = [
        { img: 'radial-gradient(circle ' + pxs(15) + ' at 77% ' + pxs(32) + ',' + SUN + ' ' + pxs(14) + ',transparent ' + pxs(15) + ')', pos: 'left bottom', size: '100% ' + band },
        { img: 'radial-gradient(circle ' + pxs(13) + ' at 23% ' + pxs(32) + ',' + MOON + ' ' + pxs(12) + ',transparent ' + pxs(13) + ')', pos: 'left bottom', size: '100% ' + band },
        { img: 'radial-gradient(circle at 50% 100%,' + MOON + ' 0 ' + pxs(7) + ',' + WATER + ' ' + pxs(7) + ' ' + pxs(10) + ',transparent ' + pxs(10) + ')', pos: 'left 0 bottom ' + pxs(9), size: pxs(22) + ' ' + pxs(11), repeat: 'repeat-x' },
        { img: 'linear-gradient(' + WATER + ',' + WATER + ')', pos: 'left bottom', size: '100% ' + pxs(10) }
      ];
      var peaks = [
        { cx: 50, w: 30, h: 88, color: mixHex(MOUNTAIN, '#000000', 0.15) },
        { cx: 27, w: 28, h: 62, color: MOUNTAIN },
        { cx: 73, w: 28, h: 62, color: MOUNTAIN },
        { cx: 8, w: 26, h: 42, color: mixHex(MOUNTAIN, '#ffffff', 0.12) },
        { cx: 92, w: 26, h: 42, color: mixHex(MOUNTAIN, '#ffffff', 0.12) }
      ];
      peaks.forEach(function (pk) {
        var posX = Number((((pk.cx - pk.w / 2) / (100 - pk.w)) * 100).toFixed(2)) + '%';
        layers.push({ img: 'radial-gradient(ellipse 50% 100% at 50% 100%,' + pk.color + ' 99%,transparent 100%)', pos: posX + ' bottom', size: pk.w + '% ' + pxs(pk.h) });
      });
      layers.push({ img: 'linear-gradient(' + SKY + ',' + SKY + ')', pos: 'left bottom', size: '100% ' + band });
      return layers;
    }
    if (kind === 'taegeuk') {
      var R = s < 1 ? 7 : 12;
      var topOff = s < 1 ? '3px' : '11px';
      var out = [{ img: TAEGEUK_DATA_URI, pos: 'center top ' + topOff, size: (R * 2) + 'px ' + (R * 2) + 'px' }];
      if (s >= 1) {
        var W = 16, H = 3, GAP = 3, INSET = 11, HALF = 6;
        var bar = 'linear-gradient(' + lineColor + ',' + lineColor + ')';
        TRIGRAMS.forEach(function (tg) {
          tg.bars.forEach(function (solid, row) {
            var offY = tg.y === 'top' ? INSET + row * (H + GAP) : INSET + (2 - row) * (H + GAP);
            var segs = solid ? [{ off: 0, w: W }] : [{ off: 0, w: HALF }, { off: W - HALF, w: HALF }];
            segs.forEach(function (sg) {
              var offX = tg.x === 'left' ? INSET + sg.off : INSET + (W - sg.off - sg.w);
              out.push({ img: bar, pos: tg.x + ' ' + px(offX) + ' ' + tg.y + ' ' + px(offY), size: px(sg.w) + ' ' + px(H) });
            });
          });
        });
      }
      return out;
    }
    return [];
  }

  function applyCanvasAndBoxTheme(canvasEl, boxEl, theme, isNight, cardFontKey) {
    var look = getDecoLook(theme, isNight);
    var d = look.d;

    // Canvas background
    canvasEl.style.backgroundColor = d.bgType === 'gradient' ? look.bgColor2 : look.bgColor;
    canvasEl.style.color = look.text;
    canvasEl.style.fontFamily = FONT_PRESETS[cardFontKey] || FONT_PRESETS[theme.font] || FONT_PRESETS.gothic;
    if (d.bgType === 'gradient') {
      canvasEl.style.backgroundImage = 'linear-gradient(' + (BG_DIR_CSS[d.bgDir] || 'to bottom') + ',' + look.bgColor + ',' + look.bgColor2 + ')';
      canvasEl.style.backgroundSize = '';
    } else if (d.bgType === 'pattern') {
      var pat = getPatternCss(d.bgPattern, look.bgColor2, look.bgColor);
      canvasEl.style.backgroundImage = pat.image;
      canvasEl.style.backgroundSize = pat.size || '';
    } else {
      canvasEl.style.backgroundImage = '';
      canvasEl.style.backgroundSize = '';
    }

    // Card box reset
    boxEl.className = 'card-box';
    boxEl.removeAttribute('style');

    if (d.box === 'sheet') {
      var darkBox = isDarkColor(look.boxColor);
      var lineC = darkBox ? mixHex(look.boxColor, '#ffffff', 0.12) : mixHex(look.boxColor, '#000000', 0.12);
      var headC = darkBox ? mixHex(look.boxColor, '#ffffff', 0.07) : mixHex(look.boxColor, '#000000', 0.045);
      var headTxtC = darkBox ? '#a3a3a3' : '#666666';
      boxEl.classList.add('is-sheet');
      boxEl.style.setProperty('--sheet-line', lineC);
      boxEl.style.setProperty('--sheet-head', headC);
      boxEl.style.setProperty('--sheet-head-text', headTxtC);
      boxEl.style.padding = '36px 14px 16px 52px';
      boxEl.style.minHeight = '210px';
      boxEl.style.overflow = 'hidden';
      boxEl.style.backgroundColor = look.boxColor;
      boxEl.style.backgroundImage = 'linear-gradient(' + lineC + ' 1px,transparent 1px),linear-gradient(90deg,' + lineC + ' 1px,transparent 1px)';
      boxEl.style.backgroundSize = '80px 24px';
      boxEl.style.backgroundPosition = '40px 24px';
      boxEl.style.border = '1px solid ' + lineC;
      boxEl.style.borderRadius = '6px';
      return look;
    }

    if (look.hasBox) {
      boxEl.style.padding = '22px 18px';
      boxEl.style.borderRadius = '16px';
      boxEl.style.backgroundColor = look.boxColor;
      if (d.box === 'shadow') boxEl.style.boxShadow = look.shadow;
    } else {
      boxEl.style.padding = '16px 14px';
      if (d.border === 'thin' || d.border === 'thick') boxEl.style.borderRadius = '10px';
    }

    if (d.border === 'thin') boxEl.style.border = '1px solid ' + look.borderColor;
    else if (d.border === 'thick') boxEl.style.border = '3px solid ' + look.borderColor;
    else if (d.border === 'left') {
      boxEl.style.borderLeft = '6px solid ' + look.borderColor;
      boxEl.style.borderRadius = look.hasBox ? '12px' : '4px';
    } else if (d.border === 'bangwi') {
      var topC = look.isNight ? NIGHT_BLACK : BANGWI_COLORS.top;
      boxEl.style.borderStyle = 'solid';
      boxEl.style.borderWidth = '6px';
      boxEl.style.borderColor = topC + ' ' + BANGWI_COLORS.right + ' ' + BANGWI_COLORS.bottom + ' ' + BANGWI_COLORS.left;
      boxEl.style.borderRadius = '8px';
    }

    if (d.ornament === 'taegeuk') boxEl.style.paddingTop = '48px';
    if (d.ornament === 'irworobong') boxEl.style.paddingBottom = '114px';

    var layers = getOrnamentLayers(d.ornament, look.ornamentLine, 1);
    if (STRIPE_COLORS[d.border]) {
      var stImg = getStripeImage(d.border, 12, look.isNight);
      layers.push({ img: stImg, pos: 'left top', size: '100% 6px' });
      layers.push({ img: stImg, pos: 'left bottom', size: '100% 6px' });
      if (!look.hasBox) {
        boxEl.style.paddingTop = '20px';
        boxEl.style.paddingBottom = '20px';
      }
    }
    if (layers.length) {
      boxEl.style.backgroundImage = layers.map(function (l) { return l.img; }).join(', ');
      boxEl.style.backgroundPosition = layers.map(function (l) { return l.pos; }).join(', ');
      boxEl.style.backgroundSize = layers.map(function (l) { return l.size; }).join(', ');
      boxEl.style.backgroundRepeat = layers.map(function (l) { return l.repeat || 'no-repeat'; }).join(', ');
    }
    return look;
  }

  function styleDividerEl(hrEl, look) {
    var d = look.d;
    hrEl.className = 'card-divider';
    if (STRIPE_COLORS[d.divider]) {
      hrEl.style.height = '5px';
      hrEl.style.backgroundImage = getStripeImage(d.divider, 12, look.isNight);
      hrEl.style.border = 'none';
      return;
    }
    var lineMap = { solid: '1px solid ', dashed: '2px dashed ', double: '3px double ' };
    hrEl.style.borderTop = (lineMap[d.divider] || '1px solid ') + look.dividerColor;
  }

  // ===== Safe Tone Coloring & Highlight DOM Builders =====
  function detectPinyinTone(syl) {
    var s = String(syl || '');
    if (/[āēīōūǖĀĒĪŌŪǕ]/.test(s)) return 1;
    if (/[áéíóúǘÁÉÍÓÚǗ]/.test(s)) return 2;
    if (/[ǎěǐǒǔǚǍĚǏǑǓǙ]/.test(s)) return 3;
    if (/[àèìòùǜÀÈÌÒÙǛ]/.test(s)) return 4;
    var m = s.match(/([1-4])$/);
    return m ? parseInt(m[1], 10) : 5;
  }

  function appendToneReading(parentEl, readingText, enabled) {
    var raw = String(readingText || '');
    if (!enabled) {
      parentEl.textContent = raw;
      return;
    }
    raw.split(/(\s+)/).forEach(function (part) {
      if (!part) return;
      if (/^\s+$/.test(part) || !/[A-Za-züÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ:]/.test(part)) {
        parentEl.appendChild(document.createTextNode(part));
      } else {
        var sp = document.createElement('span');
        sp.className = 'ott-tone-' + detectPinyinTone(part);
        sp.textContent = part;
        parentEl.appendChild(sp);
      }
    });
  }

  function appendToneWord(parentEl, wordText, readingText, enabled) {
    var w = String(wordText || '').trim();
    if (!enabled || !/[\u4E00-\u9FFF]/.test(w)) {
      parentEl.textContent = w;
      return;
    }
    var syls = String(readingText || '').trim().split(/\s+/).filter(Boolean);
    var chars = Array.from(w);
    if (!syls.length || chars.length !== syls.length) {
      parentEl.textContent = w;
      return;
    }
    chars.forEach(function (ch, idx) {
      var sp = document.createElement('span');
      sp.className = 'ott-tone-' + detectPinyinTone(syls[idx]);
      sp.textContent = ch;
      parentEl.appendChild(sp);
    });
  }

  function appendHighlightedSentence(parentEl, sentence, targetWord, hlStyle) {
    var text = String(sentence || '');
    var word = String(targetWord || '').trim();
    if (!word || hlStyle === 'off') {
      parentEl.textContent = text;
      return;
    }
    var cls = hlStyle === 'underline' ? 'ott-hl-underline' : (hlStyle === 'bold' ? 'ott-hl-bold' : 'ott-hl-tint');
    var isLatin = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]*$/.test(word);
    var esc = function (s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); };
    var makeRe = function (expr) {
      return isLatin ? new RegExp('(^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9])(' + expr + ')(?=[^A-Za-zÀ-ÖØ-öø-ÿ0-9]|$)', 'gi') : new RegExp(expr, 'gi');
    };
    var re = makeRe(esc(word));
    var m = re.exec(text);
    if (!m && isLatin && /^[A-Za-z]{4,}$/.test(word)) {
      re = makeRe(esc(word.replace(/e$/i, '')) + '[a-z]{0,4}');
    } else {
      re.lastIndex = 0;
    }
    var last = 0;
    var matched = false;
    while ((m = re.exec(text)) !== null) {
      matched = true;
      if (m.index > last) parentEl.appendChild(document.createTextNode(text.slice(last, m.index)));
      if (isLatin && m[1]) parentEl.appendChild(document.createTextNode(m[1]));
      var sp = document.createElement('span');
      sp.className = cls;
      sp.textContent = isLatin ? m[2] : m[0];
      parentEl.appendChild(sp);
      last = m.index + m[0].length;
      if (m[0].length === 0) break;
    }
    if (!matched) {
      parentEl.textContent = text;
      return;
    }
    if (last < text.length) parentEl.appendChild(document.createTextNode(text.slice(last)));
  }


  // ===== Default Preferences & State =====
  var DEFAULT_PREFS = {
    theme: 'default',
    night: false,
    dailyNewLimit: 20,
    dailyReviewLimit: 100,
    studyMode: 'word_to_ko',
    cardFont: 'gothic',
    frontReading: 'hide',
    frontSentence: 'hint',
    exampleBox: 'card',
    highlightStyle: 'tint',
    toneMode: 'both',
    fontScale: 1,
    centerAlign: true,
    showBadge: true,
    dictLink: true,
    collapseDict: true,
    hideDict: false,
    autoTts: false,
    updatedAt: 0
  };

  function getTodayKey() {
    var now = new Date();
    var m = String(now.getMonth() + 1).padStart(2, '0');
    var d = String(now.getDate()).padStart(2, '0');
    return now.getFullYear() + '-' + m + '-' + d;
  }

  function normalizeDaily(rec) {
    var today = getTodayKey();
    if (!rec || typeof rec !== 'object' || rec.date !== today) {
      return { date: today, newDone: 0, reviewDone: 0, bonusNew: 0, bonusReview: 0, u: 0 };
    }
    return {
      date: today,
      newDone: Number(rec.newDone) || 0,
      reviewDone: Number(rec.reviewDone) || 0,
      bonusNew: Number(rec.bonusNew) || 0,
      bonusReview: Number(rec.bonusReview) || 0,
      u: Number(rec.u) || 0
    };
  }

  var state = {
    vocab: [],
    sentences: [],
    srs: {},
    daily: normalizeDaily(null),
    prefs: Object.assign({}, DEFAULT_PREFS),
    remoteSettingsBase: {},
    lastSyncedAt: '',
    source: 'vocab',
    langFilter: 'all',
    showFilter: 'all',
    scopeMode: 'due',
    queue: [],
    qIndex: 0,
    cappedOverflow: 0,
    flipped: false,
    hintReadingOpen: false,
    hintSentOpen: false,
    dictExpanded: false,
    undoStack: [],
    pushTimer: null,
    aiCache: {}
  };

  // ===== Storage & Auth Helpers =====
  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) { return fallback; }
  }

  function saveJson(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  function clearCardLocalStorage() {
    clearTimeout(state.pushTimer);
    saveJson(LS_PREFS, null);
    saveJson(LS_SRS, null);
    saveJson(LS_LEGACY_SRS, null);
    saveJson(LS_DAILY, null);
    try { localStorage.removeItem(LS_UID); } catch (_) {}
  }

  function clearAllAuthStorage() {
    saveSessionStore(null);
    saveJson(LS_CACHE, null);
    clearCardLocalStorage();
    try {
      sessionStorage.removeItem(SS_PKCE_VERIFIER);
      sessionStorage.removeItem(SS_REMEMBER);
    } catch (_) {}
  }

  function resetCardMemoryState() {
    state.prefs = Object.assign({}, DEFAULT_PREFS);
    state.srs = {};
    state.daily = normalizeDaily(null);
    state.remoteSettingsBase = {};
    state.undoStack = [];
    syncNightToggleBtn();
    syncDirSegUi();
  }

  function ensureCardAccountScope(uid) {
    if (!uid) return;
    var prevUid = '';
    try { prevUid = localStorage.getItem(LS_UID) || ''; } catch (_) {}
    if (prevUid && prevUid !== uid) {
      clearCardLocalStorage();
      saveJson(LS_CACHE, null);
      resetCardMemoryState();
    }
    try { localStorage.setItem(LS_UID, uid); } catch (_) {}
  }

  function getLocalGeminiConfig() {
    var key = '';
    var model = 'auto';
    var working = '';
    try { key = sessionStorage.getItem('ottsub_web_gemini_key') || localStorage.getItem('ottsub_web_gemini_key') || ''; } catch (_) {}
    try { model = localStorage.getItem('ottsub_web_gemini_model') || sessionStorage.getItem('ottsub_web_gemini_model') || model; } catch (_) {}
    try { working = sessionStorage.getItem('ottsub_web_gemini_working_model') || localStorage.getItem('ottsub_web_gemini_working_model') || ''; } catch (_) {}
    if (model === 'gemini-2.5-flash-lite') model = 'auto';
    return { key: String(key || '').trim(), model: String(model || 'auto'), working: String(working || '').trim() };
  }

  function isGeminiModelUnavailable(status, msg) {
    if (status === 404) return true;
    return /(no longer available|not found|not supported|deprecated|model.*unavailable)/i.test(String(msg || ''));
  }

  async function discoverWebGeminiModels(key) {
    try {
      var res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
        headers: { 'x-goog-api-key': key }
      });
      if (!res.ok) return [];
      var data = await res.json();
      var list = Array.isArray(data && data.models) ? data.models : [];
      return list.filter(function (m) {
        return m && typeof m.name === 'string' &&
          Array.isArray(m.supportedGenerationMethods) &&
          m.supportedGenerationMethods.indexOf('generateContent') !== -1 &&
          /gemini/i.test(m.name) &&
          !/embedding|imagen|veo|tts|audio|image|robotics|computer-use|vision|aqa/i.test(m.name);
      }).map(function (m) { return m.name.replace(/^models\//, ''); }).sort(function (a, b) {
        var score = function (n) {
          var s = 0;
          var ln = n.toLowerCase();
          if (ln.indexOf('flash-lite') !== -1) s += 60;
          else if (ln.indexOf('flash') !== -1) s += 45;
          var mv = /gemini-(\d+(?:\.\d+)?)/.exec(ln);
          if (mv) s += parseFloat(mv[1]) * 20;
          if (ln.indexOf('latest') !== -1) s += 15;
          if (ln.indexOf('preview') !== -1 || ln.indexOf('exp') !== -1) s -= 40;
          return s;
        };
        return score(b) - score(a);
      }).slice(0, 6);
    } catch (_) {
      return [];
    }
  }

  function renderFormattedAiText(el, rawText) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
    var lines = String(rawText || '').replace(/\r\n?/g, '\n').split('\n');
    lines.forEach(function (rawLine, lineIdx) {
      if (lineIdx > 0) el.appendChild(document.createElement('br'));
      var line = rawLine
        .replace(/^\s{0,3}#{1,6}\s+/, '')
        .replace(/^\s*[-*]\s+/, '• ')
        .replace(/`([^`\n]+)`/g, '$1');
      var parts = line.split(/(\*\*[^*\n]+?\*\*)/g);
      parts.forEach(function (seg) {
        if (!seg) return;
        if (seg.length > 4 && seg.slice(0, 2) === '**' && seg.slice(-2) === '**') {
          var st = document.createElement('strong');
          st.textContent = seg.slice(2, -2);
          el.appendChild(st);
        } else {
          el.appendChild(document.createTextNode(seg.replace(/\*\*/g, '')));
        }
      });
    });
  }

  function buildThinkingOffConfig(model) {
    return /^gemini-3/i.test(String(model || ''))
      ? { thinkingLevel: 'minimal' }
      : { thinkingBudget: 0 };
  }

  // 모든 Gemini 질문 앞에 붙이는 한국어 표현 규칙 (확장 background.js · study.js KO_OUTPUT_RULE과 같은 문구 — 함께 고칠 것)
  var KO_OUTPUT_RULE =
    'Korean wording rule: never use Korean internet hate slang or derogatory memes (e.g. 이기야, 된장녀, 김치녀, 한남충, 틀딱, 짱깨). ' +
    'Translate profanity or slang with ordinary Korean equivalents (mark a dictionary meaning with "(속어)" or "(욕설)"), ' +
    'and translate calls or interjections with plain words such as "이봐" or "저기요".\n\n';

  var webCardsSupportsThinking = true;

  async function fetchGeminiCardExplain(item, isSent) {
    var cfg = getLocalGeminiConfig();
    if (!cfg.key) throw new Error(T('로컬 API 키가 없습니다.'));
    var targetTxt = isSent ? item.sentence : item.word;
    var meanTxt = isSent ? item.translation : item.korean;
    var ctxTxt = !isSent && item.sentenceZh ? ('\n예문: ' + item.sentenceZh + (item.sentenceKo ? ' (' + item.sentenceKo + ')' : '')) : '';
    var prompt = '한국인 학습자를 위해 아래 ' + (LANG_LABELS[item.lang] || item.lang) + ' 표현을 아주 간결하게 해설해 주세요. (**이나 # 같은 마크다운 기호 없이 각 항목 1줄로 작성)\n' +
      '대상: ' + targetTxt + (item.pinyin ? ' [' + item.pinyin + ']' : '') + '\n뜻: ' + (meanTxt || '미입력') + ctxTxt +
      '\n\n형식:\n1. 핵심 의미·어감: (1문장)\n2. 문법/표현 포인트: (1문장)\n3. 짧은 활용 예문: 원문 — 한국어 해석';
    prompt = learnerAiNote() + prompt;
    var queue = [];
    if (cfg.model && cfg.model !== 'auto') queue.push(cfg.model);
    if (cfg.working && cfg.working !== 'gemini-2.5-flash-lite' && queue.indexOf(cfg.working) === -1) queue.push(cfg.working);
    ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash'].forEach(function (m) {
      if (queue.indexOf(m) === -1) queue.push(m);
    });
    var buildReqBody = function (modelName, useThinkingOff) {
      var genCfg = { maxOutputTokens: 420 };
      if (!/^gemini-3/i.test(String(modelName || ''))) {
        genCfg.temperature = 0.3;
      }
      if (useThinkingOff) genCfg.thinkingConfig = buildThinkingOffConfig(modelName);
      return JSON.stringify({
        contents: [{ parts: [{ text: KO_OUTPUT_RULE + prompt }] }],
        generationConfig: genCfg
      });
    };
    var discoveredTried = false;
    var lastDetail = T('Gemini 호출 실패');
    for (var i = 0; i < queue.length; i++) {
      var model = queue[i];
      var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      var useThinkingOff = webCardsSupportsThinking;
      var res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
        body: buildReqBody(model, useThinkingOff)
      });
      if (res.status === 400 && useThinkingOff) {
        var peekErr = '';
        try {
          var ej0 = await res.clone().json();
          if (ej0 && ej0.error && ej0.error.message) peekErr = ej0.error.message;
        } catch (_) {}
        if (!isGeminiModelUnavailable(400, peekErr)) {
          useThinkingOff = false;
          res = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
            body: buildReqBody(model, false)
          });
          if (res.ok) webCardsSupportsThinking = false;
        }
      }
      if (!res.ok) {
        var detail = 'HTTP ' + res.status;
        try {
          var ej = await res.json();
          if (ej && ej.error && ej.error.message) detail = ej.error.message;
        } catch (_) {}
        lastDetail = detail;
        if (isGeminiModelUnavailable(res.status, detail) || res.status === 503) {
          if (!discoveredTried && isGeminiModelUnavailable(res.status, detail)) {
            discoveredTried = true;
            var found = await discoverWebGeminiModels(cfg.key);
            found.forEach(function (fm) { if (queue.indexOf(fm) === -1) queue.push(fm); });
          }
          continue;
        }
        throw new Error(detail);
      }
      try {
        if (sessionStorage.getItem('ottsub_web_gemini_key')) sessionStorage.setItem('ottsub_web_gemini_working_model', model);
        else localStorage.setItem('ottsub_web_gemini_working_model', model);
      } catch (_) {}
      var data = await res.json();
      var cand = data && data.candidates && data.candidates[0];
      var parts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
      var nonThought = parts.filter(function (p) { return p && !p.thought && p.text; }).map(function (p) { return p.text; }).join('').trim();
      return nonThought || parts.map(function (p) { return p && p.text ? p.text : ''; }).join('').trim() || T('응답이 비어 있습니다.');
    }
    throw new Error(lastDetail);
  }

  function normalizeSrsRecord(rec) {
    if (!rec || typeof rec !== 'object') return null;
    return {
      r: Number(rec.r != null ? rec.r : (rec.reps || 0)),
      iv: Number(rec.iv != null ? rec.iv : (rec.intervalDays || 0)),
      e: Number(rec.e != null ? rec.e : 2.5),
      d: Number(rec.d != null ? rec.d : (rec.dueAt || 0)),
      u: Number(rec.u || 0)
    };
  }

  function mergeSrsMaps(localMap, remoteMap) {
    var out = {};
    var keys = new Set(Object.keys(localMap || {}).concat(Object.keys(remoteMap || {})));
    keys.forEach(function (k) {
      var l = normalizeSrsRecord(localMap && localMap[k]);
      var r = normalizeSrsRecord(remoteMap && remoteMap[k]);
      if (l && r) out[k] = (l.u >= r.u) ? l : r;
      else if (l || r) out[k] = l || r;
    });
    return out;
  }

  function mergeDailyRecords(localDaily, remoteDaily) {
    var l = normalizeDaily(localDaily);
    var r = normalizeDaily(remoteDaily);
    if (r.date !== l.date) return r.date >= l.date ? r : l;
    return {
      date: l.date,
      newDone: Math.max(l.newDone, r.newDone),
      reviewDone: Math.max(l.reviewDone, r.reviewDone),
      bonusNew: Math.max(l.bonusNew, r.bonusNew),
      bonusReview: Math.max(l.bonusReview, r.bonusReview),
      u: Math.max(l.u, r.u)
    };
  }

  function scheduleSettingsPush() {
    clearTimeout(state.pushTimer);
    state.pushTimer = setTimeout(pushSettingsToCloud, 1200);
  }

  function pushSettingsToCloud() {
    var A = window.OttSubAuth;
    return (A && A.withSettingsLock) ? A.withSettingsLock(pushSettingsToCloudNow) : pushSettingsToCloudNow();
  }

  async function pushSettingsToCloudNow() {
    var s = await ensureSession();
    if (!s || !s.user || !s.user.id) return false;
    var stRes = await restFetch('user_settings?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1');
    if (!stRes.ok) return false;
    var remote = (Array.isArray(stRes.data) && stRes.data[0] && stRes.data[0].settings && typeof stRes.data[0].settings === 'object')
      ? stRes.data[0].settings
      : {};
    var base = Object.assign({}, remote);
    delete base.geminiApiKey;
    delete base.deeplApiKey;

    var rp = remote.webCardsPrefs && typeof remote.webCardsPrefs === 'object' ? remote.webCardsPrefs : null;
    if (rp && (!state.prefs.updatedAt || (Number(rp.updatedAt) || 0) > (Number(state.prefs.updatedAt) || 0))) {
      state.prefs = Object.assign({}, DEFAULT_PREFS, rp);
      saveJson(LS_PREFS, state.prefs);
      syncNightToggleBtn();
      syncDirSegUi();
    }
    state.srs = mergeSrsMaps(state.srs, remote.webCardsSrs);
    state.daily = mergeDailyRecords(state.daily, remote.webCardsDaily);
    saveJson(LS_SRS, state.srs);
    saveJson(LS_DAILY, state.daily);

    base.webCardsPrefs = state.prefs;
    base.webCardsSrs = state.srs;
    base.webCardsDaily = state.daily;
    state.remoteSettingsBase = base;
    var pRes = await restFetch('user_settings?on_conflict=user_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: [{ user_id: s.user.id, settings: base, updated_at: new Date().toISOString() }]
    });
    return Boolean(pRes && pRes.ok);
  }

  // ===== SM-2 Spaced Repetition Engine =====
  function getSrsKey(id) {
    return state.prefs.studyMode === 'ko_to_word' ? (String(id) + '::rev') : String(id);
  }

  function isCardDue(item) {
    if (!item || item.mastered) return false;
    var rec = state.srs[getSrsKey(item.id)];
    if (!rec || !rec.d) return true;
    return Date.now() >= rec.d;
  }

  // 퀴즈에서 틀린 카드를 오늘 복습에 넣기: 이미 복습 일정이 있는 카드만 기한을 지금으로 당김
  // (아직 카드로 안 본 새 카드는 그대로 — 새 카드 몫으로 따로 나옴)
  function markDueToday(item) {
    if (!item || item.mastered || item.id == null) return false;
    var now = Date.now();
    var changed = false;
    [String(item.id), String(item.id) + '::rev'].forEach(function (k) {
      var rec = normalizeSrsRecord(state.srs[k]);
      if (rec && rec.d > now) {
        rec.d = now;
        rec.u = now;
        state.srs[k] = rec;
        changed = true;
      }
    });
    if (changed) {
      saveJson(LS_SRS, state.srs);
      scheduleSettingsPush();
    }
    return changed;
  }

  function isCardNew(item) {
    return !item.mastered && !state.srs[getSrsKey(item.id)];
  }

  function computeNextSrs(srsKey, rating) {
    var now = Date.now();
    var prev = normalizeSrsRecord(state.srs[srsKey]) || { r: 0, iv: 0, e: 2.5, d: 0, u: 0 };
    var ease = prev.e || 2.5;
    var iv = prev.iv || 0;
    var reps = prev.r || 0;
    var dueAt = now;
    var label = '';

    if (rating === 'again') {
      reps = 0;
      iv = 0;
      ease = Math.max(1.3, ease - 0.2);
      dueAt = now + 60000;
      label = T('1분');
    } else if (rating === 'hard') {
      if (reps === 0) {
        dueAt = now + 12 * 3600000;
        iv = 0.5;
        label = T('12시간');
      } else {
        iv = Math.max(1, Math.round(iv * 1.2));
        dueAt = now + iv * 86400000;
        label = T('{n}일', { n: iv });
      }
      ease = Math.max(1.3, ease - 0.15);
      reps += 1;
    } else if (rating === 'good') {
      reps += 1;
      iv = reps === 1 ? 1 : (reps === 2 ? 3 : Math.max(2, Math.round(iv * ease)));
      dueAt = now + iv * 86400000;
      label = T('{n}일', { n: iv });
    } else {
      reps += 1;
      ease = Math.min(3.0, ease + 0.15);
      iv = reps === 1 ? 4 : Math.max(4, Math.round(iv * ease * 1.3));
      dueAt = now + iv * 86400000;
      label = T('{n}일', { n: iv });
    }
    return { record: { r: reps, iv: iv, e: Number(ease.toFixed(2)), d: dueAt, u: now }, label: label };
  }

  function getRemainingQuota() {
    state.daily = normalizeDaily(state.daily);
    var nLim = Number(state.prefs.dailyNewLimit);
    var rLim = Number(state.prefs.dailyReviewLimit);
    var remNew = nLim > 0 ? Math.max(0, nLim + state.daily.bonusNew - state.daily.newDone) : Infinity;
    var remRev = rLim > 0 ? Math.max(0, rLim + state.daily.bonusReview - state.daily.reviewDone) : Infinity;
    return { remNew: remNew, remRev: remRev };
  }

  function getFilteredPool() {
    var list = state.source === 'sentences' ? state.sentences : state.vocab;
    var base = list.filter(function (it) {
      if (state.langFilter !== 'all' && it.lang !== state.langFilter) return false;
      if (state.showFilter !== 'all' && (it.showTitle || T('(작품 미지정)')) !== state.showFilter) return false;
      return true;
    });
    state.cappedOverflow = 0;
    if (state.scopeMode === 'new') return base.filter(isCardNew);
    if (state.scopeMode !== 'due') return base;

    var quota = getRemainingQuota();
    var dueRevs = [];
    var newCards = [];
    base.forEach(function (it) {
      if (it.mastered) return;
      var rec = state.srs[getSrsKey(it.id)];
      if (!rec) newCards.push(it);
      else if (!rec.d || Date.now() >= rec.d) dueRevs.push(it);
    });
    var takeRevs = quota.remRev === Infinity ? dueRevs : dueRevs.slice(0, quota.remRev);
    var takeNews = quota.remNew === Infinity ? newCards : newCards.slice(0, quota.remNew);
    state.cappedOverflow = (dueRevs.length - takeRevs.length) + (newCards.length - takeNews.length);
    return takeRevs.concat(takeNews);
  }

  function rebuildQueue(shuffleIt) {
    var pool = getFilteredPool().slice();
    if (shuffleIt) {
      for (var i = pool.length - 1; i > 0; i--) {
        var j = Math.floor(Math.random() * (i + 1));
        var tmp = pool[i]; pool[i] = pool[j]; pool[j] = tmp;
      }
    }
    state.queue = pool;
    state.qIndex = 0;
    state.flipped = false;
    state.hintReadingOpen = false;
    state.hintSentOpen = false;
    state.dictExpanded = false;
  }

  function renderDeckControls() {
    var list = state.source === 'sentences' ? state.sentences : state.vocab;
    state.daily = normalizeDaily(state.daily);
    var newCnt = 0, dueCnt = 0;
    var langMap = {};
    var showMap = {};
    list.forEach(function (it) {
      langMap[it.lang] = (langMap[it.lang] || 0) + 1;
      showMap[it.showTitle || T('(작품 미지정)')] = true;
      if (it.mastered) return;
      var rec = state.srs[getSrsKey(it.id)];
      if (!rec) newCnt++;
      else if (!rec.d || Date.now() >= rec.d) dueCnt++;
    });

    var quota = getRemainingQuota();
    var todayNew = quota.remNew === Infinity ? newCnt : Math.min(newCnt, quota.remNew);
    var todayRev = quota.remRev === Infinity ? dueCnt : Math.min(dueCnt, quota.remRev);
    var todayTotal = state.daily.newDone + state.daily.reviewDone;
    var nLimLbl = state.prefs.dailyNewLimit > 0 ? state.prefs.dailyNewLimit : '∞';
    var rLimLbl = state.prefs.dailyReviewLimit > 0 ? state.prefs.dailyReviewLimit : '∞';

    var pills = document.getElementById('cards-stats-pills');
    clearChildren(pills);
    [
      [T('오늘 신규 {n}', { n: todayNew }), 'is-new'],
      [T('오늘 복습 {n}', { n: todayRev }), 'is-due'],
      [T('오늘 완료 {n}', { n: todayTotal }), 'is-done'],
      [T('목표 {v}/{v2}', { v: nLimLbl, v2: rLimLbl }), '']
    ].forEach(function (p) {
      var sp = document.createElement('span');
      sp.className = 'stat-pill' + (p[1] ? ' ' + p[1] : '');
      sp.textContent = p[0];
      pills.appendChild(sp);
    });
    document.getElementById('cards-synced-label').textContent = state.lastSyncedAt ? T('동기화 {v}', { v: state.lastSyncedAt }) : '';

    var langSel = document.getElementById('deck-lang');
    var prevL = state.langFilter;
    clearChildren(langSel);
    var oAll = document.createElement('option');
    oAll.value = 'all'; oAll.textContent = T('전체 언어 ({n})', { n: list.length });
    langSel.appendChild(oAll);
    Object.keys(langMap).sort().forEach(function (k) {
      var o = document.createElement('option');
      o.value = k; o.textContent = (LANG_LABELS[k] || k) + ' (' + langMap[k] + ')';
      langSel.appendChild(o);
    });
    langSel.value = langMap[prevL] ? prevL : 'all';
    state.langFilter = langSel.value;

    var showSel = document.getElementById('deck-show');
    var prevS = state.showFilter;
    clearChildren(showSel);
    var sAll = document.createElement('option');
    sAll.value = 'all'; sAll.textContent = T('전체 작품');
    showSel.appendChild(sAll);
    Object.keys(showMap).sort().forEach(function (st) {
      var o = document.createElement('option');
      o.value = st; o.textContent = st;
      showSel.appendChild(o);
    });
    showSel.value = showMap[prevS] ? prevS : 'all';
    state.showFilter = showSel.value;

    // 모바일 상단: 자료 선택 버튼 · 언어 칩을 select 값과 맞춤
    Array.prototype.slice.call(document.querySelectorAll('#deck-src-seg .quiz-src-chip')).forEach(function (b) {
      var on = b.getAttribute('data-src') === state.source;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    syncDeckOptsSummary();
    var chips = document.getElementById('deck-lang-chips');
    if (chips) {
      clearChildren(chips);
      ['all'].concat(Object.keys(langMap).sort()).forEach(function (k) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'lang-chip' + (state.langFilter === k ? ' is-active' : '');
        chip.textContent = k === 'all' ? T('전체 ({n})', { n: list.length }) : (LANG_LABELS[k] || k) + ' (' + langMap[k] + ')';
        chip.addEventListener('click', function () {
          langSel.value = k;
          langSel.dispatchEvent(new Event('change'));
          renderDeckControls();
        });
        chips.appendChild(chip);
      });
    }
  }

  function syncNightToggleBtn() {
    if (window.OttSubTheme) {
      state.prefs.night = window.OttSubTheme.isDark();
      window.OttSubTheme.syncButtons();
    }
  }

  function syncDirSegUi() {
    var cur = state.prefs.studyMode || 'word_to_ko';
    Array.prototype.slice.call(document.querySelectorAll('#dir-seg .dir-seg-btn')).forEach(function (btn) {
      var active = btn.getAttribute('data-mode') === cur;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    });    syncDeckOptsSummary();
  }

  // 휴대폰 카드 탭: 작품 · 범위 · 학습 방향을 '학습 조건' 버튼 하나로 접음 — 버튼에는 지금 조건 요약
  function syncDeckOptsSummary() {
    var sum = document.getElementById('deck-opts-sum');
    if (!sum) return;
    var modeSel = document.getElementById('deck-mode');
    var showSel = document.getElementById('deck-show');
    var scope = { due: T('오늘 복습'), 'new': T('신규만'), all: T('전체 카드') }[modeSel ? modeSel.value : 'due'] || '';
    var dir = {
      word_to_ko: T('외국어 → 한국어'),
      context_to_ko: T('자막 문맥 → 한국어'),
      ko_to_word: T('한국어 → 외국어')
    }[state.prefs.studyMode || 'word_to_ko'] || '';
    var parts = [scope, dir];
    if (showSel && showSel.value && showSel.value !== 'all') parts.push(showSel.value);
    sum.textContent = parts.join(' · ');
  }

  // ===== Render Current Card Stage =====
  function renderCardStage() {
    var canvas = document.getElementById('card-canvas');
    var controls = document.getElementById('review-controls');
    var progress = document.getElementById('queue-progress');
    var undoBtn = document.getElementById('undo-btn');
    var masterBtn = document.getElementById('master-btn');

    undoBtn.disabled = state.undoStack.length === 0;
    clearChildren(canvas);
    clearChildren(controls);

    var theme = THEMES.find(function (th) { return th.id === state.prefs.theme; }) || THEMES[0];
    var total = state.queue.length;
    progress.textContent = total ? (Math.min(state.qIndex + 1, total) + ' / ' + total) : '0 / 0';

    if (!total || state.qIndex >= total) {
      canvas.removeAttribute('style');
      var doneBox = document.createElement('div');
      doneBox.className = 'empty-box';
      var hasItems = (state.source === 'sentences' ? state.sentences.length : state.vocab.length) > 0;
      var msgEl = document.createElement('div');
      var doneTotal = state.daily.newDone + state.daily.reviewDone;
      if (!hasItems) {
        msgEl.textContent = T('아직 저장된 항목이 없습니다. PC 확장프로그램에서 로그인 후 단어나 표현을 저장해 보세요.');
      } else if (state.scopeMode === 'due' && state.cappedOverflow > 0) {
        msgEl.textContent = T('🎉 오늘의 학습 목표를 달성했습니다! (오늘 완료 {done}장 · 남은 대기 카드 {left}장)', { done: doneTotal, left: state.cappedOverflow });
      } else if (state.scopeMode === 'due') {
        msgEl.textContent = T('🎉 오늘의 복습 큐를 모두 마쳤습니다! "전체 카드"로 전환하면 다시 볼 수 있어요.');
      } else {
        msgEl.textContent = T('조건에 맞는 카드가 없습니다.');
      }
      doneBox.appendChild(msgEl);

      if (hasItems && state.scopeMode === 'due' && state.cappedOverflow > 0) {
        var extraRow = document.createElement('div');
        extraRow.style.cssText = 'display:flex; flex-wrap:wrap; gap:8px; justify-content:center; margin-top:14px;';
        var moreBtn = document.createElement('button');
        moreBtn.type = 'button';
        moreBtn.className = 'btn btn-primary';
        moreBtn.textContent = T('+10장 더 공부하기');
        moreBtn.addEventListener('click', function () {
          state.daily = normalizeDaily(state.daily);
          state.daily.bonusNew += 10;
          state.daily.bonusReview += 10;
          state.daily.u = Date.now();
          saveJson(LS_DAILY, state.daily);
          scheduleSettingsPush();
          rebuildQueue(false);
          renderAll();
          showToast(T('오늘 학습 한도를 10장 추가했습니다'));
        });
        var setLink = document.createElement('a');
        setLink.className = 'btn';
        setLink.href = './settings.html?from=cards#study';
        setLink.textContent = T('⚙️ 학습량 설정');
        extraRow.appendChild(moreBtn);
        extraRow.appendChild(setLink);
        doneBox.appendChild(extraRow);
      }

      canvas.appendChild(doneBox);
      masterBtn.disabled = true;
      return;
    }

    var item = state.queue[state.qIndex];
    masterBtn.disabled = false;
    masterBtn.classList.toggle('is-active', Boolean(item.mastered));
    masterBtn.textContent = item.mastered ? T('✓ 외움됨') : T('✓ 외움');

    var box = document.createElement('div');
    var look = applyCanvasAndBoxTheme(canvas, box, theme, Boolean(state.prefs.night), state.prefs.cardFont);
    var scale = Number(state.prefs.fontScale) || 1;
    var isCenter = Boolean(state.prefs.centerAlign);
    var isSent = state.source === 'sentences';
    var isZh = item.lang === 'zh' || item.lang === 'zh-Hans' || item.lang === 'zh-Hant';
    var toneMode = isZh ? state.prefs.toneMode : 'off';

    // Top badges row
    var topRow = document.createElement('div');
    topRow.className = 'card-top-badges';
    if (state.prefs.showBadge && item.showTitle) {
      var badge = document.createElement('span');
      badge.className = 'ott-show-badge';
      badge.style.backgroundColor = hexToRgba(look.accent, look.surfaceDark || look.isNight ? 0.24 : 0.12);
      badge.style.color = look.accent;
      badge.textContent = '🎬 ' + item.showTitle;
      topRow.appendChild(badge);
    } else {
      var langTag = document.createElement('span');
      langTag.className = 'card-side-tag';
      langTag.style.color = look.muted;
      langTag.textContent = LANG_LABELS[item.lang] || item.lang;
      topRow.appendChild(langTag);
    }
    var sideTag = document.createElement('span');
    sideTag.className = 'card-side-tag';
    sideTag.style.color = look.muted;
    sideTag.textContent = state.flipped ? T('뒷면 · 정답') : T('앞면 · 문제');
    topRow.appendChild(sideTag);
    box.appendChild(topRow);

    var mainWrap = document.createElement('div');
    mainWrap.className = 'ott-main-row' + (isCenter ? ' is-center' : '');

    var origText = isSent ? item.sentence : item.word;
    var koText = isSent ? item.translation : item.korean;
    var exOrig = !isSent ? item.sentenceZh : '';
    var exKo = !isSent ? item.sentenceKo : '';
    var mode = state.prefs.studyMode;

    function makeWordEl() {
      var el = document.createElement('div');
      el.className = 'ott-word-line';
      el.style.fontSize = Math.round((isSent ? 20 : 28) * scale) + 'px';
      el.style.color = mode === 'ko_to_word' ? look.accent : look.text;
      if (!isSent && toneMode === 'both') appendToneWord(el, origText, item.pinyin, true);
      else el.textContent = origText;
      return el;
    }

    function makeReadingEl() {
      var el = document.createElement('div');
      el.className = 'ott-reading-line';
      el.style.fontSize = Math.round(16 * scale) + 'px';
      el.style.color = look.muted;
      appendToneReading(el, item.pinyin, toneMode !== 'off');
      return el;
    }

    function makeActionsEl() {
      var row = document.createElement('div');
      row.className = 'ott-inline-actions';
      var spk = document.createElement('button');
      spk.type = 'button';
      spk.className = 'ott-mini-btn';
      spk.appendChild(createSpeakerSvg());
      spk.appendChild(document.createTextNode(T(' 발음')));
      spk.addEventListener('click', function (e) { e.stopPropagation(); speakText(origText, item.lang); });
      row.appendChild(spk);

      if (state.prefs.dictLink && !isSent) {
        var a = document.createElement('a');
        a.className = 'ott-mini-btn';
        a.href = naverDictUrl(cleanDictQuery(origText), item.lang);
        a.target = '_blank';
        a.rel = 'noopener noreferrer';
        a.textContent = T('🌐 네이버 사전');
        a.addEventListener('click', function (e) { e.stopPropagation(); });
        row.appendChild(a);
      }
      return row;
    }

    function makeExampleBox(includeKo) {
      if (!exOrig && !(includeKo && exKo)) return null;
      var exBox = document.createElement('div');
      exBox.className = 'ott-example-box is-' + (state.prefs.exampleBox || 'card');
      if (state.prefs.exampleBox === 'quote') exBox.style.borderLeftColor = look.accent;
      if (exOrig) {
        var so = document.createElement('div');
        so.className = 'ott-sent-orig';
        so.style.fontSize = Math.round(16 * scale) + 'px';
        appendHighlightedSentence(so, exOrig, origText, state.prefs.highlightStyle);
        exBox.appendChild(so);
      }
      if (includeKo && exKo) {
        var sk = document.createElement('div');
        sk.className = 'ott-sent-ko';
        sk.style.fontSize = Math.round(14 * scale) + 'px';
        sk.style.color = look.muted;
        sk.textContent = exKo;
        exBox.appendChild(sk);
      }
      return exBox;
    }

    // Front content
    if (mode === 'ko_to_word') {
      var qKo = document.createElement('div');
      qKo.className = 'ott-ko-line';
      qKo.style.fontSize = Math.round(23 * scale) + 'px';
      qKo.textContent = koText || T('(한국어 뜻 없음)');
      mainWrap.appendChild(qKo);

      if (!state.flipped && exKo && state.prefs.frontSentence !== 'hide') {
        if (state.prefs.frontSentence === 'show' || state.hintSentOpen) {
          var hkBox = document.createElement('div');
          hkBox.className = 'ott-example-box is-' + (state.prefs.exampleBox || 'card');
          hkBox.style.fontSize = Math.round(14.5 * scale) + 'px';
          hkBox.style.color = look.muted;
          hkBox.textContent = exKo;
          mainWrap.appendChild(hkBox);
        } else {
          var hSentBtn = document.createElement('button');
          hSentBtn.type = 'button';
          hSentBtn.className = 'hint-btn';
          hSentBtn.textContent = T('💡 자막 해석 힌트 보기');
          hSentBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            state.hintSentOpen = true;
            renderCardStage();
          });
          mainWrap.appendChild(hSentBtn);
        }
      }
    } else {
      mainWrap.appendChild(makeWordEl());
      mainWrap.appendChild(makeActionsEl());

      if (item.pinyin && !state.flipped && state.prefs.frontReading !== 'hide') {
        if (state.prefs.frontReading === 'show' || state.hintReadingOpen) {
          mainWrap.appendChild(makeReadingEl());
        } else {
          var hrBtn = document.createElement('button');
          hrBtn.type = 'button';
          hrBtn.className = 'hint-btn';
          hrBtn.textContent = T('💡 발음·병음 보기');
          hrBtn.addEventListener('click', function (e) {
            e.stopPropagation();
            state.hintReadingOpen = true;
            renderCardStage();
          });
          mainWrap.appendChild(hrBtn);
        }
      }

      if (!isSent && exOrig && (mode === 'context_to_ko' || state.prefs.frontSentence !== 'hide')) {
        if (!state.flipped) {
          if (mode === 'context_to_ko' || state.prefs.frontSentence === 'show' || state.hintSentOpen) {
            var fEx = makeExampleBox(false);
            if (fEx) mainWrap.appendChild(fEx);
          } else {
            var fsBtn = document.createElement('button');
            fsBtn.type = 'button';
            fsBtn.className = 'hint-btn';
            fsBtn.textContent = T('💡 자막 예문 힌트 보기');
            fsBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              state.hintSentOpen = true;
              renderCardStage();
            });
            mainWrap.appendChild(fsBtn);
          }
        }
      }
    }

    // Back content
    if (state.flipped) {
      var divEl = document.createElement('div');
      styleDividerEl(divEl, look);
      mainWrap.appendChild(divEl);

      if (mode === 'ko_to_word') {
        mainWrap.appendChild(makeWordEl());
        if (item.pinyin) mainWrap.appendChild(makeReadingEl());
        mainWrap.appendChild(makeActionsEl());
      } else {
        if (item.pinyin) mainWrap.appendChild(makeReadingEl());
        var ansKo = document.createElement('div');
        ansKo.className = 'ott-ko-line';
        ansKo.style.fontSize = Math.round(21 * scale) + 'px';
        ansKo.style.color = look.accent;
        ansKo.textContent = koText || T('(뜻 미입력)');
        mainWrap.appendChild(ansKo);
      }

      // Dictionary definitions
      if (!isSent && !state.prefs.hideDict && Array.isArray(item.english) && item.english.length > 0) {
        var dictItems = item.english.join('; ').split(/\s*;\s*/).map(function (s) { return s.trim(); }).filter(Boolean);
        if (dictItems.length) {
          var shouldCollapse = Boolean(state.prefs.collapseDict) && dictItems.length > 2 && !state.dictExpanded;
          if (shouldCollapse) {
            var expBtn = document.createElement('button');
            expBtn.type = 'button';
            expBtn.className = 'hint-btn';
            expBtn.textContent = T('📖 사전 뜻 자세히 보기 ({n}개)', { n: dictItems.length });
            expBtn.addEventListener('click', function (e) {
              e.stopPropagation();
              state.dictExpanded = true;
              renderCardStage();
            });
            mainWrap.appendChild(expBtn);
          } else {
            var dBox = document.createElement('div');
            dBox.className = 'ott-dict-box';
            dBox.style.color = look.muted;
            dictItems.forEach(function (entry) {
              var row = document.createElement('div');
              row.className = 'ott-dict-item';
              var pm = entry.match(/^\[([^\]]{1,20})\]\s*(.*)$/);
              if (pm) {
                var pb = document.createElement('span');
                pb.className = 'ott-pos-badge';
                pb.style.backgroundColor = hexToRgba(look.accent, 0.14);
                pb.style.color = look.accent;
                pb.textContent = pm[1];
                row.appendChild(pb);
                row.appendChild(document.createTextNode(pm[2]));
              } else {
                row.textContent = (dictItems.length > 1 ? '• ' : '') + entry;
              }
              dBox.appendChild(row);
            });
            mainWrap.appendChild(dBox);
          }
        }
      }

      var backEx = makeExampleBox(true);
      if (backEx) mainWrap.appendChild(backEx);

      if (isSent && (item.episodeInfo || item.timestamp)) {
        var metaLine = document.createElement('div');
        metaLine.style.marginTop = '10px';
        metaLine.style.fontSize = '12px';
        metaLine.style.color = look.muted;
        metaLine.textContent = [item.episodeInfo, item.timestamp].filter(Boolean).join(' · ');
        mainWrap.appendChild(metaLine);
      }

      if (getLocalGeminiConfig().key) {
        var aiBoxEl = document.createElement('div');
        aiBoxEl.className = 'ott-ai-box is-hidden';
        aiBoxEl.addEventListener('click', function (e) { e.stopPropagation(); });
        var aiBtnRow = document.createElement('div');
        aiBtnRow.className = 'ott-inline-actions';
        aiBtnRow.style.marginTop = '10px';
        var aiCardBtn = document.createElement('button');
        aiCardBtn.type = 'button';
        aiCardBtn.className = 'ott-mini-btn';
        aiCardBtn.textContent = T('✨ AI 해설');
        if (state.aiCache[item.id]) {
          renderFormattedAiText(aiBoxEl, state.aiCache[item.id]);
          aiBoxEl.classList.remove('is-hidden');
          aiCardBtn.textContent = T('✨ AI 해설 접기');
        }
        aiCardBtn.addEventListener('click', async function (e) {
          e.stopPropagation();
          if (!aiBoxEl.classList.contains('is-hidden') && state.aiCache[item.id]) {
            aiBoxEl.classList.add('is-hidden');
            aiCardBtn.textContent = T('✨ AI 해설');
            return;
          }
          aiBoxEl.classList.remove('is-hidden');
          if (state.aiCache[item.id]) {
            renderFormattedAiText(aiBoxEl, state.aiCache[item.id]);
            aiCardBtn.textContent = T('✨ AI 해설 접기');
            return;
          }
          aiCardBtn.disabled = true;
          aiBoxEl.textContent = T('✨ Gemini 해설 생성 중...');
          try {
            var txt = await fetchGeminiCardExplain(item, isSent);
            state.aiCache[item.id] = txt;
            renderFormattedAiText(aiBoxEl, txt);
            aiCardBtn.textContent = T('✨ AI 해설 접기');
          } catch (err) {
            aiBoxEl.textContent = T('해설 실패: {v}', { v: (err && err.message) || T('오류') });
          } finally {
            aiCardBtn.disabled = false;
          }
        });
        aiBtnRow.appendChild(aiCardBtn);
        mainWrap.appendChild(aiBtnRow);
        mainWrap.appendChild(aiBoxEl);
      }
    }

    box.appendChild(mainWrap);
    box.addEventListener('click', function () {
      if (!state.flipped) flipCard();
    });
    canvas.appendChild(box);

    // Controls below card
    if (!state.flipped) {
      var flipBtn = document.createElement('button');
      flipBtn.type = 'button';
      flipBtn.className = 'btn btn-primary flip-big-btn';
      flipBtn.textContent = T('정답 보기 (터치 / Space)');
      flipBtn.addEventListener('click', flipCard);
      controls.appendChild(flipBtn);
    } else {
      var grid = document.createElement('div');
      grid.className = 'srs-grid';
      [
        ['again', T('다시')],
        ['hard', T('어려움')],
        ['good', T('보통')],
        ['easy', T('쉬움')]
      ].forEach(function (pair) {
        var preview = computeNextSrs(getSrsKey(item.id), pair[0]);
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'srs-btn ' + pair[0];
        var st = document.createElement('strong');
        st.textContent = pair[1];
        var sp = document.createElement('span');
        sp.textContent = preview.label;
        b.appendChild(st);
        b.appendChild(sp);
        b.addEventListener('click', function () { rateCurrentCard(pair[0]); });
        grid.appendChild(b);
      });
      controls.appendChild(grid);
    }
  }

  function flipCard() {
    if (state.flipped || !state.queue[state.qIndex]) return;
    state.flipped = true;
    renderCardStage();
    var item = state.queue[state.qIndex];
    if (state.prefs.autoTts && state.prefs.studyMode === 'ko_to_word' && item) {
      speakText(state.source === 'sentences' ? item.sentence : item.word, item.lang);
    }
  }

  function rateCurrentCard(rating) {
    var item = state.queue[state.qIndex];
    if (!item) return;

    state.daily = normalizeDaily(state.daily);
    var sk = getSrsKey(item.id);
    var wasNew = !state.srs[sk];
    state.undoStack.push({
      id: sk,
      wasNew: wasNew,
      prevSrs: state.srs[sk] ? Object.assign({}, state.srs[sk]) : null,
      prevQueue: state.queue.slice(),
      prevIndex: state.qIndex,
      prevDaily: Object.assign({}, state.daily)
    });
    if (state.undoStack.length > 20) state.undoStack.shift();

    var next = computeNextSrs(sk, rating);
    state.srs[sk] = next.record;
    saveJson(LS_SRS, state.srs);
    // 📊 학습 물결: 날짜별 카드 복습 수
    if (window.OttSubLab && typeof window.OttSubLab.recordCardReview === 'function') window.OttSubLab.recordCardReview();

    if (rating === 'again') {
      var insertAt = Math.min(state.queue.length, state.qIndex + 4);
      state.queue.splice(insertAt, 0, item);
      state.qIndex++;
    } else {
      if (wasNew) state.daily.newDone++;
      else state.daily.reviewDone++;
      state.daily.u = Date.now();
      saveJson(LS_DAILY, state.daily);
      state.qIndex++;
    }
    scheduleSettingsPush();
    state.flipped = false;
    state.hintReadingOpen = false;
    state.hintSentOpen = false;
    state.dictExpanded = false;
    renderDeckControls();
    renderCardStage();
    var nextItem = state.queue[state.qIndex];
    if (nextItem && state.prefs.autoTts && state.prefs.studyMode !== 'ko_to_word') {
      speakText(state.source === 'sentences' ? nextItem.sentence : nextItem.word, nextItem.lang);
    }
  }

  function undoLastRating() {
    var snap = state.undoStack.pop();
    if (!snap) return;
    if (snap.prevSrs) state.srs[snap.id] = snap.prevSrs;
    else delete state.srs[snap.id];
    state.queue = snap.prevQueue;
    state.qIndex = snap.prevIndex;
    if (snap.prevDaily) state.daily = snap.prevDaily;
    state.flipped = true;
    saveJson(LS_SRS, state.srs);
    saveJson(LS_DAILY, state.daily);
    scheduleSettingsPush();
    renderDeckControls();
    renderCardStage();
    showToast(T('이전 평가를 되돌렸습니다'));
  }

  async function toggleCurrentMastered() {
    var item = state.queue[state.qIndex];
    if (!item) return;
    var nextVal = !item.mastered;
    item.mastered = nextVal;
    host.saveCache();
    renderDeckControls();
    renderCardStage();
    var s = await ensureSession();
    if (!s) return;
    var table = state.source === 'sentences' ? 'sentence_items' : 'vocab_items';
    var patchBody = { mastered: nextVal, updated_at: new Date().toISOString() };
    var patchHeaders = { Prefer: 'return=representation' };
    var byRowId = Boolean(item.rowId);
    var q = byRowId
      ? (table + '?id=eq.' + encodeURIComponent(item.rowId) + '&user_id=eq.' + encodeURIComponent(s.user.id))
      : (table + '?client_id=eq.' + encodeURIComponent(item.id) + '&user_id=eq.' + encodeURIComponent(s.user.id));
    var res = await restFetch(q, { method: 'PATCH', headers: patchHeaders, body: patchBody });
    if (res.ok && byRowId && (!Array.isArray(res.data) || res.data.length === 0)) {
      res = await restFetch(
        table + '?client_id=eq.' + encodeURIComponent(item.id) + '&user_id=eq.' + encodeURIComponent(s.user.id),
        { method: 'PATCH', headers: patchHeaders, body: patchBody }
      );
    }
    var updatedCount = res.ok && Array.isArray(res.data) ? res.data.length : 0;
    if (!res.ok || updatedCount === 0) {
      item.mastered = !nextVal;
      host.saveCache();
      renderDeckControls();
      renderCardStage();
      showToast(T('외움 상태 저장 실패: {v}', { v: res.error || T('대상 항목을 찾을 수 없습니다') }));
      return;
    }
    if (res.data[0] && res.data[0].id) item.rowId = String(res.data[0].id);
    showToast(nextVal ? T('외움 상태로 변경됨 ✓') : T('복습 중으로 변경됨'));
  }

  function renderAll() {
    renderDeckControls();
    renderCardStage();
  }

  // ===== 카드 탭 이벤트 연결 =====
  window.addEventListener('ottsub-theme-change', function (e) {
    state.prefs.night = Boolean(e && e.detail && e.detail.dark);
    if (host.isActive()) renderCardStage();
  });

  document.getElementById('deck-source').addEventListener('change', function () {
    state.source = this.value;
    state.langFilter = 'all';
    state.showFilter = 'all';
    renderDeckControls();
    rebuildQueue(false);
    renderCardStage();
  });
  Array.prototype.slice.call(document.querySelectorAll('#deck-src-seg .quiz-src-chip')).forEach(function (b) {
    b.addEventListener('click', function () {
      var sel = document.getElementById('deck-source');
      if (sel.value === b.getAttribute('data-src')) return;
      sel.value = b.getAttribute('data-src');
      sel.dispatchEvent(new Event('change'));
    });
  });
  document.getElementById('deck-lang').addEventListener('change', function () {
    state.langFilter = this.value;
    rebuildQueue(false);
    renderCardStage();
  });
  document.getElementById('deck-show').addEventListener('change', function () {
    state.showFilter = this.value;
    rebuildQueue(false);
    renderCardStage();
  });
  document.getElementById('deck-mode').addEventListener('change', function () {
    state.scopeMode = this.value;
    rebuildQueue(false);
    renderCardStage();
  });
  document.getElementById('deck-show').addEventListener('change', syncDeckOptsSummary);
  document.getElementById('deck-mode').addEventListener('change', syncDeckOptsSummary);
  var deckOptsBtn = document.getElementById('deck-opts-btn');
  if (deckOptsBtn) {
    deckOptsBtn.addEventListener('click', function () {
      var tab = document.getElementById('tab-cards');
      var open = !tab.classList.contains('opts-open');
      tab.classList.toggle('opts-open', open);
      deckOptsBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  var DIR_LABELS = {
    word_to_ko: T('외국어 → 한국어 모드'),
    context_to_ko: T('자막 문맥 → 한국어 모드'),
    ko_to_word: T('한국어 → 외국어 모드 (역방향 SRS)')
  };
  Array.prototype.slice.call(document.querySelectorAll('#dir-seg .dir-seg-btn')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      var mode = btn.getAttribute('data-mode') || 'word_to_ko';
      if (state.prefs.studyMode === mode) return;
      state.prefs.studyMode = mode;
      state.prefs.updatedAt = Date.now();
      saveJson(LS_PREFS, state.prefs);
      syncDirSegUi();
      scheduleSettingsPush();
      rebuildQueue(false);
      renderAll();
      showToast(DIR_LABELS[mode] || T('학습 방향 변경됨'));
    });
  });

  document.getElementById('shuffle-btn').addEventListener('click', function () {
    rebuildQueue(true);
    renderCardStage();
    showToast(T('카드를 섞었습니다'));
  });
  document.getElementById('undo-btn').addEventListener('click', undoLastRating);
  document.getElementById('master-btn').addEventListener('click', toggleCurrentMastered);

  document.addEventListener('keydown', function (e) {
    if (!host.isActive()) return;
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName)) return;
    if (e.code === 'Space' || e.key === 'Enter') {
      if (!state.flipped) { e.preventDefault(); flipCard(); }
    } else if (state.flipped && e.key === '1') rateCurrentCard('again');
    else if (state.flipped && e.key === '2') rateCurrentCard('hard');
    else if (state.flipped && e.key === '3') rateCurrentCard('good');
    else if (state.flipped && e.key === '4') rateCurrentCard('easy');
    else if (e.key === 'r' || e.key === 'R') {
      var it = state.queue[state.qIndex];
      if (it) speakText(state.source === 'sentences' ? it.sentence : it.word, it.lang);
    } else if (e.key === 'z' || e.key === 'Z') {
      undoLastRating();
    }
  });

  // ===== study.js 연결부 =====
  var queueBuilt = false;

  // 이 기기에 저장된 카드 설정 · SRS · 일일 학습량 불러오기 (계정 범위 확인 뒤 호출)
  function loadLocal() {
    state.prefs = Object.assign({}, DEFAULT_PREFS, loadJson(LS_PREFS, {}));
    state.daily = normalizeDaily(loadJson(LS_DAILY, null));
    var storedSrs = loadJson(LS_SRS, null);
    if (!storedSrs) {
      var legacy = loadJson(LS_LEGACY_SRS, {});
      storedSrs = {};
      Object.keys(legacy || {}).forEach(function (k) {
        var n = normalizeSrsRecord(legacy[k]);
        if (n) storedSrs[k] = n;
      });
    }
    state.srs = storedSrs || {};
    state.undoStack = [];
    syncNightToggleBtn();
    syncDirSegUi();
  }

  // 단어장 · 표현 노트 배열은 study.js와 같은 객체를 공유 (외움 토글이 양쪽에 바로 반영)
  function setData(vocab, sentences, lastSyncedAt) {
    var nextVocab = Array.isArray(vocab) ? vocab : [];
    var nextSent = Array.isArray(sentences) ? sentences : [];
    // 배열 자체가 바뀌었으면(동기화·삭제 등) 다음 표시 때 큐를 다시 만듦
    if (nextVocab !== state.vocab || nextSent !== state.sentences) queueBuilt = false;
    state.vocab = nextVocab;
    state.sentences = nextSent;
    state.lastSyncedAt = lastSyncedAt || '';
  }

  // 클라우드 user_settings.settings의 카드 관련 값을 로컬과 병합 (prefs는 updatedAt, SRS는 항목별 u 기준)
  function applyRemoteSettings(remoteSettings) {
    if (!remoteSettings || typeof remoteSettings !== 'object') return;
    state.remoteSettingsBase = Object.assign({}, remoteSettings);
    if (remoteSettings.webCardsPrefs && typeof remoteSettings.webCardsPrefs === 'object') {
      var rp = remoteSettings.webCardsPrefs;
      if ((Number(rp.updatedAt) || 0) > (Number(state.prefs.updatedAt) || 0)) {
        state.prefs = Object.assign({}, DEFAULT_PREFS, rp);
        saveJson(LS_PREFS, state.prefs);
        syncNightToggleBtn();
        syncDirSegUi();
      }
    }
    if (remoteSettings.webCardsDaily && typeof remoteSettings.webCardsDaily === 'object') {
      state.daily = mergeDailyRecords(state.daily, remoteSettings.webCardsDaily);
      saveJson(LS_DAILY, state.daily);
    }
    if (remoteSettings.webCardsSrs && typeof remoteSettings.webCardsSrs === 'object') {
      state.srs = mergeSrsMaps(state.srs, remoteSettings.webCardsSrs);
      saveJson(LS_SRS, state.srs);
    }
  }

  // 동기화 직후: 복습 큐를 다시 만들고, 카드 탭을 보고 있으면 다시 그림
  function refreshQueue() {
    rebuildQueue(false);
    queueBuilt = true;
    if (host.isActive()) renderAll();
  }

  // 카드 탭으로 전환할 때 호출 (진행 중인 큐는 유지)
  function show() {
    if (!queueBuilt) {
      rebuildQueue(false);
      queueBuilt = true;
    }
    syncNightToggleBtn();
    syncDirSegUi();
    renderAll();
  }

  // 로그아웃 · 계정 전환 시 메모리 상태 초기화 (로컬 저장소 정리는 study.js 담당)
  function resetAccount() {
    clearTimeout(state.pushTimer);
    state.vocab = [];
    state.sentences = [];
    state.queue = [];
    state.qIndex = 0;
    state.aiCache = {};
    state.lastSyncedAt = '';
    resetCardMemoryState();
    queueBuilt = false;
  }

  function mount(api) {
    if (!api || typeof api !== 'object') return;
    Object.keys(host).forEach(function (k) {
      if (typeof api[k] === 'function') host[k] = api[k];
    });
  }

  window.OttSubCards = {
    mount: mount,
    loadLocal: loadLocal,
    setData: setData,
    applyRemoteSettings: applyRemoteSettings,
    refreshQueue: refreshQueue,
    show: show,
    resetAccount: resetAccount,
    pushSettings: pushSettingsToCloud,
    // study.js 목록의 "오늘 복습" 필터·숫자가 카드 탭과 같은 SRS(webCardsSrs)를 쓰도록 공개
    isDue: function (item) { return isCardDue(item); },
    markDueToday: markDueToday,
    // 📊 학습 물결(공유 study-lab.js)용: 카드 일정(마지막 복습 시각 u)과 오늘 복습 수
    getStatsInfo: function () {
      var dl = normalizeDaily(state.daily);
      return { srs: state.srs || {}, today: (Number(dl.newDone) || 0) + (Number(dl.reviewDone) || 0) };
    },
    dictUrl: function (word, lang) {
      return naverDictUrl(word, lang);
    },
    LOCAL_KEYS: [LS_PREFS, LS_SRS, LS_LEGACY_SRS, LS_DAILY, LS_UID]
  };
})();
