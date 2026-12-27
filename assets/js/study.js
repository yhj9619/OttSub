/* OttSub Pages — study.html 앱 (단어·표현 · 카드 · 퀴즈 · 통계 · 랭킹). 로그인은 assets/js/auth-core.js, 카드 엔진은 assets/js/study-cards.js */
(function () {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };
  // 저장된 언어의 번역 표 받기 — 보관본과 다르면(첫 사용 · 표 갱신) 한 번 새로고침해 맨 위 상수의 T()까지 맞춤
  if (globalThis.OttSubI18n) globalThis.OttSubI18n.init({ reloadOnMismatch: true });

  // 로그인 · 세션 · REST 호출은 공통 모듈(assets/js/auth-core.js)에 위임
  var Auth = window.OttSubAuth;
  // 카드 복습 엔진 (assets/js/study-cards.js) — 🗂️ 카드 탭
  var Cards = window.OttSubCards || null;

  var LS_CACHE = 'ottsub_web_cache';
  var LS_QUIZ_LOG = 'ottsub_quiz_activity_log_v1';
  var LS_SRS = 'ottsub_web_srs';
  var LS_PWA_DISMISSED = 'ottsub_pwa_dismissed';
  var LS_ACCOUNT_UID = 'ottsub_cards_uid';
  // 계정이 바뀌면 지우는 이 기기 전용 학습 데이터
  var ACCOUNT_SCOPED_KEYS = ['ottsub_cards_prefs', 'ottsub_cards_srs', 'ottsub_cards_daily', 'ottsub_web_srs', 'ottsub_web_cache', 'ottsub_lab_ai_report_v1', 'ottsub_lab_match_best_v1', 'ottsub_daily3_v1', 'ottsub_speed_best_v1', 'ottsub_quiz_score_v1', 'ottsub_quiz_score_dirty_v1', 'ottsub_quiz_score_uid', 'ottsub_wrong_items_v1', 'ottsub_card_days_v1', 'ottsub_badges_v1', 'ottsub_rain_best_v1', 'ottsub_chat_threads_v1', 'ottsub_chat_deleted_v1', 'ottsub_learner_levels_v1', 'ottsub_learner_levels_at_v1'];
  var VALID_TABS = ['vocab', 'sentences', 'cards', 'quiz', 'chat', 'stats', 'ranking', 'lab', 'study', 'learn'];
  var LS_STUDY_SUB = 'ottsub_study_sub_v1'; // '공부' 탭에서 마지막에 본 쪽 (quiz · cards · chat)
  var LS_LEARNER_LEVELS_AT = 'ottsub_learner_levels_at_v1'; // 언어 수준을 바꾼 시각 (Pages 설정 › 프로필 · PC와 더 최근 쪽이 이김)
  var LS_LEARNER_LEVELS = 'ottsub_learner_levels_v1'; // PC 확장 내 프로필의 언어 수준 (user_settings.learnerLevels 사본)
  var STUDY_SUBS = ['quiz', 'cards', 'chat'];

  function clearChildren(el) {
    if (!el) return;
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function createSpeakerSvg() {
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('width', '16');
    svg.setAttribute('height', '16');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('stroke-linejoin', 'round');
    svg.setAttribute('aria-hidden', 'true');
    var poly = document.createElementNS(ns, 'polygon');
    poly.setAttribute('points', '11 5 6 9 2 9 2 15 6 15 11 19 11 5');
    var p1 = document.createElementNS(ns, 'path');
    p1.setAttribute('d', 'M15.54 8.46a5 5 0 0 1 0 7.07');
    var p2 = document.createElementNS(ns, 'path');
    p2.setAttribute('d', 'M19.07 4.93a10 10 0 0 1 0 14.14');
    svg.appendChild(poly);
    svg.appendChild(p1);
    svg.appendChild(p2);
    return svg;
  }

  // 줄 아이콘 (편집 · 삭제) — 이모지 그림 대신 말하기 버튼과 같은 선 그림
  // 단어 카드의 편집 · 삭제 아이콘 — 확장 단어장 표(vocab.js ROW_ICON_SHAPES)와 같은 색 SVG (2026-12-24, 예전 회색 선 아이콘은 잘 안 보였음)
  var ROW_ICON_NAVY = '#1e2a4a';
  var ROW_ICON_SHAPES = {
    // 발음 듣기 — 편집 · 삭제와 같은 색 그림체 (2026-12-28, 혼자 회색 선이라 어색했음)
    speaker: [
      ['rect', { x: '2.5', y: '9', width: '5', height: '6', rx: '1.2', fill: ROW_ICON_NAVY }],
      ['path', { d: 'M7 9.2 12.6 4.8a0.8 0.8 0 0 1 1.3 0.6v13.2a0.8 0.8 0 0 1-1.3 0.6L7 14.8Z', fill: '#3b82f6' }],
      ['path', { d: 'M16.6 9a4.2 4.2 0 0 1 0 6', fill: 'none', stroke: '#60a5fa', 'stroke-width': '2.4', 'stroke-linecap': 'round' }],
      ['path', { d: 'M19.4 6.4a8 8 0 0 1 0 11.2', fill: 'none', stroke: '#93c5fd', 'stroke-width': '2.4', 'stroke-linecap': 'round' }]
    ],
    // 질문 — 확장 단어장 표(vocab.js ROW_ICON_SHAPES.ask)와 같은 말풍선
    ask: [
      ['path', { d: 'M7 3.5h10a4.5 4.5 0 0 1 4.5 4.5v5a4.5 4.5 0 0 1-4.5 4.5h-6.2L6 21v-3.6A4.5 4.5 0 0 1 2.5 13V8A4.5 4.5 0 0 1 7 3.5Z', fill: '#3b82f6' }],
      ['path', { d: 'M7 3.5h10a4.5 4.5 0 0 1 4.5 4.5v1H2.5V8A4.5 4.5 0 0 1 7 3.5Z', fill: '#60a5fa' }],
      ['circle', { cx: '8', cy: '11', r: '1.5', fill: '#ffffff' }],
      ['circle', { cx: '12', cy: '11', r: '1.5', fill: '#ffffff' }],
      ['circle', { cx: '16', cy: '11', r: '1.5', fill: '#ffffff' }]
    ],
    edit: [
      ['g', { transform: 'rotate(-45 12 12)' }, [
        ['path', { d: 'M1.8 12 6.8 7.8v8.4Z', fill: '#fde6bd' }],
        ['path', { d: 'M1.8 12 3.9 10.2v3.6Z', fill: ROW_ICON_NAVY }],
        ['rect', { x: '6.8', y: '7.8', width: '9.6', height: '8.4', fill: '#f59e0b' }],
        ['rect', { x: '6.8', y: '7.8', width: '9.6', height: '2.8', fill: '#fbbf24' }],
        ['rect', { x: '16.4', y: '7.8', width: '2.2', height: '8.4', fill: '#94a3b8' }],
        ['path', { d: 'M18.6 7.8h1.8a2 2 0 0 1 2 2v4.4a2 2 0 0 1-2 2h-1.8Z', fill: '#f472b6' }]
      ]]
    ],
    delete: [
      ['rect', { x: '9', y: '2.6', width: '6', height: '3', rx: '1.2', fill: ROW_ICON_NAVY }],
      ['rect', { x: '3.5', y: '5', width: '17', height: '3', rx: '1.5', fill: '#ef4444' }],
      ['path', { d: 'M5.6 9h12.8l-1.1 11.3a1.9 1.9 0 0 1-1.9 1.7H8.6a1.9 1.9 0 0 1-1.9-1.7Z', fill: '#f87171' }],
      ['rect', { x: '9', y: '11.5', width: '1.6', height: '7.5', rx: '0.8', fill: '#fecaca' }],
      ['rect', { x: '13.4', y: '11.5', width: '1.6', height: '7.5', rx: '0.8', fill: '#fecaca' }]
    ]
  };
  function appendSvgShapes(parent, shapes) {
    var ns = 'http://www.w3.org/2000/svg';
    for (var i = 0; i < shapes.length; i++) {
      var n = document.createElementNS(ns, shapes[i][0]);
      var attrs = shapes[i][1];
      for (var k in attrs) n.setAttribute(k, attrs[k]);
      if (shapes[i][2]) appendSvgShapes(n, shapes[i][2]);
      parent.appendChild(n);
    }
  }
  function createLineIcon(kind) {
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    appendSvgShapes(svg, ROW_ICON_SHAPES[kind] || ROW_ICON_SHAPES['delete']);
    return svg;
  }

  function setSpeakerButtonContent(btn, labelText) {
    clearChildren(btn);
    btn.appendChild(createSpeakerSvg());
    if (labelText) {
      var sp = document.createElement('span');
      sp.textContent = labelText;
      btn.appendChild(sp);
    }
  }

  var LANG_LABELS = {
    all: T('전체'),
    'zh-Hans': T('중국어(간체)'),
    'zh-Hant': T('중국어(번체)'),
    zh: T('중국어'),
    ja: T('일본어'),
    en: T('영어'),
    es: T('스페인어'),
    fr: T('프랑스어'),
    de: T('독일어'),
    ko: T('한국어'),
    it: T('이탈리아어'),
    pt: T('포르투갈어'),
    ru: T('러시아어'),
    vi: T('베트남어'),
    th: T('태국어'),
    id: T('인도네시아어'),
    ar: T('아랍어'),
    other: T('기타')
  };

  var TTS_LOCALE = {
    'zh-hans': 'zh-CN',
    'zh-cn': 'zh-CN',
    'zh-hant': 'zh-TW',
    'zh-tw': 'zh-TW',
    zh: 'zh-CN',
    ja: 'ja-JP',
    en: 'en-US',
    es: 'es-ES',
    fr: 'fr-FR',
    de: 'de-DE',
    it: 'it-IT',
    pt: 'pt-BR',
    ru: 'ru-RU',
    ko: 'ko-KR',
    vi: 'vi-VN',
    th: 'th-TH',
    id: 'id-ID',
    ar: 'ar-SA'
  };

  var state = {
    session: null,
    vocab: [],
    sentences: [],
    srs: {},
    activeTab: 'vocab',
    langFilter: 'all',
    showFilter: 'all',
    masteryFilter: 'all',
    search: '',
    maskOrig: false,
    maskKo: false,
    lastSyncedAt: '',
    fcIndex: 0,
    fcFlipped: false,
    fcOrder: [],
    autoplay: false,
    autoplayTimer: null,
    quizMode: 'mc',
    quizQuestions: [],
    quizIdx: 0,
    quizCorrect: 0,
    quizAnswered: 0,
    quizLoading: false,
    quizError: '',
    quizScreen: 'setup', // 모바일 퀴즈 화면: setup(선택) · play(풀기)
    quizWeakOnly: false,
    quizLogged: false,
    quizTypes: [],       // 4지선다 문제별 유형: meaning(뜻 고르기) · cloze(대사 빈칸) · listen(듣고 고르기)
    quizPreset: null,    // 오늘의 3단어처럼 미리 정한 문제 묶음 (buildQuiz가 한 번 사용)
    quizSetTag: '',      // 'daily3' 진행 중이면 동기화가 세트를 바꾸지 않게 함
    quizLog: loadJson(LS_QUIZ_LOG, []),
    aiExplainCache: {}
  };

  var authView = document.getElementById('auth-view');
  var appView = document.getElementById('app-view');
  var bottomNav = document.getElementById('bottom-nav');
  var syncBtn = document.getElementById('sync-btn');
  var signoutBtn = document.getElementById('signout-btn');
  var headerSub = document.getElementById('header-user-sub');
  var authStatus = document.getElementById('auth-status');
  var pwaBanner = document.getElementById('pwa-banner');

  function showToast(msg) {
    var el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('is-hidden');
    clearTimeout(el._t);
    el._t = setTimeout(function () { el.classList.add('is-hidden'); }, 2300);
  }

  function setAuthStatus(msg, isError) {
    if (!msg) {
      authStatus.classList.add('is-hidden');
      authStatus.textContent = '';
      return;
    }
    authStatus.textContent = msg;
    authStatus.classList.toggle('is-error', Boolean(isError));
    authStatus.classList.remove('is-hidden');
  }

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function getRememberMe() {
    return Auth.getRememberMe();
  }

  function saveCacheStore(data) {
    try { localStorage.removeItem(LS_CACHE); } catch (_) {}
    if (!data || !getRememberMe()) return;
    saveJson(LS_CACHE, data);
  }

  // 로그아웃: 세션 + 이 기기의 계정별 캐시 정리
  function clearAllAuthStorage() {
    Auth.clearAuthStorage();
    ['ottsub_cards_prefs', 'ottsub_cards_srs', 'ottsub_cards_daily', 'ottsub_web_srs', LS_CACHE, LS_ACCOUNT_UID].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (_) {}
    });
  }

  // 로그인한 계정이 이 기기의 이전 계정과 다르면 계정별 로컬 데이터를 비움
  function applyAccountScope(uid) {
    if (!uid) return;
    var prevUid = '';
    try { prevUid = localStorage.getItem(LS_ACCOUNT_UID) || ''; } catch (_) {}
    if (prevUid && prevUid !== uid) {
      ACCOUNT_SCOPED_KEYS.forEach(function (k) {
        try { localStorage.removeItem(k); } catch (_) {}
      });
      state.srs = {};
      if (Cards) Cards.resetAccount();
      if (window.OttSubStudyChat) window.OttSubStudyChat.reset();
    }
    try { localStorage.setItem(LS_ACCOUNT_UID, uid); } catch (_) {}
    if (Cards) Cards.loadLocal();
  }

  function saveJson(key, val) {
    try {
      if (val === null) localStorage.removeItem(key);
      else localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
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

  function speakText(text, lang, onEnd) {
    if (window.OttSubTts) {
      window.OttSubTts.setNotifier(showToast);
      window.OttSubTts.speak(text, getTtsLocale(lang), onEnd);
      return;
    }
    if (!text || !('speechSynthesis' in window)) {
      if (onEnd) onEnd();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      var u = new SpeechSynthesisUtterance(String(text));
      u.lang = getTtsLocale(lang);
      u.rate = 0.95;
      if (onEnd) {
        var done = false;
        var finish = function () { if (!done) { done = true; onEnd(); } };
        u.onend = finish;
        u.onerror = finish;
        setTimeout(finish, 6000);
      }
      window.speechSynthesis.speak(u);
    } catch (_) {
      if (onEnd) onEnd();
    }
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

  // 한국 인터넷 비하 은어 목록 · 모든 Gemini 질문 앞에 붙이는 한국어 표현 규칙
  // (확장 background.js KO_SLUR_RE/KO_OUTPUT_RULE · 사전 스크립트 SLUR_RE와 같은 내용 — 함께 고칠 것)
  var KO_SLUR_RE = /이기야|된장녀|된장남|김치녀|김치남|한남충|틀딱|짱깨|쪽바리|급식충|맘충|홍어족/;
  var KO_OUTPUT_RULE =
    'Korean wording rule: never use Korean internet hate slang or derogatory memes (e.g. 이기야, 된장녀, 김치녀, 한남충, 틀딱, 짱깨). ' +
    'Translate profanity or slang with ordinary Korean equivalents (mark a dictionary meaning with "(속어)" or "(욕설)"), ' +
    'and translate calls or interjections with plain words such as "이봐" or "저기요".\n\n';

  var webGeminiSupportsThinking = true;

  // Gemini 한 번 부르기 → { ok, text, truncated, model, error, rateLimit } (던지지 않음)
  // o: { prompt } 또는 { system, contents } · jsonMode · maxTokens · temperature · totalMs(전체 기다림 상한)
  // 무료 키 문제(429 한도 · 503 붐빔 · 시간 초과)는 다음 모델로 넘기고, 끝내 실패하면 rateLimit/오류를 그대로 돌려줌
  async function geminiRequest(o) {
    var cfg = getLocalGeminiConfig();
    if (o.key) cfg.key = String(o.key).trim(); // 연결 카드: 저장 전에 키 확인
    if (!cfg.key) return { ok: false, error: N_('Gemini API 키가 설정되지 않았습니다.') }; // 아래 오류 글은 chat-core explainError가 정규식으로 가리므로 번역하지 않음
    var jsonMode = Boolean(o.jsonMode);
    var queue = [];
    if (cfg.model && cfg.model !== 'auto') queue.push(cfg.model);
    if (cfg.working && cfg.working !== 'gemini-2.5-flash-lite' && queue.indexOf(cfg.working) === -1) queue.push(cfg.working);
    ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash'].forEach(function (m) {
      if (queue.indexOf(m) === -1) queue.push(m);
    });
    var buildReqBody = function (modelName, useThinkingOff) {
      var genCfg = { maxOutputTokens: o.maxTokens || (jsonMode ? 2000 : 420) };
      if (!/^gemini-3/i.test(String(modelName || ''))) {
        genCfg.temperature = typeof o.temperature === 'number' ? o.temperature : (jsonMode ? 0.45 : 0.3);
      }
      if (jsonMode) genCfg.responseMimeType = 'application/json';
      if (o.schema) { // 칸(JSON) 모양을 정해 받기 — 글로 돌려주고 읽기는 채팅(askChecked)이 함
        genCfg.responseMimeType = 'application/json';
        genCfg.responseSchema = o.schema;
      }
      if (useThinkingOff) genCfg.thinkingConfig = buildThinkingOffConfig(modelName);
      if (Array.isArray(o.contents) && o.contents.length) {
        return JSON.stringify({
          systemInstruction: { parts: [{ text: KO_OUTPUT_RULE + (o.system || '') }] },
          contents: o.contents,
          generationConfig: genCfg
        });
      }
      return JSON.stringify({
        contents: [{ parts: [{ text: KO_OUTPUT_RULE + o.prompt }] }],
        generationConfig: genCfg
      });
    };
    var startedAt = Date.now();
    var totalMs = o.totalMs > 0 ? o.totalMs : 90000;
    var leftMs = function () { return totalMs - (Date.now() - startedAt); };
    var post = async function (url, body) {
      var ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
      var timer = ctrl ? setTimeout(function () { ctrl.abort(); }, Math.max(3000, Math.min(25000, leftMs()))) : null;
      try {
        return await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': cfg.key },
          body: body,
          signal: ctrl ? ctrl.signal : undefined
        });
      } finally {
        if (timer) clearTimeout(timer);
      }
    };
    var Core = window.OttSubChatCore;
    var discoveredTried = false;
    var lastDetail = N_('Gemini 호출 실패');
    var rateLimit = null;
    // 끝까지 실패했을 때 알릴 이유: 한도 > 서버 붐빔 > 시간 초과 > 마지막 오류
    // (붐빔으로 넘어간 뒤 예비 모델이 404·400으로 끝나도 '모델 없음'이 아니라 '붐빔'을 알림)
    var busyDetail = '';
    var timeoutDetail = '';
    for (var i = 0; i < queue.length; i++) {
      if (leftMs() < 3000) {
        if (!rateLimit) lastDetail = N_('응답 시간 초과');
        break;
      }
      var model = queue[i];
      var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
      var useThinkingOff = webGeminiSupportsThinking;
      var res;
      try {
        res = await post(url, buildReqBody(model, useThinkingOff));
        if (res.status === 400 && useThinkingOff) {
          var peekErr = '';
          try {
            var ej0 = await res.clone().json();
            if (ej0 && ej0.error && ej0.error.message) peekErr = ej0.error.message;
          } catch (_) {}
          if (!isGeminiModelUnavailable(400, peekErr)) {
            useThinkingOff = false;
            res = await post(url, buildReqBody(model, false));
            if (res.ok) webGeminiSupportsThinking = false;
          }
        }
      } catch (err) {
        if (err && (err.name === 'AbortError' || /abort/i.test(String(err.message || '')))) {
          lastDetail = N_('응답 시간 초과') + ' (' + model + ')';
          timeoutDetail = lastDetail;
          continue;
        }
        return { ok: false, error: (navigator.onLine === false ? N_('인터넷 연결 없음 (offline)') : ((err && err.message) || 'network error')) };
      }
      if (!res.ok) {
        var detail = 'HTTP ' + res.status;
        var ej = null;
        try {
          ej = await res.json();
          if (ej && ej.error && ej.error.message) detail = 'HTTP ' + res.status + ': ' + ej.error.message;
        } catch (_) {}
        lastDetail = detail;
        if (res.status === 503 || res.status === 500) busyDetail = detail;
        if (res.status === 429) {
          var rl = Core && Core.rateLimitFromError ? Core.rateLimitFromError(ej) : { scope: 'minute', resetAtMs: Date.now() + 30000 };
          if (!rateLimit || rl.scope === 'daily') rateLimit = rl;
          continue;
        }
        if (isGeminiModelUnavailable(res.status, detail) || res.status === 503) {
          if (!discoveredTried && isGeminiModelUnavailable(res.status, detail)) {
            discoveredTried = true;
            var found = await discoverWebGeminiModels(cfg.key);
            found.forEach(function (fm) { if (queue.indexOf(fm) === -1) queue.push(fm); });
          }
          continue;
        }
        return { ok: false, error: detail };
      }
      try {
        if (sessionStorage.getItem('ottsub_web_gemini_key')) sessionStorage.setItem('ottsub_web_gemini_working_model', model);
        else localStorage.setItem('ottsub_web_gemini_working_model', model);
      } catch (_) {}
      var data = await res.json();
      var cand = data && data.candidates && data.candidates[0];
      var parts = cand && cand.content && cand.content.parts ? cand.content.parts : [];
      var nonThought = parts.filter(function (p) { return p && !p.thought && p.text; }).map(function (p) { return p.text; }).join('').trim();
      var text = nonThought || parts.map(function (p) { return p && p.text ? p.text : ''; }).join('').trim();
      if (!text) return { ok: false, error: N_('빈 응답을 받았습니다.') + (cand && cand.finishReason ? ' (' + cand.finishReason + ')' : '') };
      return { ok: true, text: text, model: model, truncated: Boolean(cand && cand.finishReason === 'MAX_TOKENS') };
    }
    if (rateLimit) return { ok: false, error: N_('HTTP 429 (한도 초과)'), rateLimit: rateLimit };
    return { ok: false, error: busyDetail || timeoutDetail || lastDetail };
  }

  // '내 언어'가 한국어가 아닌 학습자: 한국어 사용자용으로 쓴 해설 · 점검 · 퀴즈 지시 앞에 붙여 설명 언어를 바꿈
  // studyLang: 다룰 단어 · 문장의 언어 — 한국어면 한국어를 배운다고, 다른 언어면 그 언어를, 모르면(여러 언어) 항목의 언어를 배운다고 알림 (확장 getLearnerAiNote와 같은 글)
  function learnerAiNote(studyLang) {
    var I = globalThis.OttSubI18n;
    if (!I || !I.learnsKorean || !I.learnsKorean()) return '';
    var L = ({ en: 'English', ja: 'Japanese', 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese' })[I.lang()] || 'English';
    var sl = String(studyLang || '').trim();
    if (sl && sl !== 'auto' && !/^ko\b/i.test(sl)) {
      return 'LEARNER NOTE (overrides any language choice below): the learner\'s own language is ' + L + ' and they are learning the language of the items (' + sl + '), NOT Korean. ' +
        'Write every explanation, meaning, hint and translation in ' + L + ' (not Korean), keep the example words and sentences in their original language, and treat any instruction to answer in Korean as ' + L + '.\n\n';
    }
    if (!sl) {
      return 'LEARNER NOTE (overrides any language choice below): the learner\'s own language is ' + L + ' and they are learning the language of the items (Korean or another language). ' +
        'Write every explanation, meaning, hint and translation in ' + L + ' (not Korean), keep the example words and sentences in their original language, and treat any instruction to answer in Korean as ' + L + '.\n\n';
    }
    return 'LEARNER NOTE (overrides any language choice below): the learner\'s own language is ' + L + ' and they are learning KOREAN, so the words and sentences to explain are Korean. ' +
      'Write every explanation, meaning, hint and translation in ' + L + ' (not Korean), keep Korean examples in Korean, and treat any instruction to answer in Korean as ' + L + '.\n\n';
  }

  // 퀴즈 미리보기 예시(study.html data-learn): 한국어 사용자용은 '외국어 → 한국어'라, 한국어 학습자에게는 '한국어 → 내 언어' 예시로 바꿔 보여 줌.
  // 예시 단어 · 뜻은 그림일 뿐이라 번역 표 대신 여기 언어별로 둠(여행 · 사과 · 창문 · 약속 · 강 · 항구 · 다리).
  var LEARNER_DEMO_MEANINGS = {
    en: { trip: 'trip', apple: 'apple', window: 'window', promise: 'promise', river: 'river', harbor: 'harbor', bridge: 'bridge', tip: '💡 항구 = harbor, where ships rest' },
    ja: { trip: '旅行', apple: 'りんご', window: '窓', promise: '約束', river: '川', harbor: '港', bridge: '橋', tip: '💡 항구＝港（船が休む場所）' },
    'zh-Hans': { trip: '旅行', apple: '苹果', window: '窗户', promise: '约定', river: '河', harbor: '港口', bridge: '桥', tip: '💡 항구＝港口（船停泊的地方）' },
    'zh-Hant': { trip: '旅行', apple: '蘋果', window: '窗戶', promise: '約定', river: '河', harbor: '港口', bridge: '橋', tip: '💡 항구＝港口（船停泊的地方）' }
  };
  function applyLearnerQuizDemo() {
    var I = globalThis.OttSubI18n;
    var els = Array.prototype.slice.call(document.querySelectorAll('#quiz-preview [data-learn]'));
    if (!I || !I.learnsKorean || !I.learnsKorean()) {
      // 한국어로 돌아오면 처음 예시로
      els.forEach(function (el) {
        if (el.dataset.learnOrig == null) return;
        el.textContent = el.dataset.learnOrig;
        delete el.dataset.learnOrig;
        el.removeAttribute('lang');
      });
      return;
    }
    var m = LEARNER_DEMO_MEANINGS[I.lang()] || LEARNER_DEMO_MEANINGS.en;
    var text = {
      mcQ: '여행', mc1: m.apple, mc2: m.trip + ' ✓', mc3: m.window, mc4: m.promise,
      spQ: '사과', spM: '= ' + m.apple,
      skQ: m.trip, skSay: '“여행”',
      ma1: '사과', ma2: m.river, ma3: '강', ma4: m.apple,
      sc1: '나는', sc2: '어제', sc3: '봤어', sc4: '그걸',
      raD: '💧 ' + m.apple, ra1: '사과', ra2: '강',
      aiS: '“밤이 되자 ___는 조용했다.”', ai1: '항구 ✓', ai2: '다리', aiTip: m.tip
    };
    els.forEach(function (el) {
      var v = text[el.getAttribute('data-learn')];
      if (v == null || el.textContent === v) return;
      if (el.dataset.learnOrig == null) el.dataset.learnOrig = el.textContent;
      el.textContent = v;
      // 한국어 예시 글은 lang="ko"로 (일본어 · 중국어 화면의 글자 단위 줄바꿈 · 글꼴에서 빠지게)
      if (/[가-힣]/.test(v) && !/[A-Za-z぀-ヿ一-鿿]/.test(v.replace(/[가-힣]/g, ''))) el.setAttribute('lang', 'ko');
      else el.removeAttribute('lang');
    });
  }

  // 예전 호출 방식(글 하나 → 답 글, 실패하면 던짐) — 오류 문구는 사용자 말로 (무료 키 한도 · 붐빔 · 시간 초과)
  async function callGeminiApi(prompt, jsonMode, studyLang) {
    var r = await geminiRequest({ prompt: learnerAiNote(studyLang) + prompt, jsonMode: jsonMode });
    if (r.ok) return r.text;
    var Core = window.OttSubChatCore;
    throw new Error(Core && Core.describeError ? Core.describeError(r).line : r.error);
  }

  async function ensureSession() {
    var s = await Auth.ensureSession();
    state.session = s;
    return s;
  }

  function restFetch(path, opts) {
    return Auth.restFetch(path, opts);
  }

  // 태그: DB jsonb 배열 또는 "#회화 #명대사" 문자열 → 중복 없는 배열 (최대 20개, 각 30자)
  function parseTags(raw) {
    var list = Array.isArray(raw) ? raw : String(raw || '').split(/[\s,]+/);
    var out = [];
    list.forEach(function (t) {
      var s = String(t || '').trim().replace(/^#+/, '').slice(0, 30);
      if (s && out.indexOf(s) === -1 && out.length < 20) out.push(s);
    });
    return out;
  }

  function formatTags(tags) {
    return (Array.isArray(tags) ? tags : []).map(function (t) { return '#' + t; }).join(' ');
  }

  function mapVocabRow(r) {
    var eng = [];
    if (Array.isArray(r.english)) eng = r.english.filter(function (x) { return typeof x === 'string' && x.trim(); });
    else if (typeof r.english === 'string' && r.english.trim()) eng = [r.english.trim()];
    return {
      id: String(r.client_id || r.id),
      rowId: r.id ? String(r.id) : '',
      word: String(r.word || ''),
      lang: normalizeLangKey(r.lang),
      pinyin: String(r.pinyin || ''),
      korean: String(r.korean || ''),
      english: eng,
      sentenceZh: String(r.sentence_zh || ''),
      sentenceKo: String(r.sentence_ko || ''),
      showTitle: String(r.show_title || ''),
      platform: String(r.platform || ''),
      note: String(r.note || ''),
      tags: parseTags(r.tags),
      mastered: Boolean(r.mastered),
      savedAt: r.saved_at || ''
    };
  }

  function mapSentenceRow(r) {
    return {
      id: String(r.client_id || r.id),
      rowId: r.id ? String(r.id) : '',
      sentence: String(r.sentence || ''),
      pinyin: String(r.pinyin || ''),
      translation: String(r.translation || ''),
      showTitle: String(r.show_title || ''),
      episodeInfo: String(r.episode_info || ''),
      timestamp: String(r.timestamp_text || ''),
      sourceUrl: String(r.source_url || ''),
      platform: String(r.platform || ''),
      lang: normalizeLangKey(r.lang),
      note: String(r.note || ''),
      tags: parseTags(r.tags),
      mastered: Boolean(r.mastered),
      savedAt: r.saved_at || ''
    };
  }

  function mergeQuizLogs(a, b) {
    var map = {};
    var listA = Array.isArray(a) ? a : [];
    var listB = Array.isArray(b) ? b : [];
    listA.concat(listB).forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      var key = item.id || ((item.at || '') + '_' + (item.mode || ''));
      if (!map[key]) map[key] = item;
    });
    return Object.keys(map).map(function (k) { return map[k]; })
      .sort(function (x, y) { return String(y.at || '').localeCompare(String(x.at || '')); })
      .slice(0, 200);
  }

  function pushQuizLogToCloud() {
    return (Auth && Auth.withSettingsLock) ? Auth.withSettingsLock(pushQuizLogToCloudNow) : pushQuizLogToCloudNow();
  }

  async function pushQuizLogToCloudNow() {
    try {
      var s = await ensureSession();
      if (!s || !s.user || !s.user.id) return;
      var stRes = await restFetch('user_settings?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1');
      if (!stRes.ok) return;
      var remote = (Array.isArray(stRes.data) && stRes.data[0] && stRes.data[0].settings && typeof stRes.data[0].settings === 'object')
        ? stRes.data[0].settings
        : {};
      var base = Object.assign({}, remote);
      delete base.geminiApiKey;
      delete base.deeplApiKey;
      state.quizLog = mergeQuizLogs(state.quizLog, remote.quizActivityLog);
      saveJson(LS_QUIZ_LOG, state.quizLog);
      base.quizActivityLog = state.quizLog;
      // 배지 컬렉션 (다른 기기와 합쳐서 올림 — study-lab.js mergeBadgeState)
      if (window.OttSubLab && typeof window.OttSubLab.mergeBadgeState === 'function') {
        base.ottsubBadges = window.OttSubLab.mergeBadgeState(remote.ottsubBadges, getLabApi()).state;
      }
      await restFetch('user_settings?on_conflict=user_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: [{ user_id: s.user.id, settings: base, updated_at: new Date().toISOString() }]
      });
    } catch (_) {}
  }

  // 카드 복습·약점 극복 등으로 배지 상태가 바뀌면 잠시 모았다가 올림
  var badgePushTimer = null;
  function scheduleBadgePush() {
    if (badgePushTimer) clearTimeout(badgePushTimer);
    badgePushTimer = setTimeout(function () {
      badgePushTimer = null;
      pushQuizLogToCloud();
    }, 4000);
  }
  window.addEventListener('ottsub:badges-changed', scheduleBadgePush);

  function recordQuizLog(entry) {
    if (!entry || typeof entry !== 'object') return;
    var now = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    var day = now.getFullYear() + '-' + pad(now.getMonth() + 1) + '-' + pad(now.getDate());
    var rec = {
      id: entry.id || ('q_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6)),
      at: entry.at || now.toISOString(),
      day: entry.day || day,
      mode: entry.mode || 'mc',
      source: entry.source === 'sentences' ? 'sentences' : 'vocab',
      total: Math.max(0, Number(entry.total) || 0),
      correct: Math.max(0, Number(entry.correct) || 0),
      score: Math.max(0, Math.min(100, Math.round(Number(entry.score) || 0))),
      sec: typeof entry.sec === 'number' ? entry.sec : undefined,
      points: typeof entry.points === 'number' ? entry.points : undefined
    };
    state.quizLog = mergeQuizLogs([rec], state.quizLog);
    saveJson(LS_QUIZ_LOG, state.quizLog);
    // 새 배지 확인 (알림 표시) — 바로 아래에서 클라우드에 올리므로 따로 알리지 않음
    if (window.OttSubLab && typeof window.OttSubLab.checkBadges === 'function') {
      try { window.OttSubLab.checkBadges(getLabApi(), { noNotify: true }); } catch (_) {}
    }
    pushQuizLogToCloud();
    if (typeof syncTodayRankingStats === 'function') syncTodayRankingStats();
  }

  // Supabase는 요청 한 번에 최대 1,000행만 주므로 빈 페이지가 나올 때까지 이어서 읽음 (1,000개 넘는 단어장 잘림 방지)
  async function fetchAllRows(basePath) {
    var PAGE = 1000;
    var all = [];
    var offset = 0;
    for (var guard = 0; guard < 200; guard++) {
      var res = await restFetch(basePath + '&limit=' + PAGE + '&offset=' + offset);
      if (!res.ok) return res;
      var rows = Array.isArray(res.data) ? res.data : [];
      if (rows.length === 0) break;
      for (var i = 0; i < rows.length; i++) all.push(rows[i]);
      offset += rows.length;
    }
    return { ok: true, data: all };
  }

  // ── 퀴즈 점수 클라우드 동기화 (테이블 quiz_item_scores · rpc/upsert_my_quiz_scores, schema.sql) ──
  // 점수 계산·보관은 공유 study-lab.js, 여기선 올리기/받기만. 서버에 테이블이 없으면(SQL 미실행, 404)
  // 이번 실행 동안 시도를 멈추고 기기 안에서만 씀.
  var quizScoreSyncOff = false;
  var quizScorePushTimer = null;
  var quizScoreSyncing = false;

  async function syncQuizScores(pull) {
    var L = window.OttSubLab;
    if (quizScoreSyncOff || quizScoreSyncing || !L || typeof L.getDirtyScoreRows !== 'function') return false;
    quizScoreSyncing = true;
    try {
      var s = await ensureSession();
      if (!s || !s.user || !s.user.id) return false;
      L.setScoreOwner(s.user.id);
      for (var i = 0; i < 20; i++) {
        var rows = L.getDirtyScoreRows(500);
        if (!rows.length) break;
        var res = await restFetch('rpc/upsert_my_quiz_scores', { method: 'POST', body: { p_rows: rows } });
        if (!res.ok) {
          if (res.status === 404) quizScoreSyncOff = true;
          return false;
        }
        L.markScoresSynced(rows);
      }
      if (pull) {
        var got = await fetchAllRows('quiz_item_scores?select=item_key,score,seen_at&order=item_key.asc');
        if (!got.ok) {
          if (got.status === 404) quizScoreSyncOff = true;
          return false;
        }
        L.mergeRemoteScores(got.data);
      }
      return true;
    } catch (_) {
      return false;
    } finally {
      quizScoreSyncing = false;
    }
  }

  // 퀴즈를 풀면 5초 모아서 올림, 앱을 내리거나 닫을 때도 올림
  window.addEventListener('ottsub:quiz-score-changed', function () {
    clearTimeout(quizScorePushTimer);
    quizScorePushTimer = setTimeout(function () { syncQuizScores(false); }, 5000);
  });
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden' && state.session) {
      clearTimeout(quizScorePushTimer);
      syncQuizScores(false);
    }
  });

  async function syncFromCloud(quiet) {
    syncBtn.disabled = true;
    syncBtn.textContent = T('동기화 중...');
    try {
      var s = await ensureSession();
      var reqs = [
        fetchAllRows('vocab_items?select=*&order=saved_at.desc,id.asc'),
        fetchAllRows('sentence_items?select=*&order=saved_at.desc,id.asc')
      ];
      if (s && s.user && s.user.id) {
        reqs.push(restFetch('user_settings?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1'));
      }
      var results = await Promise.all(reqs);
      var vRes = results[0];
      var sRes = results[1];
      var stRes = results[2];
      if (!vRes.ok || !sRes.ok) {
        if (!quiet) showToast((vRes.error || sRes.error || T('동기화 실패')));
        return false;
      }
      state.vocab = (Array.isArray(vRes.data) ? vRes.data : []).map(mapVocabRow);
      state.sentences = (Array.isArray(sRes.data) ? sRes.data : []).map(mapSentenceRow);
      if (stRes && stRes.ok && Array.isArray(stRes.data) && stRes.data[0] && stRes.data[0].settings) {
        var remoteLog = stRes.data[0].settings.quizActivityLog;
        if (Array.isArray(remoteLog)) {
          state.quizLog = mergeQuizLogs(state.quizLog, remoteLog);
          saveJson(LS_QUIZ_LOG, state.quizLog);
        }
        // 배지: 다른 기기 기록 합치기 (이 기기에 더 많은 게 있으면 올림)
        if (window.OttSubLab && typeof window.OttSubLab.mergeBadgeState === 'function') {
          try {
            if (window.OttSubLab.mergeBadgeState(stRes.data[0].settings.ottsubBadges, getLabApi()).changed) scheduleBadgePush();
          } catch (_) {}
        }
        // 카드 설정 · SRS · 일일 학습량 병합
        if (Cards) Cards.applyRemoteSettings(stRes.data[0].settings);
        // 언어 수준 (PC 확장 › 내 프로필) → AI 대화 시작 카드 · 대화 규칙
        // 이 기기(설정 › 프로필)에서 더 최근에 바꿨으면 덮어쓰지 않음 — 올리기는 settings.js가 함
        var remoteLevels = stRes.data[0].settings.learnerLevels;
        var remoteLvAt = Number(stRes.data[0].settings.learnerLevelsAt) || 0;
        if (Array.isArray(remoteLevels) && remoteLvAt >= (Number(loadJson(LS_LEARNER_LEVELS_AT, 0)) || 0)) {
          saveJson(LS_LEARNER_LEVELS, remoteLevels.filter(function (x) { return x && typeof x.lang === 'string'; }).slice(0, 20));
          saveJson(LS_LEARNER_LEVELS_AT, remoteLvAt);
        }
      }
      state.lastSyncedAt = new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' });
      saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
      if (Cards) {
        Cards.setData(state.vocab, state.sentences, state.lastSyncedAt);
        Cards.refreshQueue();
      }
      // 퀴즈 점수: 이 기기 기록 올리고 다른 기기 기록 받기 (실패해도 단어 동기화는 성공으로)
      await syncQuizScores(true);
      if (!quiet) showToast(T('클라우드 동기화 완료'));
      renderAll();
      if (typeof syncTodayRankingStats === 'function') syncTodayRankingStats();
      return true;
    } finally {
      syncBtn.disabled = false;
      syncBtn.textContent = T('동기화');
    }
  }

  function isSrsDue(id, mastered) {
    if (mastered) return false;
    // 카드 탭 SRS(webCardsSrs)를 기준으로 판정 — 예전 ottsub_web_srs는 더 이상 기록되지 않음
    if (Cards && typeof Cards.isDue === 'function') return Cards.isDue({ id: id, mastered: mastered });
    var rec = state.srs[id];
    if (!rec || !rec.dueAt) return true;
    return Date.now() >= rec.dueAt;
  }

  function recordSrs(id, rating) {
    var now = Date.now();
    var prev = state.srs[id] || { reps: 0, intervalDays: 0 };
    var nextDays = 0;
    var nextReps = prev.reps || 0;
    if (rating === 'again') {
      nextReps = 0;
      nextDays = 0;
    } else if (rating === 'good') {
      nextReps += 1;
      nextDays = nextReps === 1 ? 1 : (nextReps === 2 ? 3 : Math.round((prev.intervalDays || 3) * 2.2));
    } else {
      nextReps += 2;
      nextDays = Math.max(4, Math.round((prev.intervalDays || 2) * 3));
    }
    state.srs[id] = {
      reps: nextReps,
      intervalDays: nextDays,
      dueAt: nextDays > 0 ? now + nextDays * 86400000 : now + 60000
    };
    saveJson(LS_SRS, state.srs);
  }

  function getActiveList(kind) {
    var resolved = kind;
    if (!resolved) {
      if (state.activeTab === 'sentences') resolved = 'sentences';
      else if (state.activeTab === 'quiz') resolved = document.getElementById('quiz-source').value;
      else resolved = 'vocab';
    }
    return resolved === 'sentences' ? state.sentences : state.vocab;
  }

  function getFilteredItems(kind) {
    var items = getActiveList(kind);
    var q = state.search.trim().toLowerCase();
    return items.filter(function (it) {
      if (state.langFilter !== 'all' && it.lang !== state.langFilter) return false;
      if (state.showFilter !== 'all' && (it.showTitle || T('(작품 미지정)')) !== state.showFilter) return false;
      if (state.masteryFilter === 'mastered' && !it.mastered) return false;
      if (state.masteryFilter === 'learning' && it.mastered) return false;
      if (state.masteryFilter === 'due' && !isSrsDue(it.id, it.mastered)) return false;
      if (q) {
        var blob = [
          it.word, it.pinyin, it.korean, it.sentenceZh, it.sentenceKo,
          it.sentence, it.translation, it.showTitle, it.episodeInfo
        ].join(' ').toLowerCase();
        if (blob.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  // 목록 전환 버튼: 아이콘 이미지는 두고 글자(.seg-lbl)만 바꿈 — 예전 HTML이 캐시에 남아 있으면 이모지 글자로
  function setSegLabel(btn, fallback, label) {
    if (!btn) return;
    var lbl = btn.querySelector('.seg-lbl');
    if (lbl) lbl.textContent = label;
    else btn.textContent = fallback;
  }

  function renderStatsAndFilters() {
    var statsPills = document.getElementById('stats-pills');
    clearChildren(statsPills);
    var vDue = state.vocab.filter(function (x) { return isSrsDue(x.id, x.mastered); }).length;
    var vDone = state.vocab.filter(function (x) { return x.mastered; }).length;
    var sCount = state.sentences.length;

    [
      [T('단어 {n}', { n: state.vocab.length }), ''],
      [T('오늘 복습 {n}', { n: vDue }), 'due'],
      [T('외움 {n}', { n: vDone }), 'done'],
      [T('표현 {n}', { n: sCount }), '']
    ].forEach(function (pair) {
      var sp = document.createElement('span');
      sp.className = 'stat-pill' + (pair[1] ? ' ' + pair[1] : '');
      sp.textContent = pair[0];
      statsPills.appendChild(sp);
    });

    document.getElementById('last-synced-label').textContent = state.lastSyncedAt ? T('동기화 {v}', { v: state.lastSyncedAt }) : '';

    var segVocab = document.getElementById('seg-vocab-btn');
    var segSent = document.getElementById('seg-sent-btn');
    setSegLabel(segVocab, T('📖 단어장 ({n})', { n: state.vocab.length }), T('단어장 ({n})', { n: state.vocab.length }));
    setSegLabel(segSent, T('💬 표현 노트 ({n})', { n: sCount }), T('표현 노트 ({n})', { n: sCount }));

    // Language chips from current list
    var list = getActiveList();
    var langCounts = { all: list.length };
    var showSet = {};
    list.forEach(function (it) {
      langCounts[it.lang] = (langCounts[it.lang] || 0) + 1;
      var st = it.showTitle || T('(작품 미지정)');
      showSet[st] = true;
    });

    var chipsWrap = document.getElementById('lang-chips');
    clearChildren(chipsWrap);
    var keys = ['all'].concat(Object.keys(langCounts).filter(function (k) { return k !== 'all'; }));
    if (!langCounts[state.langFilter]) state.langFilter = 'all';
    keys.forEach(function (k) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lang-chip' + (state.langFilter === k ? ' is-active' : '');
      b.textContent = (LANG_LABELS[k] || k) + ' (' + (langCounts[k] || 0) + ')';
      b.addEventListener('click', function () {
        state.langFilter = k;
        renderAll();
      });
      chipsWrap.appendChild(b);
    });

    var showSel = document.getElementById('show-filter');
    var prevShow = state.showFilter;
    clearChildren(showSel);
    var allOpt = document.createElement('option');
    allOpt.value = 'all';
    allOpt.textContent = T('전체 작품');
    showSel.appendChild(allOpt);
    Object.keys(showSet).sort().forEach(function (st) {
      var o = document.createElement('option');
      o.value = st;
      o.textContent = st;
      showSel.appendChild(o);
    });
    showSel.value = showSet[prevShow] ? prevShow : 'all';
    state.showFilter = showSel.value;

    var hasFilter = state.langFilter !== 'all' || state.showFilter !== 'all' || state.masteryFilter !== 'all' || state.search.trim() !== '';
    document.getElementById('reset-filter-btn').classList.toggle('is-hidden', !hasFilter);
    document.getElementById('mask-orig-btn').classList.toggle('is-active', state.maskOrig);
    document.getElementById('mask-ko-btn').classList.toggle('is-active', state.maskKo);
    // 휴대폰 목록: 작품 · 상태 · 가리기를 '필터' 버튼으로 접음 — 켜 둔 거르기 수를 버튼에 표시
    var nOn = (state.showFilter !== 'all' ? 1 : 0) + (state.masteryFilter !== 'all' ? 1 : 0) + (state.maskOrig ? 1 : 0) + (state.maskKo ? 1 : 0);
    var badge = document.getElementById('filter-badge');
    if (badge) { badge.textContent = nOn ? String(nOn) : ''; badge.classList.toggle('is-hidden', !nOn); }
  }

  async function toggleMastered(kind, item) {
    var nextVal = !item.mastered;
    item.mastered = nextVal;
    saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
    renderAll(true);
    var s = await ensureSession();
    if (!s) return;
    var table = kind === 'sentences' ? 'sentence_items' : 'vocab_items';
    var patchBody = { mastered: nextVal, updated_at: new Date().toISOString() };
    var patchHeaders = { Prefer: 'return=representation' };
    var byRowId = Boolean(item.rowId);
    var query = byRowId
      ? (table + '?id=eq.' + encodeURIComponent(item.rowId) + '&user_id=eq.' + encodeURIComponent(s.user.id))
      : (table + '?client_id=eq.' + encodeURIComponent(item.id) + '&user_id=eq.' + encodeURIComponent(s.user.id));
    var res = await restFetch(query, { method: 'PATCH', headers: patchHeaders, body: patchBody });
    if (res.ok && byRowId && (!Array.isArray(res.data) || res.data.length === 0)) {
      res = await restFetch(
        table + '?client_id=eq.' + encodeURIComponent(item.id) + '&user_id=eq.' + encodeURIComponent(s.user.id),
        { method: 'PATCH', headers: patchHeaders, body: patchBody }
      );
    }
    var updatedCount = res.ok && Array.isArray(res.data) ? res.data.length : 0;
    if (!res.ok || updatedCount === 0) {
      item.mastered = !nextVal;
      saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
      renderAll(true);
      showToast(T('외움 상태 저장 실패: {v}', { v: res.error || T('대상 항목을 찾을 수 없습니다') }));
      return;
    }
    if (res.data[0] && res.data[0].id) item.rowId = String(res.data[0].id);
    showToast(nextVal ? T('외움으로 표시했어요') : T('외움 표시를 해제했어요'));
  }

  // ===== ✏️ 항목 편집 (모달에서 여러 칸을 한 번에 저장) =====
  var EDIT_FIELDS = {
    vocab: [
      { key: 'word', col: 'word', label: T('단어 (원문)'), required: true, max: 200 },
      { key: 'pinyin', col: 'pinyin', label: T('발음 · 병음'), max: 300 },
      { key: 'korean', col: 'korean', label: T('한국어 뜻'), max: 2000, multiline: true },
      { key: 'english', col: 'english', label: T('사전 뜻 (한 줄에 하나)'), max: 4000, multiline: true, list: true, placeholder: T('비워 두면 사전 뜻을 지웁니다') },
      { key: 'sentenceZh', col: 'sentence_zh', label: T('예문 (원문)'), max: 2000, multiline: true },
      { key: 'sentenceKo', col: 'sentence_ko', label: T('예문 (번역)'), max: 2000, multiline: true },
      { key: 'showTitle', col: 'show_title', label: T('작품명'), max: 200 },
      { key: 'tags', col: 'tags', label: T('태그'), max: 400, placeholder: T('#회화 #명대사') },
      { key: 'note', col: 'note', label: T('메모'), max: 2000, multiline: true }
    ],
    sentences: [
      { key: 'sentence', col: 'sentence', label: T('문장 (원문)'), required: true, max: 1000, multiline: true },
      { key: 'pinyin', col: 'pinyin', label: T('발음 · 병음'), max: 1000, multiline: true },
      { key: 'translation', col: 'translation', label: T('번역'), max: 2000, multiline: true },
      { key: 'showTitle', col: 'show_title', label: T('작품명'), max: 200 },
      { key: 'episodeInfo', col: 'episode_info', label: T('회차'), max: 100, placeholder: T('예: S1 E3') },
      { key: 'tags', col: 'tags', label: T('태그'), max: 400, placeholder: T('#회화 #명대사') },
      { key: 'note', col: 'note', label: T('메모'), max: 2000, multiline: true }
    ]
  };

  // 사전 뜻(english 배열) ↔ 편집 칸: 한 줄에 뜻 하나
  function formatEditList(arr) {
    if (Array.isArray(arr)) return arr.filter(function (x) { return typeof x === 'string' && x.trim(); }).join('\n');
    return typeof arr === 'string' ? arr.trim() : '';
  }
  function parseEditList(raw) {
    return String(raw || '').split(/\r?\n/).map(function (x) { return x.trim().slice(0, 300); }).filter(Boolean).slice(0, 12);
  }

  // rowId로 먼저, 못 찾으면 client_id로 다시 PATCH
  async function patchItemRow(kind, item, body) {
    var s = await ensureSession();
    if (!s) return { ok: false, error: T('로그인이 필요합니다.') };
    var table = kind === 'sentences' ? 'sentence_items' : 'vocab_items';
    var patchHeaders = { Prefer: 'return=representation' };
    var uidPart = '&user_id=eq.' + encodeURIComponent(s.user.id);
    var byRowId = Boolean(item.rowId);
    var query = byRowId
      ? (table + '?id=eq.' + encodeURIComponent(item.rowId) + uidPart)
      : (table + '?client_id=eq.' + encodeURIComponent(item.id) + uidPart);
    var res = await restFetch(query, { method: 'PATCH', headers: patchHeaders, body: body });
    if (res.ok && byRowId && (!Array.isArray(res.data) || res.data.length === 0)) {
      res = await restFetch(table + '?client_id=eq.' + encodeURIComponent(item.id) + uidPart,
        { method: 'PATCH', headers: patchHeaders, body: body });
    }
    if (res.ok && (!Array.isArray(res.data) || res.data.length === 0)) {
      return { ok: false, error: T('대상 항목을 찾을 수 없습니다') };
    }
    if (res.ok && res.data[0] && res.data[0].id) item.rowId = String(res.data[0].id);
    return res;
  }

  function isMissingNoteTagsColumn(res) {
    return Boolean(res && !res.ok && /(note|tags)/i.test(res.error || '') && /column|schema/i.test(res.error || ''));
  }

  function findDuplicate(kind, item, nextMain) {
    var key = String(nextMain || '').trim().toLowerCase();
    var list = kind === 'sentences' ? state.sentences : state.vocab;
    var mainKey = kind === 'sentences' ? 'sentence' : 'word';
    for (var i = 0; i < list.length; i++) {
      var x = list[i];
      if (x === item || x.id === item.id) continue;
      if (x.lang === item.lang && String(x[mainKey] || '').trim().toLowerCase() === key) return x;
    }
    return null;
  }

  async function saveItemEdit(kind, item, next) {
    var fields = EDIT_FIELDS[kind];
    var prev = {};
    var body = {};
    var changed = false;
    fields.forEach(function (f) {
      prev[f.key] = Array.isArray(item[f.key]) ? item[f.key].slice() : item[f.key];
      var a = f.key === 'tags' ? formatTags(item.tags) : f.list ? JSON.stringify(parseEditList(formatEditList(item[f.key]))) : String(item[f.key] || '');
      var b = f.key === 'tags' ? formatTags(next.tags) : f.list ? JSON.stringify(next[f.key]) : String(next[f.key] || '');
      if (a !== b) {
        changed = true;
        body[f.col] = f.key === 'tags' ? next.tags : next[f.key];
      }
    });
    if (!changed) return;
    // 단어 원문이 바뀌면 간체/번체 칸도 같은 값으로 맞춤 (PC 동기화에서 옛 표기가 남지 않도록)
    if (kind === 'vocab' && body.word !== undefined) {
      body.simplified = next.word;
      body.traditional = next.word;
    }
    body.updated_at = new Date().toISOString();

    fields.forEach(function (f) { item[f.key] = next[f.key]; });
    saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
    renderAll(true);

    var res = await patchItemRow(kind, item, body);
    if (isMissingNoteTagsColumn(res)) {
      // DB에 note/tags 칸이 아직 없음(schema.sql 미실행) → 나머지 칸만 저장
      var bodyNoNT = Object.assign({}, body);
      delete bodyNoNT.note;
      delete bodyNoNT.tags;
      var onlyNT = Object.keys(bodyNoNT).filter(function (k) { return k !== 'updated_at'; }).length === 0;
      if (!onlyNT) res = await patchItemRow(kind, item, bodyNoNT);
      if (onlyNT || res.ok) {
        item.note = prev.note;
        item.tags = prev.tags;
        saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
        renderAll(true);
        showToast(onlyNT ? T('태그·메모는 아직 저장할 수 없습니다 (DB 업데이트 필요)') : T('저장됨 · 태그·메모는 DB 업데이트 후 저장할 수 있습니다'));
        return;
      }
    }
    if (res.ok) {
      showToast(T('수정 내용이 클라우드에 저장됨'));
      return;
    }
    fields.forEach(function (f) { item[f.key] = prev[f.key]; });
    saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
    renderAll(true);
    showToast(T('수정 저장 실패: {v}', { v: res.error || T('알 수 없는 오류') }));
  }

  // ===== 편집 창 도구: 📖 사전 · ✨ AI 점검(제안만 — 적용은 사용자가 칸별로) =====
  // ※ 프롬프트·제안 정리 규칙은 PC background.js의 AI_REVIEW_ITEM과 같게 유지
  var editSessionSeq = 0;
  var AI_REVIEW_FIELDS = {
    vocab: ['word', 'pinyin', 'korean', 'sentenceKo'],
    sentences: ['sentence', 'pinyin', 'translation']
  };

  function buildAiReviewPrompt(kind, lang, fields) {
    var isSentence = kind === 'sentences';
    var guide = isSentence
      ? '- sentence: fix only obvious typos or wrong characters; keep wording and script variant.\n' +
        '- pinyin: reading of the sentence (Chinese → Hanyu Pinyin with tone marks, words separated by spaces; Japanese → hiragana). Other languages: leave it.\n' +
        '- translation: natural Korean translation of the sentence.\n'
      : '- word: fix only an obvious typo or wrong character; keep the same script variant (simplified/traditional).\n' +
        '- pinyin: reading of the word (Chinese → Hanyu Pinyin with tone marks; Japanese → hiragana). Other languages: leave it.\n' +
        '- korean: concise standard Korean dictionary meaning(s) of the word (1-6 words, comma-separated senses allowed); use sentenceZh only to pick the right sense.\n' +
        '- sentenceKo: natural Korean translation of sentenceZh (only if sentenceZh is not empty).\n';
    return 'You are a careful bilingual dictionary editor reviewing a Korean learner\'s saved ' +
      (isSentence ? 'sentence/expression' : 'vocabulary word') + '.\n' +
      'Language code: ' + (lang || 'auto') + '\n' +
      'Current fields JSON: ' + JSON.stringify(fields) + '\n' +
      'Check only these fields:\n' + guide +
      'Rules:\n' +
      '1. Suggest a change ONLY when the current value is wrong, clearly unnatural, or empty and you are confident. If it is acceptable, do not include it.\n' +
      '2. Never change the meaning of the original text and never invent context.\n' +
      '3. "reason": one short Korean sentence explaining why.\n' +
      'Return ONLY valid JSON: {"summary": "one short Korean sentence with the overall verdict", "suggestions": [{"field": "korean", "value": "...", "reason": "..."}]}';
  }

  function parseAiJson(text) {
    var t = String(text || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '');
    try { return JSON.parse(t); } catch (_) {}
    var m = t.match(/\{[\s\S]*\}/);
    if (m) { try { return JSON.parse(m[0]); } catch (_) {} }
    return null;
  }

  // 허용된 칸만, 빈 값·현재 값과 같은 제안은 버림, 칸당 1개
  function cleanAiSuggestions(kind, raw, current) {
    var allowed = AI_REVIEW_FIELDS[kind] || [];
    var out = [];
    var seen = {};
    (Array.isArray(raw) ? raw : []).forEach(function (s) {
      if (!s || typeof s !== 'object') return;
      var field = String(s.field || '');
      var value = String(s.value == null ? '' : s.value).trim().slice(0, 2000);
      if (allowed.indexOf(field) === -1 || seen[field] || !value) return;
      if (value === String(current[field] || '').trim()) return;
      if (KO_SLUR_RE.test(value)) return;
      seen[field] = true;
      out.push({ field: field, value: value, reason: String(s.reason || '').trim().slice(0, 200) });
    });
    return out;
  }

  function buildEditTools(kind, item, fields, inputs, isAlive) {
    var mainKey = fields[0].key;
    var labels = {};
    fields.forEach(function (f) { labels[f.key] = f.label; });

    var wrap = document.createElement('div');
    wrap.className = 'edit-tools';
    var row = document.createElement('div');
    row.className = 'edit-tools-row';

    var dict = document.createElement('a');
    dict.className = 'btn btn-sm';
    dict.target = '_blank';
    dict.rel = 'noopener noreferrer';
    dict.textContent = T('📖 사전 ↗');
    dict.title = kind === 'sentences' ? T('원문 일부를 길게 눌러 선택하면 그 부분만 찾습니다') : T('입력 중인 원문으로 네이버 사전 열기');
    dict.href = '#';
    dict.addEventListener('click', function (e) {
      var el = inputs[mainKey];
      var v = String(el.value || '');
      var s = typeof el.selectionStart === 'number' ? v.slice(el.selectionStart, el.selectionEnd).trim() : '';
      var q = s || v.trim();
      if (!q) { e.preventDefault(); showToast(T('원문을 먼저 입력하세요')); return; }
      var url = Cards && typeof Cards.dictUrl === 'function'
        ? Cards.dictUrl(q, item.lang)
        : 'https://dict.naver.com/search.dict?query=' + encodeURIComponent(q);
      if (url) dict.href = url;
      else e.preventDefault();
    });
    // 이 언어에 맞는 사전이 없으면 버튼을 숨김
    if (Cards && typeof Cards.dictUrl === 'function' && !Cards.dictUrl('a', item.lang)) dict.style.display = 'none';

    var aiBtn = document.createElement('button');
    aiBtn.type = 'button';
    aiBtn.className = 'btn btn-sm';
    aiBtn.textContent = T('✨ AI로 점검');
    aiBtn.title = T('Gemini가 고칠 점을 제안합니다. 적용은 칸마다 직접 고릅니다.');

    row.appendChild(dict);
    row.appendChild(aiBtn);
    wrap.appendChild(row);

    var box = document.createElement('div');
    box.className = 'ai-review is-hidden';
    box.setAttribute('aria-live', 'polite');
    wrap.appendChild(box);

    function boxMessage(text, linkHref, linkText) {
      clearChildren(box);
      box.classList.remove('is-hidden');
      var p = document.createElement('p');
      p.className = 'ai-review-msg';
      p.textContent = text;
      if (linkHref) {
        p.appendChild(document.createTextNode(' '));
        var a = document.createElement('a');
        a.href = linkHref;
        a.textContent = linkText;
        p.appendChild(a);
      }
      box.appendChild(p);
    }

    function renderSuggestions(summary, list) {
      clearChildren(box);
      box.classList.remove('is-hidden');
      var head = document.createElement('div');
      head.className = 'ai-review-head';
      var title = document.createElement('strong');
      title.textContent = list.length ? T('✨ AI 제안 {n}개', { n: list.length }) : T('✨ 고칠 점을 찾지 못했습니다');
      head.appendChild(title);
      var applyAll = null;
      if (list.length > 1) {
        applyAll = document.createElement('button');
        applyAll.type = 'button';
        applyAll.className = 'btn btn-sm';
        applyAll.textContent = T('모두 적용');
        head.appendChild(applyAll);
      }
      box.appendChild(head);
      if (summary) {
        var sm = document.createElement('p');
        sm.className = 'ai-review-msg';
        sm.textContent = summary;
        box.appendChild(sm);
      }
      var toggles = [];
      list.forEach(function (sg) {
        var card = document.createElement('div');
        card.className = 'ai-sug';
        var top = document.createElement('div');
        top.className = 'ai-sug-top';
        var name = document.createElement('span');
        name.className = 'ai-sug-field';
        name.textContent = labels[sg.field] || sg.field;
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn btn-sm btn-primary';
        btn.textContent = T('적용');
        top.appendChild(name);
        top.appendChild(btn);
        card.appendChild(top);
        var diff = document.createElement('div');
        diff.className = 'ai-sug-diff';
        var oldEl = document.createElement('span');
        oldEl.className = 'ai-sug-old';
        var newEl = document.createElement('span');
        newEl.className = 'ai-sug-new';
        newEl.textContent = sg.value;
        diff.appendChild(oldEl);
        diff.appendChild(document.createTextNode(' → '));
        diff.appendChild(newEl);
        card.appendChild(diff);
        if (sg.reason) {
          var rs = document.createElement('div');
          rs.className = 'ai-sug-reason';
          rs.textContent = sg.reason;
          card.appendChild(rs);
        }
        var input = inputs[sg.field];
        var before = input.value;
        oldEl.textContent = before.trim() || T('(비어 있음)');
        var applied = false;
        function setApplied(on) {
          applied = on;
          input.value = on ? sg.value : before;
          btn.textContent = on ? T('되돌리기') : T('적용');
          btn.classList.toggle('btn-primary', !on);
          card.classList.toggle('is-applied', on);
          input.classList.remove('is-ai-filled');
          if (on) { void input.offsetWidth; input.classList.add('is-ai-filled'); }
        }
        btn.addEventListener('click', function () {
          if (!applied) before = input.value;
          setApplied(!applied);
        });
        toggles.push(function () { if (!applied) { before = input.value; setApplied(true); } });
        box.appendChild(card);
      });
      if (applyAll) {
        applyAll.addEventListener('click', function () {
          toggles.forEach(function (fn) { fn(); });
          applyAll.disabled = true;
        });
      }
      var foot = document.createElement('p');
      foot.className = 'ai-review-foot';
      foot.textContent = list.length ? T('AI 제안은 틀릴 수 있습니다. 적용한 뒤 저장을 눌러야 반영됩니다.') : '';
      if (list.length) box.appendChild(foot);
    }

    aiBtn.addEventListener('click', async function () {
      var main = String(inputs[mainKey].value || '').trim();
      if (!main) { boxMessage(T('원문을 먼저 입력하세요.')); return; }
      if (!getLocalGeminiConfig().key) {
        boxMessage(T('Gemini API 키가 연결되어 있지 않습니다.'), './settings.html#ai', T('설정 → AI API 키 ↗'));
        return;
      }
      var current = {};
      fields.forEach(function (f) { if (f.key !== 'tags' && f.key !== 'note' && !f.list) current[f.key] = String(inputs[f.key].value || '').trim(); });
      var promptFields = {};
      (kind === 'sentences' ? ['sentence', 'pinyin', 'translation'] : ['word', 'pinyin', 'korean', 'sentenceZh', 'sentenceKo'])
        .forEach(function (k) { promptFields[k] = String(current[k] || '').slice(0, 600); });
      aiBtn.disabled = true;
      aiBtn.textContent = T('점검 중…');
      boxMessage(T('Gemini가 살펴보는 중입니다…'));
      try {
        var text = await callGeminiApi(buildAiReviewPrompt(kind, item.lang, promptFields), true, item.lang);
        if (!isAlive()) return;
        var data = parseAiJson(text);
        if (!data) throw new Error(T('AI 응답을 읽지 못했습니다'));
        renderSuggestions(String(data.summary || '').trim().slice(0, 300), cleanAiSuggestions(kind, data.suggestions, current));
      } catch (err) {
        if (!isAlive()) return;
        boxMessage(T('AI 점검 실패: {v}', { v: (err && err.message) || T('알 수 없는 오류') }));
      } finally {
        aiBtn.disabled = false;
        aiBtn.textContent = T('✨ AI로 점검');
      }
    });
    return wrap;
  }

  function openEditModal(kind, item, focusKey) {
    var modal = document.getElementById('edit-modal');
    var form = document.getElementById('edit-form');
    var warn = document.getElementById('edit-warn');
    var saveBtn = document.getElementById('edit-save-btn');
    var cancelBtn = document.getElementById('edit-cancel-btn');
    if (!modal || !form || !saveBtn || !cancelBtn) return;
    var fields = EDIT_FIELDS[kind];
    document.getElementById('edit-title').textContent = kind === 'sentences' ? T('표현 편집') : T('단어 편집');
    clearChildren(form);
    warn.textContent = '';
    warn.classList.add('is-hidden');
    saveBtn.textContent = T('저장');
    var inputs = {};
    fields.forEach(function (f) {
      var wrap = document.createElement('label');
      wrap.className = 'edit-field';
      var cap = document.createElement('span');
      cap.className = 'edit-label';
      cap.textContent = f.label + (f.required ? ' *' : '');
      var inp = document.createElement(f.multiline ? 'textarea' : 'input');
      inp.className = 'input';
      if (!f.multiline) inp.type = 'text';
      else inp.rows = f.key === 'note' || f.key === 'sentence' || f.list ? 3 : 2;
      inp.maxLength = f.max;
      inp.value = f.key === 'tags' ? formatTags(item.tags) : f.list ? formatEditList(item[f.key]) : String(item[f.key] || '');
      if (f.placeholder) inp.placeholder = f.placeholder;
      wrap.appendChild(cap);
      wrap.appendChild(inp);
      form.appendChild(wrap);
      inputs[f.key] = inp;
    });
    var sessionId = ++editSessionSeq;
    var tools = buildEditTools(kind, item, fields, inputs, function () { return sessionId === editSessionSeq && !modal.classList.contains('is-hidden'); });
    form.insertBefore(tools, form.firstChild);
    modal.classList.remove('is-hidden');
    var first = inputs[focusKey] || inputs[fields[0].key];
    setTimeout(function () { try { first.focus(); } catch (_) {} }, 30);

    var dupWarned = false;
    function close() {
      modal.classList.add('is-hidden');
      saveBtn.removeEventListener('click', onSave);
      cancelBtn.removeEventListener('click', onCancel);
      modal.removeEventListener('click', onBackdrop);
      document.removeEventListener('keydown', onKey);
    }
    function showWarn(msg) {
      warn.textContent = msg;
      warn.classList.remove('is-hidden');
    }
    function onSave() {
      var next = {};
      fields.forEach(function (f) {
        var v = inputs[f.key].value;
        next[f.key] = f.key === 'tags' ? parseTags(v) : f.list ? parseEditList(v) : String(v || '').trim();
      });
      var mainKey = fields[0].key;
      if (!next[mainKey]) {
        showWarn(T('{label}은(는) 비워 둘 수 없습니다.', { label: fields[0].label }));
        inputs[mainKey].focus();
        return;
      }
      if (!dupWarned && next[mainKey].toLowerCase() !== String(item[mainKey] || '').trim().toLowerCase() && findDuplicate(kind, item, next[mainKey])) {
        dupWarned = true;
        showWarn(T('같은 언어에 "{v}"이(가) 이미 있습니다. 그래도 저장하면 두 항목이 따로 남습니다.', { v: next[mainKey] }));
        saveBtn.textContent = T('그래도 저장');
        return;
      }
      close();
      saveItemEdit(kind, item, next);
    }
    function onCancel() { close(); }
    function onBackdrop(e) { if (e.target === modal) close(); }
    function onKey(e) {
      if (e.key === 'Escape') close();
      else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) onSave();
    }
    saveBtn.addEventListener('click', onSave);
    cancelBtn.addEventListener('click', onCancel);
    modal.addEventListener('click', onBackdrop);
    document.addEventListener('keydown', onKey);
  }

  function openConfirmModal(title, desc, okLabel) {
    return new Promise(function (resolve) {
      var modal = document.getElementById('confirm-modal');
      var titleEl = document.getElementById('confirm-title');
      var descEl = document.getElementById('confirm-desc');
      var cancelBtn = document.getElementById('confirm-cancel-btn');
      var okBtn = document.getElementById('confirm-ok-btn');
      if (!modal || !cancelBtn || !okBtn) { resolve(false); return; }

      titleEl.textContent = title || T('확인');
      descEl.textContent = desc || '';
      okBtn.textContent = okLabel || T('확인');
      modal.classList.remove('is-hidden');

      var settled = false;
      function finish(ans) {
        if (settled) return;
        settled = true;
        modal.classList.add('is-hidden');
        okBtn.removeEventListener('click', onOk);
        cancelBtn.removeEventListener('click', onCancel);
        modal.removeEventListener('click', onBackdrop);
        document.removeEventListener('keydown', onKey);
        resolve(ans);
      }
      function onOk() { finish(true); }
      function onCancel() { finish(false); }
      function onBackdrop(e) { if (e.target === modal) finish(false); }
      function onKey(e) { if (e.key === 'Escape') finish(false); }

      okBtn.addEventListener('click', onOk);
      cancelBtn.addEventListener('click', onCancel);
      modal.addEventListener('click', onBackdrop);
      document.addEventListener('keydown', onKey);
    });
  }

  async function deleteItem(kind, item, cardEl) {
    if (!item || item._deleting) return;
    item._deleting = true;

    var label = kind === 'sentences' ? (item.sentence || '') : (item.word || '');
    if (label.length > 60) label = label.slice(0, 60) + '…';
    var ok = await openConfirmModal(
      T('항목을 삭제할까요?'),
      label ? T('"{label}" — PC 클라우드에서도 함께 삭제됩니다.', { label: label }) : T('PC 클라우드에서도 함께 삭제됩니다.'),
      T('삭제')
    );
    if (!ok) {
      item._deleting = false;
      return;
    }

    if (cardEl && cardEl.classList) {
      cardEl.classList.add('is-removing');
      await new Promise(function (r) { setTimeout(r, 160); });
    }

    var prevList = kind === 'sentences' ? state.sentences.slice() : state.vocab.slice();
    var matchSame = function (x) {
      if (item.rowId && x.rowId) return x.rowId === item.rowId;
      return x.id === item.id;
    };
    if (kind === 'sentences') {
      state.sentences = state.sentences.filter(function (x) { return !matchSame(x); });
    } else {
      state.vocab = state.vocab.filter(function (x) { return !matchSame(x); });
    }
    saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
    renderAll(true);
    showToast(T('삭제됨'));

    var s = await ensureSession();
    if (!s) return;
    var table = kind === 'sentences' ? 'sentence_items' : 'vocab_items';
    var query = item.rowId
      ? (table + '?id=eq.' + encodeURIComponent(item.rowId) + '&user_id=eq.' + encodeURIComponent(s.user.id))
      : (table + '?client_id=eq.' + encodeURIComponent(item.id) + '&user_id=eq.' + encodeURIComponent(s.user.id));
    var res = await restFetch(query, {
      method: 'DELETE',
      headers: { Prefer: 'return=representation' }
    });
    if (!res.ok) {
      item._deleting = false;
      if (kind === 'sentences') state.sentences = prevList;
      else state.vocab = prevList;
      saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
      renderAll(true);
      showToast(T('삭제 실패: {v}', { v: res.error }));
    } else if (window.OttSubLab && typeof window.OttSubLab.forgetItemScore === 'function') {
      window.OttSubLab.forgetItemScore(kind, item);
    }
  }

  function makeMaskClickHandler(el) {
    el.addEventListener('click', function (e) {
      if (el.classList.contains('is-masked')) {
        e.stopPropagation();
        el.classList.toggle('is-peeked');
      }
    });
  }

  function renderListTab() {
    var kind = state.activeTab === 'sentences' ? 'sentences' : 'vocab';
    renderDaily3Card();
    var filtered = getFilteredItems(kind);
    document.getElementById('filtered-count-label').textContent = T('{n}개', { n: filtered.length });

    var container = document.getElementById('card-list');
    clearChildren(container);

    if (filtered.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = getActiveList(kind).length === 0
        ? T('아직 동기화된 항목이 없습니다. PC 확장프로그램에서 로그인 후 단어나 문장을 저장해 보세요.')
        : T('필터 조건에 맞는 항목이 없습니다.');
      container.appendChild(empty);
      return;
    }

    filtered.slice(0, 200).forEach(function (it) {
      var card = document.createElement('div');
      card.className = 'item-card' + (it.mastered ? ' is-mastered' : '');

      var top = document.createElement('div');
      top.className = 'card-top';

      var head = document.createElement('div');
      head.className = 'card-head';

      var mainText = kind === 'sentences' ? it.sentence : it.word;
      var primaryEl = document.createElement('div');
      primaryEl.className = (kind === 'sentences' ? 'card-sentence' : 'card-word') + (state.maskOrig ? ' is-masked' : '');
      primaryEl.textContent = mainText;
      makeMaskClickHandler(primaryEl);
      head.appendChild(primaryEl);

      // 퀴즈에서 자주 틀린 항목 표시 (점수 -2 이하 = 두 번 이상 틀림에 해당)
      if (!it.mastered && quizScore(kind, it) <= -2) {
        var weakEl = document.createElement('span');
        weakEl.className = 'weak-pill';
        weakEl.textContent = T('🔥 자주 틀림');
        weakEl.title = T('퀴즈에서 자주 틀린 항목이라 퀴즈에 더 자주 나옵니다');
        head.appendChild(weakEl);
      }

      if (it.pinyin) {
        var rdEl = document.createElement('div');
        rdEl.className = 'card-reading' + (state.maskOrig ? ' is-masked' : '');
        rdEl.textContent = it.pinyin;
        makeMaskClickHandler(rdEl);
        head.appendChild(rdEl);
      }

      var acts = document.createElement('div');
      acts.className = 'card-actions';

      var spkBtn = document.createElement('button');
      spkBtn.type = 'button';
      spkBtn.className = 'icon-btn';
      spkBtn.title = T('발음 듣기');
      spkBtn.setAttribute('aria-label', T('발음 듣기'));
      spkBtn.appendChild(createLineIcon('speaker'));
      spkBtn.addEventListener('click', function () { speakText(mainText, it.lang); });

      var doneBtn = document.createElement('button');
      doneBtn.type = 'button';
      doneBtn.className = 'status-toggle-btn mastery-toggle' + (it.mastered ? ' is-done' : '');
      doneBtn.title = it.mastered ? T('외움 표시 해제') : T('외움으로 표시');
      doneBtn.setAttribute('aria-pressed', it.mastered ? 'true' : 'false');
      doneBtn.textContent = T('외움');
      doneBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        toggleMastered(kind, it);
      });

      var delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'icon-btn is-danger';
      delBtn.title = T('삭제');
      delBtn.setAttribute('aria-label', T('삭제'));
      delBtn.appendChild(createLineIcon('delete'));
      delBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        deleteItem(kind, it, card);
      });

      var editBtn = document.createElement('button');
      editBtn.type = 'button';
      editBtn.className = 'icon-btn';
      editBtn.title = T('편집');
      editBtn.setAttribute('aria-label', T('편집'));
      editBtn.appendChild(createLineIcon('edit'));
      editBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        openEditModal(kind, it);
      });

      // 위 줄은 아이콘만 (듣기 · 질문 · 편집 · 삭제 — 확장 표와 같은 순서), 외움은 아래 줄 오른쪽 끝 (2026-12-28, 아이콘 사이에 글자 버튼이 끼면 어색해서)
      acts.appendChild(spkBtn);
      // 이 항목을 붙여 공부 › AI 대화의 질문 탭으로
      if (window.OttSubStudyChat) {
        var askBtn = document.createElement('button');
        askBtn.type = 'button';
        askBtn.className = 'icon-btn';
        askBtn.title = (kind === 'sentences' ? T('이 문장을 붙여 Gemini에게 질문 (공부 › AI 대화)') : T('이 단어를 붙여 Gemini에게 질문 (공부 › AI 대화)'));
        askBtn.setAttribute('aria-label', askBtn.title);
        askBtn.appendChild(createLineIcon('ask'));
        askBtn.addEventListener('click', function (e) {
          e.stopPropagation();
          switchTab('chat');
          window.OttSubStudyChat.askAbout([{ kind: kind, item: it }]);
        });
        acts.appendChild(askBtn);
      }
      acts.appendChild(editBtn);
      acts.appendChild(delBtn);

      top.appendChild(head);
      top.appendChild(acts);
      card.appendChild(top);

      var koEl = document.createElement('div');
      koEl.className = 'card-ko' + (state.maskKo ? ' is-masked' : '');
      koEl.textContent = kind === 'sentences' ? it.translation : it.korean;
      // 뜻은 보기 전용 — 가리기 중에만 탭해서 살짝 보기. 수정은 ✏️ 편집 모달에서만.
      koEl.addEventListener('click', function () {
        if (koEl.classList.contains('is-masked')) koEl.classList.add('is-peeked');
      });
      card.appendChild(koEl);

      if ((it.tags && it.tags.length) || it.note) {
        var extra = document.createElement('div');
        extra.className = 'card-extra';
        if (it.tags && it.tags.length) {
          var tg = document.createElement('div');
          tg.className = 'card-tags';
          tg.textContent = formatTags(it.tags);
          extra.appendChild(tg);
        }
        if (it.note) {
          var nt = document.createElement('div');
          nt.className = 'card-note';
          nt.textContent = it.note;
          extra.appendChild(nt);
        }
        card.appendChild(extra);
      }

      if (kind === 'vocab' && (it.sentenceZh || it.sentenceKo)) {
        var ctx = document.createElement('div');
        ctx.className = 'card-ctx';
        if (it.sentenceZh) {
          var cz = document.createElement('div');
          cz.className = state.maskOrig ? 'is-masked' : '';
          cz.textContent = it.sentenceZh;
          makeMaskClickHandler(cz);
          ctx.appendChild(cz);
        }
        if (it.sentenceKo) {
          var ck = document.createElement('div');
          ck.className = state.maskKo ? 'is-masked' : '';
          ck.textContent = it.sentenceKo;
          makeMaskClickHandler(ck);
          ctx.appendChild(ck);
        }
        card.appendChild(ctx);
      }

      var meta = document.createElement('div');
      meta.className = 'card-meta';
      var tag = document.createElement('span');
      tag.className = 'show-tag';
      var metaTxt = it.showTitle || T('작품 미지정');
      if (kind === 'sentences' && it.episodeInfo) metaTxt += ' · ' + it.episodeInfo;
      if (kind === 'sentences' && it.timestamp) metaTxt += ' · ' + it.timestamp;
      tag.textContent = metaTxt;
      tag.title = metaTxt;
      meta.appendChild(tag);

      var metaRight = document.createElement('div');
      metaRight.className = 'card-meta-right';

      var langBadge = document.createElement('span');
      langBadge.textContent = LANG_LABELS[it.lang] || it.lang;
      metaRight.appendChild(langBadge);

      var aiBox = null;
      if (getLocalGeminiConfig().key) {
        var aiExpBtn = document.createElement('button');
        aiExpBtn.type = 'button';
        aiExpBtn.className = 'ai-chip-btn';
        aiExpBtn.textContent = T('✨ AI 해설');
        aiExpBtn.addEventListener('click', async function () {
          if (!aiBox) return;
          if (!aiBox.classList.contains('is-hidden') && aiBox.dataset.loaded === '1') {
            aiBox.classList.add('is-hidden');
            return;
          }
          aiBox.classList.remove('is-hidden');
          if (state.aiExplainCache[it.id]) {
            renderFormattedAiText(aiBox, state.aiExplainCache[it.id]);
            aiBox.dataset.loaded = '1';
            return;
          }
          aiExpBtn.disabled = true;
          aiBox.textContent = T('✨ Gemini 해설 생성 중...');
          try {
            var targetTxt = kind === 'sentences' ? it.sentence : it.word;
            var meanTxt = kind === 'sentences' ? it.translation : it.korean;
            var ctxTxt = kind === 'vocab' && it.sentenceZh ? ('\n예문: ' + it.sentenceZh + (it.sentenceKo ? ' (' + it.sentenceKo + ')' : '')) : '';
            var prompt = '한국인 학습자를 위해 아래 ' + (LANG_LABELS[it.lang] || it.lang) + ' 표현을 아주 간결하게 해설해 주세요. (**이나 # 같은 마크다운 기호 없이 각 항목 1줄로 작성)\n' +
              '대상: ' + targetTxt + (it.pinyin ? ' [' + it.pinyin + ']' : '') + '\n뜻: ' + (meanTxt || '미입력') + ctxTxt +
              '\n\n형식:\n1. 핵심 의미·어감: (1문장)\n2. 문법/표현 포인트: (1문장)\n3. 짧은 활용 예문: 원문 — 한국어 해석';
            var reply = await callGeminiApi(prompt, false, it.lang);
            state.aiExplainCache[it.id] = reply || T('응답이 비어 있습니다.');
            renderFormattedAiText(aiBox, state.aiExplainCache[it.id]);
            aiBox.dataset.loaded = '1';
          } catch (err) {
            aiBox.textContent = T('해설 생성 실패: {v}', { v: (err && err.message) || T('오류') });
          } finally {
            aiExpBtn.disabled = false;
          }
        });
        metaRight.appendChild(aiExpBtn);
      }

      metaRight.appendChild(doneBtn);
      meta.appendChild(metaRight);
      card.appendChild(meta);

      if (getLocalGeminiConfig().key) {
        aiBox = document.createElement('div');
        aiBox.className = 'ai-explain-box is-hidden';
        card.appendChild(aiBox);
      }

      container.appendChild(card);
    });
  }

  // Local Quiz (Multiple choice & Dictation)
  function shuffleCopy(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i]; a[i] = a[j]; a[j] = tmp;
    }
    return a;
  }

  function todayDayKey() {
    var d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function escapeRegExp(s) {
    return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function isWrongQuizItem(kind, it) {
    return Boolean(window.OttSubLab && typeof window.OttSubLab.isWrongItem === 'function' && window.OttSubLab.isWrongItem(kind, it));
  }

  // 항목별 퀴즈 점수(공유 study-lab.js): 낮을수록(자주 틀림) 더 자주 출제
  function quizScore(kind, it) {
    var L = window.OttSubLab;
    return L && typeof L.getItemScore === 'function' ? L.getItemScore(kind, it) : 0;
  }

  function weightedPick(kind, items, n) {
    var L = window.OttSubLab;
    if (L && typeof L.pickWeighted === 'function') return L.pickWeighted(kind, items, n);
    return shuffleCopy(items).slice(0, n);
  }

  function quizFront(kind, it) { return kind === 'sentences' ? it.sentence : it.word; }
  function quizBack(kind, it) { return kind === 'sentences' ? it.translation : it.korean; }

  // ── 4지선다 문제 유형 섞기: 뜻 고르기 · 원래 대사 빈칸 · 듣고 뜻 고르기 ──
  function canSpeakAloud() {
    return typeof window.speechSynthesis !== 'undefined';
  }

  // 저장할 때 함께 들어온 원래 대사에서 단어를 가린 문장 (단어가 대사에 없으면 '')
  function clozeSentence(item) {
    var w = String((item && item.word) || '').trim();
    var s = String((item && item.sentenceZh) || '').trim();
    if (!w || !s || w.length > 40) return '';
    var re = new RegExp(escapeRegExp(w), 'gi');
    if (!re.test(s)) return '';
    var rest = s.replace(re, '').replace(/[\s.,!?'"。、，「」！？…~·-]/g, '');
    if (rest.length < 2) return '';
    return s.replace(re, '＿＿＿');
  }

  // 빈칸 보기: 같은 언어의 다른 저장 단어 중 길이가 비슷한 것 우선, 대사에 이미 들어 있는 단어는 제외
  function clozeDistractors(item) {
    var answer = String(item.word || '').trim();
    var sent = String(item.sentenceZh || '').toLowerCase();
    var seen = {};
    seen[answer.toLowerCase()] = true;
    var cands = [];
    state.vocab.forEach(function (it) {
      var x = String(it.word || '').trim();
      if (!x || it.lang !== item.lang) return;
      var k = x.toLowerCase();
      if (seen[k] || sent.indexOf(k) !== -1) return;
      seen[k] = true;
      cands.push(x);
    });
    cands = shuffleCopy(cands).sort(function (a, b) {
      return Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length);
    });
    return shuffleCopy(cands.slice(0, 8)).slice(0, 3);
  }

  function canCloze(item) {
    return Boolean(clozeSentence(item)) && clozeDistractors(item).length >= 3;
  }

  // 문제마다 유형을 정함. guaranteeMix면 빈칸·듣기를 1문제씩 꼭 넣음(오늘의 3단어)
  function assignQuizTypes(items, src, guaranteeMix) {
    var speakOk = canSpeakAloud();
    var types = items.map(function () { return 'meaning'; });
    if (guaranteeMix) {
      var used = {};
      if (src === 'vocab') {
        for (var i = 0; i < items.length; i++) {
          if (canCloze(items[i])) { types[i] = 'cloze'; used[i] = true; break; }
        }
      }
      if (speakOk) {
        for (var j = items.length - 1; j >= 0; j--) {
          if (!used[j]) { types[j] = 'listen'; break; }
        }
      }
      return types;
    }
    if (quizTypePref !== 'mix') return items.map(function () { return quizTypePref; });
    return items.map(function (it) {
      if (src === 'vocab' && Math.random() < 0.4 && canCloze(it)) return 'cloze';
      if (speakOk && Math.random() < 0.25) return 'listen';
      return 'meaning';
    });
  }

  // 4지선다: 답을 고른 뒤 원어 읽어주기 (설정 › 소리 › 퀴즈 자동 발음, 기본 ON)
  function readAnswerAloud() {
    if (!canSpeakAloud()) return false;
    var sfx = window.OttSubSfx;
    return !sfx || typeof sfx.getPref !== 'function' || sfx.getPref('mcReadAnswer') !== false;
  }

  var QUIZ_TYPE_LABEL = { meaning: T('📝 뜻 고르기'), cloze: T('🎬 대사 빈칸'), listen: T('🎧 듣고 고르기') };
  // AI 심화 문제는 별도 탭 없이 4지선다 안의 버튼으로 들어감 (탭 표시는 4지선다)
  var QUIZ_MODE_BUTTONS = [
    ['mc', 'quiz-mode-mc'], ['speed', 'quiz-mode-speed'], ['speak', 'quiz-mode-speak'],
    ['match', 'quiz-mode-match'], ['scramble', 'quiz-mode-scramble'], ['rain', 'quiz-mode-rain']
  ];

  // 작품 필터가 걸린 채 퀴즈를 풀 때 위에 표시 + 해제 버튼
  function appendShowFilterChip(stage) {
    if (state.showFilter === 'all' || state.quizSetTag) return;
    var chip = document.createElement('div');
    chip.className = 'quiz-show-chip';
    var t = document.createElement('span');
    t.textContent = T('🎬 {show} 에서만 출제 중', { show: state.showFilter });
    var x = document.createElement('button');
    x.type = 'button';
    x.className = 'btn btn-sm';
    x.textContent = T('전체 작품으로');
    x.addEventListener('click', function () {
      state.showFilter = 'all';
      renderStatsAndFilters();
      buildQuiz(false);
    });
    chip.appendChild(t);
    chip.appendChild(x);
    stage.appendChild(chip);
  }

  // 4지선다 ↔ ✨ AI 심화 문제 전환 (AI는 별도 탭 없이 4지선다의 발전형)
  function goAiQuiz() {
    setQuizModeUi('ai');
    buildQuiz(Boolean(getLocalGeminiConfig().key));
  }

  // 4지선다 문제 유형 칩 줄: 전체 유형 · 📝 뜻 · 🎬 대사 빈칸 · 🎧 듣기 · ✨ AI 심화 (4지선다·AI일 때만 보임)
  var LS_QUIZ_TYPE = 'ottsub_quiz_type_pref';
  var QUIZ_TYPE_PREFS = ['mix', 'meaning', 'cloze', 'listen'];
  var quizTypePref = 'mix';
  try {
    var savedType = localStorage.getItem(LS_QUIZ_TYPE);
    if (QUIZ_TYPE_PREFS.indexOf(savedType) !== -1) quizTypePref = savedType;
  } catch (_) {}

  function syncScrambleTypeRow() {
    var row = document.getElementById('scramble-type-row');
    var lab = window.OttSubLab;
    if (!row || !lab || typeof lab.getScrambleType !== 'function') return;
    row.classList.toggle('is-hidden', state.quizMode !== 'scramble');
    var cur = lab.getScrambleType();
    Array.prototype.slice.call(row.querySelectorAll('.quiz-type-chip')).forEach(function (b) {
      var on = b.getAttribute('data-stype') === cur;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function syncQuizTypeRow() {
    syncScrambleTypeRow();
    var row = document.getElementById('quiz-type-row');
    if (!row) return;
    var show = state.quizMode === 'mc' || state.quizMode === 'ai';
    row.classList.toggle('is-hidden', !show);
    Array.prototype.slice.call(row.querySelectorAll('.quiz-type-chip')).forEach(function (b) {
      var t = b.getAttribute('data-qtype');
      var on = t
        ? (state.quizMode === 'mc' && !state.quizSetTag && t === quizTypePref)
        : state.quizMode === 'ai';
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
  }

  function setQuizTypePref(t) {
    quizTypePref = t;
    try { localStorage.setItem(LS_QUIZ_TYPE, t); } catch (_) {}
    setQuizModeUi('mc');
    buildQuiz(false);
  }

  function buildQuizResultList(results, src) {
    var rList = document.createElement('div');
    rList.className = 'quiz-result-list';
    results.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'quiz-result-row';
      var b = document.createElement('span');
      b.className = 'quiz-res-badge ' + (r.ok ? 'is-ok' : 'is-err');
      b.textContent = r.ok ? '✓' : '✕';
      var t = document.createElement('div');
      t.className = 'quiz-res-text';
      var m = document.createElement('div');
      m.className = 'quiz-res-main';
      m.textContent = r.label;
      t.appendChild(m);
      var pin = !r.isAi && r.item && r.item.pinyin ? String(r.item.pinyin).trim() : '';
      if (pin && pin !== String(r.label || '').trim()) {
        var pinEl = document.createElement('div');
        pinEl.className = 'quiz-res-pin';
        pinEl.textContent = pin;
        t.appendChild(pinEl);
      }
      if (r.sub) {
        var s = document.createElement('div');
        s.className = 'quiz-res-sub';
        s.textContent = r.sub;
        t.appendChild(s);
      }
      row.appendChild(b);
      row.appendChild(t);
      if (r.item) {
        var mBtn = document.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'status-toggle-btn mastery-toggle' + (r.item.mastered ? ' is-done' : '');
        mBtn.setAttribute('aria-pressed', r.item.mastered ? 'true' : 'false');
        mBtn.textContent = T('외움');
        mBtn.addEventListener('click', function () {
          toggleMastered(r.kind || src, r.item);
          mBtn.className = 'status-toggle-btn mastery-toggle' + (r.item.mastered ? ' is-done' : '');
          mBtn.setAttribute('aria-pressed', r.item.mastered ? 'true' : 'false');
        });
        row.appendChild(mBtn);
      }
      rList.appendChild(row);
    });
    return rList;
  }

  // ── ☀️ 오늘의 3단어: 앱을 열면 목록 위에 뜨는 1분 복습 ──
  var LS_DAILY3 = 'ottsub_daily3_v1';

  function loadDaily3() {
    var d = loadJson(LS_DAILY3, null);
    if (!d || d.day !== todayDayKey()) d = { day: todayDayKey(), ids: [], src: '', seen: [], rounds: 0, hidden: false };
    if (!Array.isArray(d.ids)) d.ids = [];
    if (!Array.isArray(d.seen)) d.seen = [];
    return d;
  }

  function saveDaily3(d) { saveJson(LS_DAILY3, d); }

  function daily3Eligible(kind) {
    return getActiveList(kind).filter(function (it) {
      return !it.mastered && quizFront(kind, it) && quizBack(kind, it);
    });
  }

  // 틀렸던 단어 → 오늘 복습할 단어(SRS) → 나머지 순으로 3개
  function pickDaily3(kind, excludeIds) {
    var ex = {};
    (excludeIds || []).forEach(function (id) { ex[id] = true; });
    var pool = shuffleCopy(daily3Eligible(kind).filter(function (it) { return !ex[it.id]; }));
    // 점수 낮은(자주 틀린) 것 → 카드 복습 기한이 된 것 → 나머지. 같은 묶음 안에선 점수 낮은 순
    var score = {};
    pool.forEach(function (it) { score[it.id] = quizScore(kind, it); });
    var rank = function (it) {
      if (score[it.id] < 0) return 0;
      if (kind === 'vocab' && isSrsDue(it.id, it.mastered)) return 1;
      return 2;
    };
    pool.sort(function (a, b) { return (rank(a) - rank(b)) || (score[a.id] - score[b.id]); });
    return pool.slice(0, 3);
  }

  // 오늘의 묶음 (하루 동안 같은 3개 유지, 지웠거나 외운 항목은 채워 넣음)
  function currentDaily3() {
    var d = loadDaily3();
    var kind = daily3Eligible('vocab').length >= 3 ? 'vocab' : (daily3Eligible('sentences').length >= 3 ? 'sentences' : '');
    if (!kind) return { d: d, kind: '', items: [] };
    var byId = {};
    getActiveList(kind).forEach(function (it) { byId[it.id] = it; });
    var items = d.src === kind ? d.ids.map(function (id) { return byId[id]; }).filter(function (it) {
      return it && !it.mastered && quizFront(kind, it) && quizBack(kind, it);
    }) : [];
    if (items.length < 3) {
      var have = items.map(function (it) { return it.id; });
      items = items.concat(pickDaily3(kind, have.concat(d.seen)).slice(0, 3 - items.length));
      if (items.length < 3) items = items.concat(pickDaily3(kind, items.map(function (it) { return it.id; })).slice(0, 3 - items.length));
      d.src = kind;
      d.ids = items.map(function (it) { return it.id; });
      saveDaily3(d);
    }
    return { d: d, kind: kind, items: items };
  }

  function setQuizModeUi(mode) {
    state.quizMode = mode;
    var tabMode = mode === 'ai' ? 'mc' : mode;
    QUIZ_MODE_BUTTONS.forEach(function (pair) {
      var el = document.getElementById(pair[1]);
      if (el) el.classList.toggle('is-active', pair[0] === tabMode);
    });
    syncQuizTypeRow();
  }

  function setQuizSourceUi(srcVal) {
    var sel = document.getElementById('quiz-source');
    if (sel) sel.value = srcVal;
    var vBtn = document.getElementById('quiz-src-vocab');
    var sBtn = document.getElementById('quiz-src-sent');
    if (vBtn) {
      vBtn.classList.toggle('is-active', srcVal === 'vocab');
      vBtn.setAttribute('aria-selected', srcVal === 'vocab' ? 'true' : 'false');
    }
    if (sBtn) {
      sBtn.classList.toggle('is-active', srcVal === 'sentences');
      sBtn.setAttribute('aria-selected', srcVal === 'sentences' ? 'true' : 'false');
    }
  }

  function startDaily3(more) {
    var cur = currentDaily3();
    if (!cur.kind) return;
    var items = cur.items;
    if (more) {
      items = pickDaily3(cur.kind, cur.d.seen.concat(cur.d.ids));
      if (items.length < 3) items = pickDaily3(cur.kind, []);
      cur.d.ids = items.map(function (it) { return it.id; });
      saveDaily3(cur.d);
    }
    if (!items.length) return;
    state.quizPreset = { tag: 'daily3', src: cur.kind, items: items };
    setQuizModeUi('mc');
    setQuizSourceUi(cur.kind);
    switchTab('quiz', true);
  }

  function finishDaily3(items) {
    var d = loadDaily3();
    d.rounds = (Number(d.rounds) || 0) + 1;
    var seen = {};
    d.seen.concat(items.map(function (it) { return it.id; })).forEach(function (id) { seen[id] = true; });
    d.seen = Object.keys(seen);
    saveDaily3(d);
  }

  function renderDaily3Card() {
    var host = document.getElementById('daily3-host');
    if (!host) return;
    clearChildren(host);
    var cur = currentDaily3();
    if (!cur.kind || cur.d.hidden) return;
    var doneToday = Number(cur.d.rounds) > 0;

    var card = document.createElement('div');
    card.className = 'daily3-card' + (doneToday ? ' is-done' : '');
    var head = document.createElement('div');
    head.className = 'daily3-head';
    var title = document.createElement('div');
    title.className = 'daily3-title';
    title.textContent = doneToday
      ? (cur.kind === 'sentences' ? T('오늘의 3표현 끝 · {seenCount}개 복습했어요', { seenCount: cur.d.seen.length }) : T('오늘의 3단어 끝 · {seenCount}개 복습했어요', { seenCount: cur.d.seen.length }))
      : (cur.kind === 'sentences' ? T('오늘의 3표현') : T('오늘의 3단어'));
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'daily3-close';
    close.setAttribute('aria-label', T('오늘은 숨기기'));
    close.title = T('오늘은 숨기기');
    close.textContent = '✕';
    close.addEventListener('click', function () {
      var d = loadDaily3();
      d.hidden = true;
      saveDaily3(d);
      clearChildren(host);
      showToast(T('오늘은 숨겼어요. 내일 다시 보여 드릴게요'));
    });
    head.appendChild(title);
    head.appendChild(close);
    card.appendChild(head);

    if (!doneToday) {
      var sub = document.createElement('div');
      sub.className = 'daily3-sub';
      sub.textContent = cur.kind === 'sentences' ? T('헷갈렸던 표현부터 골랐어요 · 1분이면 끝나요') : T('헷갈렸던 단어부터 골랐어요 · 1분이면 끝나요');
      card.appendChild(sub);
      var chips = document.createElement('div');
      chips.className = 'daily3-chips';
      cur.items.forEach(function (it) {
        var c = document.createElement('span');
        c.className = 'daily3-chip';
        var txt = quizFront(cur.kind, it);
        c.textContent = txt.length > 18 ? txt.slice(0, 17) + '…' : txt;
        chips.appendChild(c);
      });
      card.appendChild(chips);
    }

    var go = document.createElement('button');
    go.type = 'button';
    go.className = 'btn ' + (doneToday ? 'btn-sm' : 'btn-primary') + ' daily3-go';
    go.textContent = doneToday ? T('3개 더') : T('시작');
    go.title = doneToday ? T('3개 더 풀어요') : (cur.kind === 'sentences' ? T('헷갈렸던 표현 3개, 1분이면 끝나요') : T('헷갈렸던 단어 3개, 1분이면 끝나요'));
    go.addEventListener('click', function () { startDaily3(doneToday); });
    card.appendChild(go);
    host.appendChild(card);
  }

  // ── ⚡ 60초 스피드 O/X ──
  var LS_SPEED_BEST = 'ottsub_speed_best_v1';
  var SPEED_SECONDS = 60;
  var speedRun = null;

  function stopSpeed() {
    if (!speedRun) return;
    if (speedRun.timer) clearInterval(speedRun.timer);
    document.removeEventListener('keydown', speedRun.onKey);
    speedRun = null;
  }

  function speedPool(src) {
    return getFilteredItems(src).filter(function (it) {
      if (state.masteryFilter !== 'mastered' && it.mastered) return false;
      if (state.quizWeakOnly && !isWrongQuizItem(src, it)) return false;
      return Boolean(quizFront(src, it) && quizBack(src, it));
    });
  }

  function renderSpeedInto(stage, src) {
    syncQuizTypeRow();
    stopSpeed();
    clearChildren(stage);
    appendShowFilterChip(stage);
    var pool = speedPool(src);
    var meanings = {};
    pool.forEach(function (it) { meanings[quizBack(src, it)] = true; });
    var bestMap = loadJson(LS_SPEED_BEST, {});
    var best = Number(bestMap[src]) || 0;

    var card = document.createElement('div');
    card.className = 'lab-card speed-card';
    var h = document.createElement('div');
    h.className = 'speed-title';
    h.textContent = T('60초 OX 퀴즈');
    var bestEl = document.createElement('div');
    bestEl.className = 'speed-best';
    bestEl.textContent = best > 0 ? T('🏆 최고 {n}개', { n: best }) : '';
    var heroIco = document.createElement('div');
    heroIco.className = 'speed-hero-ico';
    heroIco.textContent = '⭕❌';
    card.appendChild(heroIco);
    card.appendChild(h);
    if (best > 0) card.appendChild(bestEl);

    if (pool.length < 4 || Object.keys(meanings).length < 2) {
      var few = document.createElement('div');
      few.className = 'speed-desc';
      few.textContent = T('뜻이 있는 안 외운 항목이 4개 이상 있어야 시작할 수 있어요.');
      card.appendChild(few);
      stage.appendChild(card);
      return;
    }
    var start = document.createElement('button');
    start.type = 'button';
    start.className = 'btn btn-primary speed-start';
    start.textContent = T('시작');
    start.title = T('단어와 뜻이 맞으면 ⭕, 틀리면 ❌ (키보드 ← ❌ · → ⭕)');
    start.addEventListener('click', function () { runSpeed(stage, src, pool, best); });
    card.appendChild(start);
    stage.appendChild(card);
  }

  function runSpeed(stage, src, pool, best) {
    stopSpeed();
    clearChildren(stage);
    var run = {
      timer: null,
      onKey: null,
      deadline: Date.now() + SPEED_SECONDS * 1000,
      correct: 0,
      combo: 0,
      bestCombo: 0,
      answered: 0,
      wrong: [],
      right: [],
      queue: [],
      cur: null,
      lastId: '',
      locked: false
    };
    speedRun = run;

    var card = document.createElement('div');
    card.className = 'lab-card speed-card is-running';
    var top = document.createElement('div');
    top.className = 'speed-top';
    var timeEl = document.createElement('span');
    timeEl.className = 'speed-pill';
    var scoreEl = document.createElement('span');
    scoreEl.className = 'speed-pill is-score';
    var comboEl = document.createElement('span');
    comboEl.className = 'speed-pill is-combo is-hidden';
    top.appendChild(timeEl);
    top.appendChild(comboEl);
    top.appendChild(scoreEl);
    var bar = document.createElement('div');
    bar.className = 'speed-bar';
    var barFill = document.createElement('div');
    barFill.className = 'speed-bar-fill';
    bar.appendChild(barFill);
    var wordEl = document.createElement('div');
    wordEl.className = 'quiz-q speed-word';
    var meanEl = document.createElement('div');
    meanEl.className = 'speed-mean';
    var btns = document.createElement('div');
    btns.className = 'speed-btns';
    var noBtn = document.createElement('button');
    noBtn.type = 'button';
    noBtn.className = 'speed-btn is-no';
    noBtn.setAttribute('aria-label', T('틀림'));
    var yesBtn = document.createElement('button');
    yesBtn.type = 'button';
    yesBtn.className = 'speed-btn is-yes';
    yesBtn.setAttribute('aria-label', T('맞음'));
    [[noBtn, '❌', T('틀려요 ←')], [yesBtn, '⭕', T('맞아요 →')]].forEach(function (b) {
      var ico = document.createElement('span');
      ico.className = 'speed-btn-ico';
      ico.textContent = b[1];
      var lbl = document.createElement('span');
      lbl.className = 'speed-btn-lbl';
      lbl.textContent = b[2];
      b[0].appendChild(ico);
      b[0].appendChild(lbl);
    });
    btns.appendChild(noBtn);
    btns.appendChild(yesBtn);
    var panel = document.createElement('div');
    panel.className = 'speed-panel';
    panel.appendChild(wordEl);
    panel.appendChild(meanEl);
    card.appendChild(top);
    card.appendChild(bar);
    card.appendChild(panel);
    card.appendChild(btns);
    stage.appendChild(card);

    function nextQ() {
      var it;
      // 자주 틀린 항목이 먼저·자주 나오도록 가중 순서로 한 바퀴씩 (바로 직전 항목은 피함)
      if (!run.queue.length) run.queue = weightedPick(src, pool, pool.length);
      if (run.queue.length > 1 && run.queue[0].id === run.lastId) run.queue.push(run.queue.shift());
      it = run.queue.shift();
      run.lastId = it.id;
      var truth = quizBack(src, it);
      var isTrue = Math.random() < 0.5;
      var shown = truth;
      if (!isTrue) {
        var others = pool.filter(function (o) { return quizBack(src, o) !== truth; });
        if (others.length) shown = quizBack(src, others[Math.floor(Math.random() * others.length)]);
        else isTrue = true;
      }
      run.cur = { item: it, isTrue: isTrue, shown: shown };
      wordEl.textContent = quizFront(src, it);
      meanEl.textContent = '= ' + shown;
      card.classList.remove('is-ok', 'is-bad');
      run.locked = false;
    }

    function answer(sayTrue) {
      if (!run.cur || run.locked || speedRun !== run) return;
      run.locked = true;
      run.answered++;
      var ok = sayTrue === run.cur.isTrue;
      if (ok) {
        run.correct++;
        run.combo++;
        if (run.combo > run.bestCombo) run.bestCombo = run.combo;
        run.right.push(run.cur.item);
      } else {
        run.combo = 0;
        run.wrong.push(run.cur.item);
      }
      comboEl.textContent = T('🔥 {n}콤보', { n: run.combo });
      comboEl.classList.toggle('is-hidden', run.combo < 3);
      if (run.combo >= 3) {
        comboEl.classList.remove('is-pop');
        void comboEl.offsetWidth;
        comboEl.classList.add('is-pop');
      }
      // 스피드는 찍기 확률이 50%라 약하게 반영 (틀리면 -1, 맞히면 점수 그대로·출제 시각만 기록)
      if (window.OttSubLab && typeof window.OttSubLab.recordWrongItem === 'function') window.OttSubLab.recordWrongItem(src, run.cur.item, !ok, { light: true });
      if (window.OttSubSfx) window.OttSubSfx.play(ok ? 'correct' : 'wrong');
      card.classList.add(ok ? 'is-ok' : 'is-bad');
      scoreEl.textContent = '✓ ' + run.correct;
      setTimeout(function () { if (speedRun === run) nextQ(); }, ok ? 180 : 420);
    }

    function tick() {
      var left = Math.max(0, run.deadline - Date.now());
      timeEl.textContent = T('⏱ {n}초', { n: Math.ceil(left / 1000) });
      barFill.style.width = (left / (SPEED_SECONDS * 1000) * 100) + '%';
      barFill.classList.toggle('is-warn', left <= 20000 && left > 10000);
      barFill.classList.toggle('is-danger', left <= 10000);
      timeEl.classList.toggle('is-danger', left <= 10000);
      if (left <= 0) finishSpeed(stage, src, run, best);
    }

    run.onKey = function (e) {
      if (state.activeTab !== 'quiz' || e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      if (e.key === 'ArrowLeft' || e.key === 'x' || e.key === 'X') { e.preventDefault(); answer(false); }
      else if (e.key === 'ArrowRight' || e.key === 'o' || e.key === 'O') { e.preventDefault(); answer(true); }
    };
    document.addEventListener('keydown', run.onKey);
    noBtn.addEventListener('click', function () { answer(false); });
    yesBtn.addEventListener('click', function () { answer(true); });
    scoreEl.textContent = '✓ 0';
    nextQ();
    tick();
    try { card.scrollIntoView({ block: 'center' }); } catch (_) {}
    run.timer = setInterval(tick, 200);
  }

  function finishSpeed(stage, src, run, best) {
    stopSpeed();
    if (window.OttSubSfx) window.OttSubSfx.play('complete');
    var pct = run.answered ? Math.round(run.correct / run.answered * 100) : 0;
    if (run.answered > 0) {
      recordQuizLog({ mode: 'speed', source: src, total: run.answered, correct: run.correct, score: pct });
    }
    var isBest = run.correct > best;
    if (isBest) {
      var bestMap = loadJson(LS_SPEED_BEST, {});
      bestMap[src] = run.correct;
      saveJson(LS_SPEED_BEST, bestMap);
    }
    clearChildren(stage);
    var done = document.createElement('div');
    done.className = 'lab-done-box';
    var title = document.createElement('div');
    title.className = 'lab-done-title';
    title.textContent = (isBest ? T('🏆 새 기록! {correct}개 정답 ({answered}문제 · {pct}%)', { correct: run.correct, answered: run.answered, pct: pct }) : T('⏱ 끝! {correct}개 정답 ({answered}문제 · {pct}%)', { correct: run.correct, answered: run.answered, pct: pct }));
    var sub = document.createElement('div');
    sub.className = 'lab-done-sub';
    sub.textContent = isBest
      ? (best > 0 ? T('이전 최고 {n}개를 넘었어요!', { n: best }) : T('첫 기록이에요. 다음엔 더 많이!'))
      : (best - run.correct <= 3 ? T('최고 기록 {n}개 · 거의 다 왔어요!', { n: best }) : T('최고 기록 {n}개', { n: best }));
    if (run.bestCombo >= 3) sub.textContent += ' · ' + T('🔥 최고 {n}콤보', { n: run.bestCombo });
    if (run.answered > 0 && window.OttSubLab && typeof window.OttSubLab.buildScoreSummary === 'function') {
      done.appendChild(window.OttSubLab.buildScoreSummary(run.correct, run.answered));
    }
    done.appendChild(title);
    done.appendChild(sub);
    // 이번 판에 나온 항목 전체: 한 번이라도 틀린 것(✕) 먼저, 모두 맞힌 것(✓) 뒤에
    var seen = {};
    var rows = [];
    run.wrong.forEach(function (it) {
      if (seen[it.id]) return;
      seen[it.id] = true;
      rows.push({ label: quizFront(src, it), sub: quizBack(src, it), ok: false, item: it, kind: src });
    });
    var wrongCount = rows.length;
    run.right.forEach(function (it) {
      if (seen[it.id]) return;
      seen[it.id] = true;
      rows.push({ label: quizFront(src, it), sub: quizBack(src, it), ok: true, item: it, kind: src });
    });
    if (rows.length) {
      var wt = document.createElement('div');
      wt.className = 'lab-done-sub';
      wt.textContent = wrongCount ? T('이번 판에 본 항목 {n}개 · 헷갈린 것 {wrong}개', { n: rows.length, wrong: wrongCount }) : T('이번 판에 본 항목 {n}개 · 모두 맞힘!', { n: rows.length });
      done.appendChild(wt);
      done.appendChild(buildQuizResultList(rows, src));
    }
    var again = document.createElement('button');
    again.type = 'button';
    again.className = 'btn btn-primary';
    again.style.marginTop = '12px';
    again.textContent = T('⚡ 다시 도전');
    again.addEventListener('click', function () { runSpeed(stage, src, speedPool(src), Math.max(best, run.correct)); });
    done.appendChild(again);
    stage.appendChild(done);
  }

  // ── 🎬 작품별 진행률 (통계 탭) ──
  function renderShowProgressCard(host) {
    var map = {};
    var add = function (kind, it) {
      var sh = it.showTitle || '';
      if (!sh || sh === 'AI 추천 단어') return;
      if (!map[sh]) map[sh] = { title: sh, total: 0, done: 0, leftVocab: 0, leftSent: 0 };
      map[sh].total++;
      if (it.mastered) map[sh].done++;
      else if (kind === 'vocab') map[sh].leftVocab++;
      else map[sh].leftSent++;
    };
    state.vocab.forEach(function (it) { add('vocab', it); });
    state.sentences.forEach(function (it) { add('sentences', it); });
    var shows = Object.keys(map).map(function (k) { return map[k]; }).filter(function (s) { return s.total >= 2; });
    if (!shows.length) return;
    shows.sort(function (a, b) { return b.total - a.total; });

    var card = document.createElement('div');
    card.className = 'lab-card st-card show-progress-card';
    var title = document.createElement('div');
    title.className = 'st-title';
    title.textContent = T('작품별 진행률');
    var sub = document.createElement('div');
    sub.className = 'show-prog-sub';
    sub.textContent = T('저장한 단어 · 표현 중 외운 비율입니다. 90%를 넘기면 작품 정복 배지를 받습니다.');
    card.appendChild(title);
    card.appendChild(sub);
    var list = document.createElement('div');
    list.className = 'show-prog-list';
    var LIMIT = 5;
    shows.forEach(function (s, idx) {
      var pct = Math.round(s.done / s.total * 100);
      var row = document.createElement('div');
      row.className = 'show-prog-row' + (idx >= LIMIT ? ' is-hidden' : '') + (pct >= 90 ? ' is-clear' : '');
      var line = document.createElement('div');
      line.className = 'show-prog-line';
      var name = document.createElement('span');
      name.className = 'show-prog-name';
      name.textContent = s.title;
      var num = document.createElement('span');
      num.className = 'show-prog-num';
      num.textContent = s.done + ' / ' + s.total + ' · ' + pct + '%';
      line.appendChild(name);
      line.appendChild(num);
      var barWrap = document.createElement('div');
      barWrap.className = 'show-prog-bar';
      var fill = document.createElement('div');
      fill.className = 'show-prog-fill';
      fill.style.width = pct + '%';
      barWrap.appendChild(fill);
      row.appendChild(line);
      row.appendChild(barWrap);
      if (s.leftVocab + s.leftSent > 0) {
        var go = document.createElement('button');
        go.type = 'button';
        go.className = 'btn btn-sm show-prog-go';
        go.textContent = T('퀴즈 ▶');
        go.title = T('남은 {n}개로 퀴즈', { n: s.leftVocab + s.leftSent });
        go.addEventListener('click', function () {
          state.showFilter = s.title;
          state.langFilter = 'all';
          state.masteryFilter = 'all';
          state.search = '';
          var mSel = document.getElementById('mastery-filter');
          if (mSel) mSel.value = 'all';
          var sIn = document.getElementById('search-input');
          if (sIn) sIn.value = '';
          if (state.quizMode === 'ai' || state.quizMode === 'speak' || state.quizMode === 'scramble') setQuizModeUi('mc');
          setQuizSourceUi(s.leftVocab > 0 ? 'vocab' : 'sentences');
          switchTab('quiz', true);
        });
        line.appendChild(go);
      } else {
        var clear = document.createElement('span');
        clear.className = 'show-prog-clear';
        clear.textContent = T('정복 ✓');
        line.appendChild(clear);
      }
      list.appendChild(row);
    });
    card.appendChild(list);
    if (shows.length > LIMIT) {
      var more = document.createElement('button');
      more.type = 'button';
      more.className = 'btn btn-sm show-prog-more';
      more.textContent = T('작품 {n}개 더 보기', { n: shows.length - LIMIT });
      more.addEventListener('click', function () {
        Array.prototype.slice.call(list.children).forEach(function (r) { r.classList.remove('is-hidden'); });
        more.remove();
      });
      card.appendChild(more);
    }
    // 미션 카드 바로 다음(두 번째)에 끼워 넣어 스크롤 없이 보이게
    var anchor = host.children[1] || null;
    host.insertBefore(card, anchor);
  }

  // ── 모바일 퀴즈: 선택 화면(setup) ↔ 전체 화면 플레이(play). PC 폭에서는 예전처럼 한 화면 ──
  // 미디어 조건은 study.css의 '모바일 퀴즈 화면' 블록과 같아야 함
  var quizMobileMq = window.matchMedia ? window.matchMedia('(max-width: 680px), (pointer: coarse) and (max-height: 500px)') : null;

  function isQuizMobile() { return Boolean(quizMobileMq && quizMobileMq.matches); }

  // 선택 화면이 화면 높이를 넘치면 한 단계씩 압축해 스크롤이 생기지 않게 함 (study.css의 .fit-1 ~ .fit-5)
  var quizFitTimer = null;
  function fitQuizSetup() {
    clearTimeout(quizFitTimer);
    quizFitTimer = setTimeout(function () {
      var body = document.body;
      body.classList.remove('fit-1', 'fit-2', 'fit-3', 'fit-4', 'fit-5');
      if (!body.classList.contains('quiz-setup')) return;
      for (var i = 1; i <= 5; i++) {
        if (document.documentElement.scrollHeight <= window.innerHeight) return;
        body.classList.add('fit-' + i);
      }
    }, 0);
  }
  window.addEventListener('resize', fitQuizSetup);
  // 모바일 카드 탭: 랭킹과 같은 방식으로 남는 높이에 맞춤 (카드 영역이 늘고 줄며, 긴 내용은 카드 안에서 스크롤)
  function fitCardsHeight() {
    fitPaneHeight('tab-stats', 'stats', 'stats-on');
    fitPaneHeight('tab-cards', 'cards', 'cards-on');
  }

  function fitPaneHeight(hostId, tabName, bodyClass) {
    var host = document.getElementById(hostId);
    if (!host) return;
    var on = state.activeTab === tabName && isQuizMobile();
    document.body.classList.toggle(bodyClass, on);
    if (!on) return;
    var nav = document.getElementById('bottom-nav');
    var top = host.getBoundingClientRect().top + window.scrollY;
    var h = Math.max(360, Math.floor(window.innerHeight - top - (nav ? nav.offsetHeight : 0) - 8)) + 'px';
    if (host.style.getPropertyValue('--pane-h') !== h) host.style.setProperty('--pane-h', h);
  }

  // 모바일 랭킹: 머리글과 하단 메뉴 사이 높이에 맞춰 페이지 스크롤이 생기지 않게 함 (목록만 안에서 스크롤)
  function fitRankingHeight() {
    fitCardsHeight();
    var host = document.getElementById('tab-ranking');
    if (!host) return;
    var on = state.activeTab === 'ranking' && isQuizMobile();
    document.body.classList.toggle('ranking-on', on);
    if (!on) return;
    var nav = document.getElementById('bottom-nav');
    var top = host.getBoundingClientRect().top + window.scrollY;
    var h = Math.max(320, Math.floor(window.innerHeight - top - (nav ? nav.offsetHeight : 0) - 8)) + 'px';
    if (host.style.getPropertyValue('--rank-h') !== h) host.style.setProperty('--rank-h', h);
  }
  window.addEventListener('resize', fitRankingHeight);

  // F5 직후처럼 동기화 결과·앱 설치 안내·아이콘이 늦게 들어와 높이가 바뀌면, 카드를 누르기 전에 바로 다시 맞춤
  // (맞춤은 body 클래스만 바꾸므로 main 안을 감시해도 되풀이되지 않음)
  (function () {
    var main = document.querySelector('main.wrap');
    if (!main) return;
    function refit() {
      if (document.body.classList.contains('quiz-setup')) fitQuizSetup();
      if (state.activeTab === 'ranking' || state.activeTab === 'cards' || state.activeTab === 'stats') fitRankingHeight();
    }
    if (window.MutationObserver) new MutationObserver(refit).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    if (window.ResizeObserver) new ResizeObserver(refit).observe(main);
    window.addEventListener('load', refit);
  })();


  function syncQuizScreen() {
    var panel = document.getElementById('tab-quiz');
    if (!panel) return;
    var mobile = isQuizMobile() && state.activeTab === 'quiz';
    var playing = mobile && state.quizScreen === 'play';
    document.body.classList.toggle('quiz-playing', playing);
    panel.classList.toggle('is-setup', mobile && !playing);
    panel.classList.toggle('is-playing', playing);
    var previewMode = state.quizMode;
    applyLearnerQuizDemo();
    Array.prototype.slice.call(panel.querySelectorAll('#quiz-preview .qp-item')).forEach(function (el) {
      el.classList.toggle('is-hidden', el.getAttribute('data-mode') !== previewMode);
    });
    // 작품·상태 필터는 선택 화면에서 '퀴즈 범위' 안으로 옮겨 보여 주고, 벗어나면 제자리로
    var filters = document.getElementById('list-controls');
    var listPanel = document.getElementById('tab-list');
    var modeSeg = document.getElementById('quiz-mode-seg');
    if (filters && listPanel && modeSeg) {
      if (mobile && !playing) {
        if (filters.parentNode !== panel) panel.insertBefore(filters, modeSeg);
      } else if (filters.parentNode === panel) {
        listPanel.parentNode.insertBefore(filters, listPanel);
      }
    }
    document.body.classList.toggle('quiz-setup', mobile && !playing);
    fitQuizSetup();
    var title = document.getElementById('quiz-play-title');
    var active = document.querySelector('#quiz-mode-seg .quiz-mode-tab.is-active .qm-lbl');
    if (title) title.textContent = state.quizSetTag === 'daily3' ? T('오늘의 3개') : (state.quizMode === 'ai' ? T('✨ AI 심화') : (active ? active.textContent : T('퀴즈')));
  }

  // 휴대폰의 뒤로 가기(제스처)가 선택 화면으로 돌아오도록 기록을 하나 쌓음
  function pushQuizPlayHistory() {
    if (!isQuizMobile() || (history.state && history.state.ottsubQuizPlay)) return;
    try { history.pushState({ ottsubQuizPlay: true }, '', window.location.href); } catch (_) {}
  }

  function enterQuizPlay() {
    state.quizScreen = 'play';
    pushQuizPlayHistory();
    buildQuiz(state.quizMode === 'ai' && Boolean(getLocalGeminiConfig().key));
    window.scrollTo(0, 0);
  }

  function exitQuizPlay() {
    state.quizScreen = 'setup';
    buildQuiz();
    window.scrollTo(0, 0);
  }

  async function buildQuiz(triggerAiGeneration) {
    stopSpeed();
    if (window.OttSubStt && typeof window.OttSubStt.stopActive === 'function') window.OttSubStt.stopActive();
    if (window.OttSubLab && typeof window.OttSubLab.stop === 'function') window.OttSubLab.stop();
    var src = document.getElementById('quiz-source').value;
    var scoreEl = document.getElementById('quiz-score');
    var newBtn = document.getElementById('quiz-new-btn');
    if (newBtn) {
      newBtn.textContent = T('🔄 새 문제');
    }
    var stage = document.getElementById('quiz-stage');
    state.quizLogged = false;
    syncQuizScreen();
    if (isQuizMobile() && state.quizScreen !== 'play') {
      // 선택 화면에서는 문제를 만들거나 게임을 시작하지 않음
      state.quizSetTag = '';
      state.quizPreset = null;
      state.quizQuestions = [];
      state.quizLoading = false;
      state.quizError = '';
      if (scoreEl) scoreEl.textContent = '';
      clearChildren(stage);
      syncQuizTypeRow();
      return;
    }
    if (state.quizMode === 'speak') {
      if (scoreEl) scoreEl.classList.add('is-hidden');
      if (window.OttSubLab && typeof window.OttSubLab.renderSpeakQuizInto === 'function') {
        window.OttSubLab.renderSpeakQuizInto(stage, getLabApi(), src);
      } else {
        clearChildren(stage);
        var spErr = document.createElement('div');
        spErr.className = 'empty-box';
        spErr.textContent = T('말하기 모듈을 불러오는 중입니다. 페이지를 새로고침(Ctrl+Shift+R)해 주세요.');
        stage.appendChild(spErr);
      }
      return;
    }
    if (state.quizMode === 'match') {
      if (scoreEl) scoreEl.classList.add('is-hidden');
      if (window.OttSubLab && typeof window.OttSubLab.renderMatchInto === 'function') {
        window.OttSubLab.renderMatchInto(stage, getLabApi(), src);
      } else {
        clearChildren(stage);
        var mErr = document.createElement('div');
        mErr.className = 'empty-box';
        mErr.textContent = T('짝 맞추기 모듈을 불러오는 중입니다. 페이지를 새로고침(Ctrl+Shift+R)해 주세요.');
        stage.appendChild(mErr);
      }
      return;
    }
    if (state.quizMode === 'scramble') {
      if (scoreEl) scoreEl.classList.add('is-hidden');
      if (window.OttSubLab && typeof window.OttSubLab.renderScrambleInto === 'function') {
        window.OttSubLab.renderScrambleInto(stage, getLabApi(), true);
      } else {
        clearChildren(stage);
        var sErr = document.createElement('div');
        sErr.className = 'empty-box';
        sErr.textContent = T('문장 순서 모듈을 불러오는 중입니다. 페이지를 새로고침(Ctrl+Shift+R)해 주세요.');
        stage.appendChild(sErr);
      }
      return;
    }
    if (state.quizMode === 'rain') {
      state.quizSetTag = '';
      state.quizPreset = null;
      if (scoreEl) scoreEl.classList.add('is-hidden');
      if (window.OttSubLab && typeof window.OttSubLab.renderRainInto === 'function') {
        window.OttSubLab.renderRainInto(stage, getLabApi(), src);
      } else {
        clearChildren(stage);
        var rErr = document.createElement('div');
        rErr.className = 'empty-box';
        rErr.textContent = T('단어 비 모듈을 불러오는 중입니다. 페이지를 새로고침(Ctrl+Shift+R)해 주세요.');
        stage.appendChild(rErr);
      }
      return;
    }
    if (state.quizMode === 'speed') {
      state.quizSetTag = '';
      state.quizPreset = null;
      if (scoreEl) scoreEl.classList.add('is-hidden');
      renderSpeedInto(stage, src);
      return;
    }
    if (scoreEl) scoreEl.classList.remove('is-hidden');

    // 오늘의 3단어 등 미리 정한 묶음은 필터와 무관하게 그대로 출제 (한 번만 사용)
    var preset = state.quizPreset;
    state.quizPreset = null;
    state.quizSetTag = preset ? preset.tag : '';
    syncQuizScreen();
    if (preset && state.quizMode === 'mc') {
      state.quizIdx = 0;
      state.quizCorrect = 0;
      state.quizAnswered = 0;
      state.quizResults = [];
      state.quizError = '';
      state.quizLoading = false;
      state.quizQuestions = preset.items.slice();
      state.quizTypes = assignQuizTypes(state.quizQuestions, src, true);
      renderQuiz();
      return;
    }
    state.quizSetTag = '';

    var pool = getFilteredItems(src).filter(function (it) {
      if (state.masteryFilter !== 'mastered' && it.mastered) return false;
      if (state.quizWeakOnly && window.OttSubLab && typeof window.OttSubLab.isWrongItem === 'function') {
        if (!window.OttSubLab.isWrongItem(src, it)) return false;
      }
      var front = src === 'sentences' ? it.sentence : it.word;
      var back = src === 'sentences' ? it.translation : it.korean;
      return Boolean(front && back);
    });
    // 4지선다 유형을 하나로 고른 경우: 그 유형으로 낼 수 있는 항목만
    state.quizEmptyMsg = '';
    if (state.quizMode === 'mc' && quizTypePref === 'cloze') {
      if (src === 'sentences') {
        pool = [];
        state.quizEmptyMsg = T('🎬 대사 빈칸은 단어장 문제에서만 나와요. 위에서 📖 단어장을 고르거나 다른 유형을 선택해 주세요.');
      } else {
        pool = pool.filter(canCloze);
        if (!pool.length) state.quizEmptyMsg = T('🎬 대사 빈칸으로 낼 단어가 없어요. 영상에서 단어를 저장할 때 원래 대사(예문)가 함께 저장된 단어만 빈칸 문제가 됩니다.');
      }
    } else if (state.quizMode === 'mc' && quizTypePref === 'listen' && !canSpeakAloud()) {
      pool = [];
      state.quizEmptyMsg = T('🎧 이 브라우저는 음성 재생을 지원하지 않아 듣기 문제를 낼 수 없어요.');
    }
    state.quizIdx = 0;
    state.quizCorrect = 0;
    state.quizAnswered = 0;
    state.quizResults = [];
    state.quizError = '';

    if (state.quizMode === 'ai') {
      if (!triggerAiGeneration) {
        state.quizLoading = false;
        state.quizQuestions = [];
        renderQuiz();
        return;
      }
      var sample = shuffleCopy(weightedPick(src, pool, 5));
      state.quizQuestions = [];
      if (!sample.length) {
        state.quizLoading = false;
        if (state.quizMode !== 'ai' || (isQuizMobile() && state.quizScreen !== 'play')) return;
        renderQuiz();
        return;
      }
      state.quizLoading = true;
      renderQuiz();
      try {
        var rows = sample.map(function (it, idx) {
          var w = src === 'sentences' ? it.sentence : it.word;
          var m = src === 'sentences' ? it.translation : it.korean;
          return (idx + 1) + '. ' + w + ' — 뜻: ' + m + (it.sentenceZh ? ' (예문: ' + it.sentenceZh + ')' : '');
        }).join('\n');
        // '내 언어'가 한국어가 아닌 학습자: 항목이 한국어(또는 모름)면 한국어 퀴즈, 다른 언어면 그 언어 퀴즈 — 설명은 내 언어로 (돌려받는 칸은 같음)
        var I18 = globalThis.OttSubI18n;
        var exL = I18 && I18.learnsKorean && I18.learnsKorean()
          ? ({ en: 'English', ja: 'Japanese', 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese' })[I18.lang()] || 'English'
          : '';
        var quizLangs = [];
        sample.forEach(function (it) { var l = String(it.lang || '').split('-')[0]; if (l && l !== 'auto' && quizLangs.indexOf(l) < 0) quizLangs.push(l); });
        var learnKo = !quizLangs.length || (quizLangs.length === 1 && quizLangs[0] === 'ko');
        var prompt = exL && !learnKo
          ? 'You write a nuance and context quiz for a learner whose own language is ' + exL + '. Each item is in the language the learner is studying (' + quizLangs.join(', ') + ').\n' +
            'Write ONE 4-choice review question for each item below (' + sample.length + ' questions in all) and return JSON only.\n' +
            'Rules:\n' +
            '1. "question": a natural sentence in the item\'s own language with a blank (____) where the target word or expression belongs (in the form the sentence needs), or a short real-life situation question; you may add a short ' + exL + ' hint in parentheses.\n' +
            '2. "choices": 4 options in the same language and part of speech (or sentence form) as the target. The 3 wrong ones must be genuinely confusing: synonyms with a different nuance or collocation, look-alike or sound-alike words, or options that seem plausible but fail the context.\n' +
            '3. "answerIndex": index of the correct option (0-3).\n' +
            '4. "explanation": 1-2 ' + exL + ' sentences on why the answer is right and how it differs from the most confusing wrong option.\n' +
            'Return JSON: {"questions":[{"question":"...","choices":["a","b","c","d"],"answerIndex":0,"explanation":"...","speak":"text in the item\'s language","lang":"language code such as es"}]}\n' +
            'Items (word — meaning):\n' + rows
          : exL
          ? 'You write a Korean nuance and context quiz for a learner of Korean whose own language is ' + exL + '.\n' +
            'Write ONE 4-choice review question for each item below (' + sample.length + ' questions in all) and return JSON only.\n' +
            'Rules:\n' +
            '1. "question": a natural Korean sentence with a blank (____) where the target word or expression belongs (conjugated with the right particles), or a short real-life situation question; you may add a short ' + exL + ' hint in parentheses.\n' +
            '2. "choices": 4 Korean options of the same part of speech (or sentence form) as the target. The 3 wrong ones must be genuinely confusing: synonyms with a different nuance or collocation, look-alike or sound-alike words, or options that seem plausible but fail the context.\n' +
            '3. "answerIndex": index of the correct option (0-3).\n' +
            '4. "explanation": 1-2 ' + exL + ' sentences on why the answer is right and how it differs from the most confusing wrong option.\n' +
            'Return JSON: {"questions":[{"question":"...","choices":["a","b","c","d"],"answerIndex":0,"explanation":"...","speak":"Korean text","lang":"ko"}]}\n' +
            'Items (word — meaning):\n' + rows
          : '당신은 한국인 학습자를 위한 외국어 뉘앙스·문맥 퀴즈 출제자입니다.\n' +
          '아래 학습 항목으로 각각 1문제씩(총 ' + sample.length + '문제) 4지선다 복습 퀴즈를 JSON으로만 작성하세요.\n' +
          '출제 규칙:\n' +
          '1. "question": 대상 표현/단어가 들어갈 자연스러운 문맥 빈칸(____) 문장 또는 실제 회화 상황 질문(한국어 번역 힌트를 짧게 괄호로 병기 가능).\n' +
          '2. "choices": 반드시 대상과 같은 언어·같은 품사(또는 문장 형태)의 4개 선지를 작성하세요.\n' +
          '   오답 3개는 단순 무작위 단어가 아니라 학습자가 실제로 헷갈릴 만한 유의어(뉘앙스·연어 차이), 형태/발음이 비슷한 단어(유사 한자·철자), 또는 얼핏 그럴듯하지만 문맥에 어긋나는 표현으로 구성하세요.\n' +
          '3. "answerIndex": 정답 선지 인덱스(0~3).\n' +
          '4. "explanation": 정답이 왜 맞는지 + 가장 헷갈리는 오답과의 뉘앙스 차이를 한국어 1~2문장으로 핵심 설명.\n' +
          '반환 JSON 형식: {"questions":[{"question":"...","choices":["선지1","선지2","선지3","선지4"],"answerIndex":0,"explanation":"...","speak":"원어 텍스트","lang":"zh"}]}\n' +
          '학습 항목:\n' + rows;
        // 프로필의 언어 수준(설정 › 프로필)이 있으면 그 수준에 맞춰 문장 · 오답 · 설명 난이도 조절 (없으면 예전처럼)
        var CC = globalThis.OttSubChatCore;
        if (CC && typeof CC.quizLevelNote === 'function') {
          var lvList = loadJson(LS_LEARNER_LEVELS, []);
          prompt += CC.quizLevelNote(Array.isArray(lvList) ? lvList : [], exL && learnKo ? ['ko'] : sample.map(function (it) { return it.lang; }));
        }
        var raw = await callGeminiApi(prompt, true, quizLangs.length === 1 ? quizLangs[0] : '');
        var cleaned = String(raw || '').trim()
          .replace(/^```(?:json)?\s*/i, '')
          .replace(/\s*```$/i, '')
          .trim();
        var parsed;
        try {
          parsed = JSON.parse(cleaned);
        } catch (_) {
          var arrStart = cleaned.indexOf('[');
          var arrEnd = cleaned.lastIndexOf(']');
          var objStart = cleaned.indexOf('{');
          var objEnd = cleaned.lastIndexOf('}');
          if (arrStart !== -1 && arrEnd > arrStart && (objStart === -1 || arrStart < objStart)) {
            parsed = JSON.parse(cleaned.slice(arrStart, arrEnd + 1));
          } else if (objStart !== -1 && objEnd > objStart) {
            parsed = JSON.parse(cleaned.slice(objStart, objEnd + 1));
          } else {
            throw new Error(T('JSON 응답 파싱 실패'));
          }
        }
        var rawQuestions = Array.isArray(parsed)
          ? parsed
          : (parsed && Array.isArray(parsed.questions) ? parsed.questions : null);
        if (!rawQuestions) throw new Error(T('퀴즈 형식 오류'));
        state.quizQuestions = rawQuestions.filter(function (q) {
          return q && q.question && Array.isArray(q.choices) && q.choices.length >= 2;
        }).map(function (q, idx) {
          var seenChoice = {};
          var deduped = [];
          q.choices.forEach(function (c) {
            var s = String(c || '').trim();
            if (!s || seenChoice[s]) return;
            seenChoice[s] = true;
            deduped.push(s);
          });
          var opts = deduped.slice(0, 4);
          var rawAns = Math.min(Math.max(0, Number(q.answerIndex) || 0), Math.max(0, opts.length - 1));
          var tagged = opts.map(function (text, i) { return { text: text, isAns: i === rawAns }; });
          for (var k = tagged.length - 1; k > 0; k--) {
            var rIdx = Math.floor(Math.random() * (k + 1));
            var tmp = tagged[k];
            tagged[k] = tagged[rIdx];
            tagged[rIdx] = tmp;
          }
          var ansIdx = 0;
          var shuffledChoices = tagged.map(function (t, i) {
            if (t.isAns) ansIdx = i;
            return t.text;
          });
          return {
            isAi: true,
            question: String(q.question),
            choices: shuffledChoices,
            answerIndex: ansIdx,
            explanation: String(q.explanation || ''),
            speak: String(q.speak || (sample[idx] ? (src === 'sentences' ? sample[idx].sentence : sample[idx].word) : '')),
            lang: String((sample[idx] && sample[idx].lang) || q.lang || 'en'),
            item: sample[idx] || null,
            kind: src
          };
        });
      } catch (err) {
        state.quizError = T('AI 퀴즈 생성 실패: {v}', { v: (err && err.message) || T('오류') });
        state.quizQuestions = [];
      } finally {
        state.quizLoading = false;
        if (state.quizMode !== 'ai' || (isQuizMobile() && state.quizScreen !== 'play')) return;
        renderQuiz();
      }
      return;
    }

    state.quizLoading = false;
    // 자주 틀린 항목일수록 잘 뽑히게(가중 무작위), 순서는 다시 섞음
    state.quizQuestions = shuffleCopy(weightedPick(src, pool, 10));
    state.quizTypes = state.quizMode === 'mc' ? assignQuizTypes(state.quizQuestions, src, false) : [];
    renderQuiz();
  }

  function renderQuiz() {
    syncQuizTypeRow();
    var src = document.getElementById('quiz-source').value;
    var stage = document.getElementById('quiz-stage');
    state.quizLogged = false;
    var scoreEl = document.getElementById('quiz-score');
    clearChildren(stage);

    var qs = state.quizQuestions;
    scoreEl.textContent = qs.length ? (state.quizCorrect + ' / ' + state.quizAnswered) : '';
    appendShowFilterChip(stage);

    if (state.quizLoading) {
      var loadBox = document.createElement('div');
      loadBox.className = 'empty-box';
      loadBox.textContent = T('✨ Gemini가 문맥 기반 AI 복습 퀴즈를 출제 중입니다...');
      stage.appendChild(loadBox);
      return;
    }

    if (state.quizError) {
      var errBox = document.createElement('div');
      errBox.className = 'empty-box';
      errBox.textContent = state.quizError;
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-primary btn-sm';
      retryBtn.style.marginTop = '10px';
      retryBtn.textContent = T('다시 시도');
      retryBtn.addEventListener('click', buildQuiz);
      errBox.appendChild(document.createElement('br'));
      errBox.appendChild(retryBtn);
      stage.appendChild(errBox);
      return;
    }

    if (!qs.length) {
      if (state.quizMode === 'ai') {
        var aiIntro = document.createElement('div');
        aiIntro.className = 'empty-box';
        var hasKey = Boolean(getLocalGeminiConfig().key);
        var introTitle = document.createElement('div');
        introTitle.style.cssText = 'font-size:15.5px; font-weight:800; color:var(--text); margin-bottom:6px;';
        introTitle.textContent = T('✨ AI 심화 문제 (문맥·뉘앙스)');
        var introDesc = document.createElement('div');
        introDesc.style.cssText = 'font-size:13px; color:var(--muted); margin-bottom:14px; line-height:1.55;';
        if (!hasKey) {
          introDesc.textContent = T('무료 개인 Gemini API 키를 연결하면 저장한 단어·표현을 바탕으로 실제 회화 문맥 빈칸 문제와 헷갈리는 유의어 뉘앙스 해설까지 받아볼 수 있어요. (API 키는 이 기기에만 저장됩니다)');
          var goAiBtn = document.createElement('a');
          goAiBtn.className = 'btn btn-primary';
          goAiBtn.href = './settings.html#ai';
          goAiBtn.textContent = T('⚙️ Gemini API 키 연결하기');
          aiIntro.appendChild(introTitle);
          aiIntro.appendChild(introDesc);
          aiIntro.appendChild(goAiBtn);
        } else {
          introDesc.textContent = T('기본 4지선다보다 한 단계 어려운 문제예요. 현재 덱에서 5개를 뽑아 개인 Gemini API 키로 문맥 빈칸·헷갈리는 유의어 문제와 해설을 만듭니다. (버튼을 누를 때만 토큰 사용)');
          var genAiBtn = document.createElement('button');
          genAiBtn.type = 'button';
          genAiBtn.className = 'btn btn-primary';
          genAiBtn.textContent = T('✨ AI 심화 문제 5개 만들기');
          genAiBtn.addEventListener('click', function () { buildQuiz(true); });
          aiIntro.appendChild(introTitle);
          aiIntro.appendChild(introDesc);
          aiIntro.appendChild(genAiBtn);
        }
        stage.appendChild(aiIntro);
        return;
      }
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = state.quizEmptyMsg || T('복습할 안 외운 항목이 없습니다. (외움 표시한 항목은 퀴즈에서 빠집니다)');
      stage.appendChild(empty);
      return;
    }

    if (state.quizIdx >= qs.length) {
      var pct = qs.length > 0 ? Math.round((state.quizCorrect / qs.length) * 100) : 0;
      var isDaily = state.quizSetTag === 'daily3';
      if (!state.quizLogged) {
        state.quizLogged = true;
        if (window.OttSubSfx) window.OttSubSfx.play('complete');
        recordQuizLog({
          mode: state.quizMode,
          source: src,
          total: qs.length,
          correct: state.quizCorrect,
          score: pct
        });
        if (isDaily) finishDaily3(qs);
      }
      var done = document.createElement('div');
      done.className = 'lab-done-box';
      var title = document.createElement('div');
      title.className = 'lab-done-title';
      title.textContent = isDaily
        ? (src === 'sentences' ? T('오늘의 3표현 완료! ({correct} / {shuffledCount})', { correct: state.quizCorrect, shuffledCount: qs.length }) : T('오늘의 3단어 완료! ({correct} / {shuffledCount})', { correct: state.quizCorrect, shuffledCount: qs.length }))
        : T('🎉 퀴즈 세트 완료! ({correct} / {total} · {pct}%)', { correct: state.quizCorrect, total: qs.length, pct: pct });
      var subMsg = document.createElement('div');
      subMsg.className = 'lab-done-sub';
      subMsg.textContent = isDaily ? T('오늘도 한 번 더 봤어요. 조금 더 해 볼까요?') : T('이번 세트 결과 요약');
      if (window.OttSubLab && typeof window.OttSubLab.buildScoreSummary === 'function') {
        done.appendChild(window.OttSubLab.buildScoreSummary(state.quizCorrect, qs.length));
      }
      done.appendChild(title);
      done.appendChild(subMsg);

      var results = Array.isArray(state.quizResults) ? state.quizResults : [];
      if (results.length > 0) done.appendChild(buildQuizResultList(results, src));

      var again = document.createElement('button');
      again.type = 'button';
      again.className = 'btn btn-primary';
      again.style.marginTop = '12px';
      again.textContent = isDaily ? T('3개 더') : T('🔄 새 문제');
      again.addEventListener('click', function () {
        if (isDaily) startDaily3(true);
        else buildQuiz(state.quizMode === 'ai');
      });
      done.appendChild(again);
      if (!isDaily && state.quizMode === 'mc') {
        var aiNext = document.createElement('button');
        aiNext.type = 'button';
        aiNext.className = 'btn';
        aiNext.style.cssText = 'margin-top:12px;margin-left:8px;';
        aiNext.textContent = T('✨ AI 심화 문제로');
        aiNext.title = T('한 단계 어려운 문제: Gemini가 문맥·뉘앙스를 묻는 문제와 해설을 만듭니다 (Gemini API 키 필요)');
        aiNext.addEventListener('click', goAiQuiz);
        done.appendChild(aiNext);
      }
      if (isDaily) {
        var back = document.createElement('button');
        back.type = 'button';
        back.className = 'btn';
        back.style.cssText = 'margin-top:12px;margin-left:8px;';
        back.textContent = T('목록으로');
        back.addEventListener('click', function () {
          state.quizSetTag = '';
          switchTab(src === 'sentences' ? 'sentences' : 'vocab');
        });
        done.appendChild(back);
      }
      stage.appendChild(done);
      return;
    }

    var q = qs[state.quizIdx];
    if (q.isAi) {
      var aiMeta = document.createElement('div');
      aiMeta.className = 'quiz-meta';
      aiMeta.textContent = T('✨ AI 문제 {i} / {total}', { i: state.quizIdx + 1, total: qs.length });
      stage.appendChild(aiMeta);
      if (window.OttSubLab && typeof window.OttSubLab.buildProgressBar === 'function') {
        stage.appendChild(window.OttSubLab.buildProgressBar(state.quizIdx, qs.length));
      }

      var aiQEl = document.createElement('div');
      aiQEl.className = 'quiz-q';
      aiQEl.style.fontSize = '17px';
      aiQEl.style.lineHeight = '1.5';
      aiQEl.textContent = q.question;
      stage.appendChild(aiQEl);

      if (q.speak) {
        var aiSub = document.createElement('div');
        aiSub.className = 'quiz-sub';
        var aiSpk = document.createElement('button');
        aiSpk.type = 'button';
        aiSpk.className = 'btn btn-sm';
        setSpeakerButtonContent(aiSpk, T('원어 발음 듣기'));
        aiSpk.addEventListener('click', function () { speakText(q.speak, q.lang); });
        aiSub.appendChild(aiSpk);
        stage.appendChild(aiSub);
      }

      var aiOpts = document.createElement('div');
      aiOpts.className = 'quiz-opts';
      var aiLocked = false;
      var expDiv = document.createElement('div');
      expDiv.className = 'ai-quiz-exp is-hidden';
      var nextWrap = document.createElement('div');
      nextWrap.style.cssText = 'margin-top:10px;text-align:center;';
      nextWrap.className = 'is-hidden';
      var nextAiBtn = document.createElement('button');
      nextAiBtn.type = 'button';
      nextAiBtn.className = 'btn btn-primary btn-sm';
      nextAiBtn.textContent = state.quizIdx + 1 < qs.length ? T('다음 문제 →') : T('결과 보기 →');
      nextAiBtn.addEventListener('click', function () {
        state.quizIdx++;
        renderQuiz();
      });
      nextWrap.appendChild(nextAiBtn);

      q.choices.forEach(function (ch, cIdx) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt';
        btn.textContent = ch;
        btn.addEventListener('click', function () {
          if (aiLocked) return;
          aiLocked = true;
          state.quizAnswered++;
          var ok = cIdx === q.answerIndex;
          if (ok) state.quizCorrect++;
          if (window.OttSubSfx) window.OttSubSfx.play(ok ? 'correct' : 'wrong');
          if (!Array.isArray(state.quizResults)) state.quizResults = [];
          state.quizResults.push({ isAi: true, label: q.question, sub: T('정답: {v}', { v: q.choices[q.answerIndex] || '' }), ok: ok, item: q.item || null, kind: q.kind || src });
          Array.prototype.slice.call(aiOpts.children).forEach(function (b, bi) {
            if (bi === q.answerIndex) b.classList.add('is-correct');
            else if (b === btn && !ok) b.classList.add('is-wrong');
          });
          if (q.speak && readAnswerAloud()) setTimeout(function () { speakText(q.speak, q.lang); }, 300);
          scoreEl.textContent = state.quizCorrect + ' / ' + state.quizAnswered;
          if (q.explanation) {
            renderFormattedAiText(expDiv, (ok ? T('**✓ 정답!** ') : T('**✗ 오답** · ')) + q.explanation);
            expDiv.classList.remove('is-hidden');
          }
          nextWrap.classList.remove('is-hidden');
        });
        aiOpts.appendChild(btn);
      });
      stage.appendChild(aiOpts);
      stage.appendChild(expDiv);
      stage.appendChild(nextWrap);
      return;
    }
    var front = src === 'sentences' ? q.sentence : q.word;
    var answer = src === 'sentences' ? q.translation : q.korean;

    var meta = document.createElement('div');
    meta.className = 'quiz-meta';
    var qType = state.quizMode === 'mc' ? (state.quizTypes[state.quizIdx] || 'meaning') : '';
    // 빈칸 문제가 정해진 뒤 단어·대사가 편집돼 더는 빈칸을 만들 수 없으면 뜻 고르기로 대체
    var clozeText = qType === 'cloze' ? clozeSentence(q) : '';
    if (qType === 'cloze' && !clozeText) qType = 'meaning';
    var clozeOpts = qType === 'cloze' ? clozeDistractors(q) : [];
    if (qType === 'cloze' && clozeOpts.length < 3) qType = 'meaning';
    if (qType === 'listen' && !canSpeakAloud()) qType = 'meaning';
    meta.textContent = (state.quizSetTag === 'daily3' ? (src === 'sentences' ? T('오늘의 3표현') : T('오늘의 3단어')) + ' · ' : '') +
      T('문제 {i} / {total}', { i: state.quizIdx + 1, total: qs.length }) +
      (qType && qType !== 'meaning' ? ' · ' + QUIZ_TYPE_LABEL[qType] : '') +
      (q.showTitle ? ' · ' + q.showTitle : '');
    stage.appendChild(meta);
    if (window.OttSubLab && typeof window.OttSubLab.buildProgressBar === 'function') {
      stage.appendChild(window.OttSubLab.buildProgressBar(state.quizIdx, qs.length));
    }

    if (state.quizMode === 'mc') {
      var qEl = document.createElement('div');
      qEl.className = 'quiz-q' + (qType === 'cloze' ? ' is-cloze' : '') + (qType === 'listen' ? ' is-listen' : '');
      var sub = document.createElement('div');
      sub.className = 'quiz-sub';
      var correctText = answer;
      var choiceTexts;
      var revealAfter = null;

      if (qType === 'cloze') {
        clozeText.split('＿＿＿').forEach(function (part, pi) {
          if (pi > 0) {
            var blank = document.createElement('span');
            blank.className = 'cloze-blank';
            blank.setAttribute('aria-label', T('빈칸'));
            qEl.appendChild(blank);
          }
          if (part) qEl.appendChild(document.createTextNode(part));
        });
        if (q.sentenceKo) {
          var hint = document.createElement('span');
          hint.className = 'quiz-cloze-hint';
          hint.textContent = '💬 ' + q.sentenceKo;
          sub.appendChild(hint);
        }
        var askCloze = document.createElement('span');
        askCloze.className = 'quiz-cloze-ask';
        askCloze.textContent = T('빈칸에 들어갈 단어는?');
        sub.appendChild(askCloze);
        correctText = front;
        choiceTexts = shuffleCopy([front].concat(clozeOpts));
        revealAfter = function () {
          qEl.textContent = q.sentenceZh;
        };
      } else {
        if (qType === 'listen') {
          qEl.textContent = T('🎧 듣고 뜻을 고르세요');
          var playBtn = document.createElement('button');
          playBtn.type = 'button';
          playBtn.className = 'btn btn-primary';
          setSpeakerButtonContent(playBtn, T('다시 듣기'));
          playBtn.addEventListener('click', function () { speakText(front, q.lang); });
          var peekBtn = document.createElement('button');
          peekBtn.type = 'button';
          peekBtn.className = 'btn btn-sm';
          peekBtn.textContent = T('🙈 소리 없이 글자로 보기');
          peekBtn.addEventListener('click', function () {
            qEl.className = 'quiz-q';
            qEl.textContent = front;
            peekBtn.remove();
          });
          sub.appendChild(playBtn);
          sub.appendChild(peekBtn);
          revealAfter = function () {
            qEl.className = 'quiz-q';
            qEl.textContent = front;
            if (peekBtn.parentNode) peekBtn.remove();
          };
        } else {
          qEl.textContent = front;
          var spBtn = document.createElement('button');
          spBtn.type = 'button';
          spBtn.className = 'btn btn-sm';
          setSpeakerButtonContent(spBtn, T('발음 듣기'));
          spBtn.addEventListener('click', function () { speakText(front, q.lang); });
          sub.appendChild(spBtn);
        }
        var allPool = getActiveList(src).map(function (it) {
          return quizBack(src, it);
        }).filter(function (m) { return m && m !== answer; });
        var distractors = shuffleCopy(Array.from(new Set(allPool))).slice(0, 3);
        choiceTexts = shuffleCopy([answer].concat(distractors));
      }
      stage.appendChild(qEl);
      stage.appendChild(sub);

      var optsWrap = document.createElement('div');
      optsWrap.className = 'quiz-opts';
      var locked = false;

      choiceTexts.forEach(function (ch) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'quiz-opt';
        btn.textContent = ch;
        btn.addEventListener('click', function () {
          if (locked) return;
          locked = true;
          state.quizAnswered++;
          var ok = ch === correctText;
          if (ok) state.quizCorrect++;
          if (window.OttSubSfx) window.OttSubSfx.play(ok ? 'correct' : 'wrong');
          if (window.OttSubLab && typeof window.OttSubLab.recordWrongItem === 'function') {
            window.OttSubLab.recordWrongItem(src, q, !ok);
          }
          if (!Array.isArray(state.quizResults)) state.quizResults = [];
          state.quizResults.push({ label: front, sub: answer, ok: ok, item: q, kind: src });
          Array.prototype.slice.call(optsWrap.children).forEach(function (b) {
            if (b.textContent === correctText) b.classList.add('is-correct');
            else if (b === btn && !ok) b.classList.add('is-wrong');
          });
          scoreEl.textContent = state.quizCorrect + ' / ' + state.quizAnswered;
          if (revealAfter) revealAfter();
          // 답을 고르면 원어를 한 번 읽어 주고, 다 읽은 뒤(최소 표시 시간도 지난 뒤) 다음 문제로
          var minShow = qType === 'cloze' ? 1700 : (qType === 'listen' ? 1300 : 950);
          var idxAtAnswer = state.quizIdx;
          var shownEnough = false;
          var spoken = !readAnswerAloud();
          var advance = function () {
            if (!shownEnough || !spoken || state.quizIdx !== idxAtAnswer || state.quizQuestions !== qs) return;
            state.quizIdx++;
            renderQuiz();
          };
          setTimeout(function () { shownEnough = true; advance(); }, minShow);
          if (!spoken) {
            // 효과음과 겹치지 않게 살짝 늦게, 음성이 끝나지 않아도 일정 시간(긴 문장은 더 길게) 뒤엔 넘어감
            setTimeout(function () {
              speakText(front, q.lang, function () { setTimeout(function () { spoken = true; advance(); }, 250); });
            }, 300);
            setTimeout(function () { spoken = true; advance(); }, Math.min(9000, 3000 + String(front).length * 150));
          }
        });
        optsWrap.appendChild(btn);
      });
      stage.appendChild(optsWrap);
      if (qType === 'listen' && (!window.OttSubSfx || typeof window.OttSubSfx.getPref !== 'function' || window.OttSubSfx.getPref('dictationAutoPlay'))) {
        speakText(front, q.lang);
      }
    }
  }

  async function addRecommendedWordToCloud(rw) {
    if (!rw || !rw.word) return false;
    var s = await ensureSession();
    if (!s) { showToast(T('로그인이 필요합니다')); return false; }
    var cid = 'rec_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
    var nowIso = new Date().toISOString();
    var row = {
      user_id: s.user.id,
      client_id: cid,
      word: String(rw.word || '').trim(),
      lang: normalizeLangKey(rw.lang),
      simplified: String(rw.word || '').trim(),
      traditional: String(rw.word || '').trim(),
      pinyin: String(rw.reading || '').trim(),
      korean: String(rw.korean || '').trim(),
      english: [],
      sentence_zh: String(rw.example || '').trim(),
      sentence_ko: '',
      show_title: 'AI 추천 단어',
      mastered: false,
      saved_at: nowIso,
      updated_at: nowIso
    };
    var res = await restFetch('vocab_items', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: [row]
    });
    if (!res.ok) {
      showToast(T('단어 저장 실패: {v}', { v: res.error || T('오류') }));
      return false;
    }
    var savedRow = Array.isArray(res.data) && res.data[0] ? res.data[0] : row;
    state.vocab.unshift(mapVocabRow(savedRow));
    saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
    renderStatsAndFilters();
    showToast(T('"{word}" 단어장에 저장됨 ✓', { word: row.word }));
    return true;
  }

  function getLabApi() {
    return {
      getData: function () {
        var C = window.OttSubCards;
        var cardInfo = C && typeof C.getStatsInfo === 'function' ? C.getStatsInfo() : { srs: null, today: 0 };
        return {
          vocab: state.vocab,
          sentences: state.sentences,
          langFilter: state.langFilter,
          masteryFilter: state.masteryFilter,
          weakOnly: state.quizWeakOnly,
          quizLog: state.quizLog,
          cardSrs: cardInfo.srs,
          cardToday: cardInfo.today
        };
      },
      speakText: speakText,
      toggleMastered: function (kind, item) { return toggleMastered(kind, item); },
      recordQuizLog: recordQuizLog,
      getProfile: function () { return getRankingApi().getProfile(); },
      hasGeminiKey: function () { return Boolean(getLocalGeminiConfig().key); },
      callGeminiApi: callGeminiApi,
      addRecommendedWord: addRecommendedWordToCloud
    };
  }

  function renderStatsTab() {
    var statsHost = document.getElementById('tab-stats');
    if (!statsHost) return;
    if (window.OttSubLab && typeof window.OttSubLab.renderStatsInto === 'function') {
      window.OttSubLab.renderStatsInto(statsHost, getLabApi());
      renderShowProgressCard(statsHost);
    } else {
      clearChildren(statsHost);
      var box = document.createElement('div');
      box.className = 'empty-box';
      box.textContent = T('학습 통계 모듈을 새로 불러오는 중입니다. 페이지를 한 번 새로고침해 주세요.');
      statsHost.appendChild(box);
    }
  }

  async function syncTodayRankingStats(explicitRows) {
    try {
      if (!window.OttSubRanking) return false;
      var s = await ensureSession();
      if (!s || !s.user || !s.user.id) return false;
      var statsData = {
        vocab: state.vocab,
        sentences: state.sentences,
        quizLog: state.quizLog,
        cardDaily: loadJson('ottsub_cards_daily', null)
      };
      var rows = explicitRows || (window.OttSubRanking.computeRecentStatsRows
        ? window.OttSubRanking.computeRecentStatsRows(statsData, 7)
        : window.OttSubRanking.computeTodayStatsRows(statsData));
      if (!rows || rows.length === 0) return true;
      // 1순위: 항목별 greatest 병합 RPC (최근 7일 백필 지원, 기존 값을 줄이지 않음)
      var rpc = await restFetch('rpc/upsert_my_daily_stats', {
        method: 'POST',
        body: { p_rows: rows }
      });
      if (rpc && rpc.ok) return true;
      if (!rpc || rpc.status !== 404) return false;
      // RPC 미배포(404) 시: 덮어쓰기 방식이라 오늘 행만 업로드
      var nd = new Date();
      var todayStr = nd.getFullYear() + '-' + String(nd.getMonth() + 1).padStart(2, '0') + '-' + String(nd.getDate()).padStart(2, '0');
      rows = rows.filter(function (r) { return r && r.study_date === todayStr; });
      if (rows.length === 0) return true;
      var nowIso = new Date().toISOString();
      var body = rows.map(function (r) {
        return Object.assign({ user_id: s.user.id, updated_at: nowIso }, r);
      });
      var res = await restFetch('daily_study_stats?on_conflict=user_id,study_date,lang', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
        body: body
      });
      return Boolean(res && res.ok);
    } catch (_) {
      return false;
    }
  }

  function getRankingApi() {
    return {
      // 닉네임 · 캐릭터 · 랭킹 공개는 설정 › 프로필(settings.html#profile)에서만 — 랭킹 화면은 순위만
      profileInSettings: true,
      profileHidden: true,
      openProfileSettings: function () { window.location.href = './settings.html#profile'; },
      isSignedIn: function () { return Boolean(state.session && state.session.user && state.session.user.id); },
      getStatsData: function () {
        return {
          vocab: state.vocab,
          sentences: state.sentences,
          quizLog: state.quizLog,
          cardDaily: loadJson('ottsub_cards_daily', null)
        };
      },
      getProfile: async function () {
        var s = await ensureSession();
        if (!s || !s.user || !s.user.id) return { ok: false, error: T('로그인 필요') };
        var res = await restFetch('user_profiles?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1');
        if (!res.ok) return { ok: false, error: res.error };
        var row = Array.isArray(res.data) && res.data[0] ? res.data[0] : null;
        return {
          ok: true,
          profile: row ? {
            nickname: row.nickname || '',
            avatar: row.avatar || '🐳',
            showInRanking: row.show_in_ranking === true
          } : null
        };
      },
      saveProfile: async function (prof) {
        var s = await ensureSession();
        if (!s || !s.user || !s.user.id) return { ok: false, error: T('로그인 필요') };
        var res = await restFetch('user_profiles?on_conflict=user_id', {
          method: 'POST',
          headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
          body: [{
            user_id: s.user.id,
            nickname: String(prof.nickname || '').trim().slice(0, 16),
            avatar: String(prof.avatar || '🐳'),
            show_in_ranking: prof.showInRanking === true,
            updated_at: new Date().toISOString()
          }]
        });
        return res.ok ? { ok: true } : { ok: false, error: res.error };
      },
      syncTodayStats: syncTodayRankingStats,
      fetchLeaderboard: async function (params) {
        var res = await restFetch('rpc/get_leaderboard', {
          method: 'POST',
          body: {
            p_period: params.period || 'daily',
            p_lang: params.lang || 'all',
            p_category: params.category || 'total',
            p_today: params.today || window.OttSubRanking.formatLocalDay(new Date()),
            p_limit: params.limit || 20
          }
        });
        return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, error: res.error };
      },
      fetchPopularShows: async function (params) {
        var p = params || {};
        var res = await restFetch('rpc/popular_shows', {
          method: 'POST',
          body: { p_platform: p.platform || 'all', p_lang: p.lang || 'all', p_days: p.days || 30, p_limit: p.limit || 10 }
        });
        return res.ok ? { ok: true, rows: Array.isArray(res.data) ? res.data : [] } : { ok: false, error: res.error };
      }
    };
  }

  function renderRankingTab() {
    var host = document.getElementById('tab-ranking');
    if (!host) return;
    if (window.OttSubRanking && typeof window.OttSubRanking.renderRankingInto === 'function') {
      window.OttSubRanking.renderRankingInto(host, getRankingApi());
    } else {
      clearChildren(host);
      var box = document.createElement('div');
      box.className = 'empty-box';
      box.textContent = T('랭킹 모듈을 불러오는 중입니다. 페이지를 한 번 새로고침해 주세요.');
      host.appendChild(box);
    }
  }

  function lastStudySub() {
    var v = '';
    try { v = localStorage.getItem(LS_STUDY_SUB) || ''; } catch (_) {}
    return STUDY_SUBS.indexOf(v) !== -1 ? v : 'quiz';
  }

  function syncStudySubSeg(tab) {
    var seg = document.getElementById('study-sub-seg');
    if (!seg) return;
    seg.classList.toggle('is-hidden', STUDY_SUBS.indexOf(tab) === -1);
    Array.prototype.slice.call(seg.querySelectorAll('.study-sub-btn')).forEach(function (b) {
      var on = b.getAttribute('data-sub') === tab;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function switchTab(tab, playQuiz) {
    if (tab === 'lab') tab = 'stats';
    if (tab === 'study') tab = lastStudySub();
    // ☰ 메뉴의 공부(#learn)는 채팅이 따로 있어서 퀴즈 · 카드 중 마지막 쪽
    if (tab === 'learn') tab = lastStudySub() === 'cards' ? 'cards' : 'quiz';
    if (STUDY_SUBS.indexOf(tab) !== -1) {
      try { localStorage.setItem(LS_STUDY_SUB, tab); } catch (_) {}
    }
    if (tab !== 'chat' && window.OttSubStudyChat) {
      if (window.OttSubStudyChat.leave) window.OttSubStudyChat.leave();
      else window.OttSubStudyChat.stopVoice();
    }
    if (window.OttSubStt) window.OttSubStt.stopActive();
    if (window.OttSubLab && tab !== 'quiz') window.OttSubLab.stop();
    if (tab !== 'quiz') stopSpeed();
    state.activeTab = tab;
    document.body.classList.toggle('list-on', tab === 'vocab' || tab === 'sentences');
    state.quizScreen = (tab === 'quiz' && playQuiz) ? 'play' : 'setup';
    syncQuizScreen();
    // 주소창 #탭을 현재 탭과 맞춰 새로고침해도 같은 탭이 열리게 함 (replaceState는 hashchange를 일으키지 않음)
    if (state.session && (window.location.hash || '') !== '#' + tab) {
      try { history.replaceState(null, '', window.location.pathname + window.location.search + '#' + tab); } catch (_) {}
    }
    Array.prototype.slice.call(document.querySelectorAll('#drawer-study-grid a[data-nav]')).forEach(function (a) {
      var nav = a.getAttribute('data-nav');
      a.classList.toggle('active', nav === tab || (nav === 'vocab' && tab === 'sentences') || (nav === 'learn' && (tab === 'quiz' || tab === 'cards')));
    });
    Array.prototype.slice.call(document.querySelectorAll('button.nav-tab[data-tab]')).forEach(function (b) {
      var bt = b.getAttribute('data-tab');
      b.classList.toggle('is-active', bt === tab || (bt === 'vocab' && tab === 'sentences') || (bt === 'study' && STUDY_SUBS.indexOf(tab) !== -1));
    });
    syncStudySubSeg(tab);
    var segWrap = document.getElementById('view-seg');
    var segVocab = document.getElementById('seg-vocab-btn');
    var segSent = document.getElementById('seg-sent-btn');
    if (segWrap) segWrap.classList.toggle('is-hidden', tab !== 'vocab' && tab !== 'sentences');
    if (segVocab) {
      segVocab.classList.toggle('is-active', tab === 'vocab');
      segVocab.setAttribute('aria-selected', tab === 'vocab' ? 'true' : 'false');
    }
    if (segSent) {
      segSent.classList.toggle('is-active', tab === 'sentences');
      segSent.setAttribute('aria-selected', tab === 'sentences' ? 'true' : 'false');
    }
    var listControls = document.getElementById('list-controls');
    if (listControls) listControls.classList.toggle('is-hidden', tab === 'stats' || tab === 'ranking' || tab === 'cards' || tab === 'chat');
    // 카드 탭은 자체 덱 선택 · 오늘 학습량 막대를 쓰므로 상단 통계 줄을 숨김
    var statsStrip = document.getElementById('stats-strip');
    if (statsStrip) statsStrip.classList.toggle('is-hidden', tab === 'cards' || tab === 'chat');
    var tabCardsEl = document.getElementById('tab-cards');
    if (tabCardsEl) tabCardsEl.classList.toggle('is-hidden', tab !== 'cards');
    var tabChatEl = document.getElementById('tab-chat');
    if (tabChatEl) tabChatEl.classList.toggle('is-hidden', tab !== 'chat');
    document.getElementById('tab-list').classList.toggle('is-hidden', tab !== 'vocab' && tab !== 'sentences');
    document.getElementById('tab-quiz').classList.toggle('is-hidden', tab !== 'quiz');
    var tabStatsEl = document.getElementById('tab-stats');
    if (tabStatsEl) tabStatsEl.classList.toggle('is-hidden', tab !== 'stats');
    var tabRankEl = document.getElementById('tab-ranking');
    if (tabRankEl) tabRankEl.classList.toggle('is-hidden', tab !== 'ranking');
    document.getElementById('study-toggles').classList.toggle('is-hidden', tab !== 'vocab' && tab !== 'sentences');

    renderStatsAndFilters();
    fitRankingHeight();
    if (tab === 'quiz') {
      if (playQuiz) pushQuizPlayHistory();
      buildQuiz();
    } else if (tab === 'cards') {
      renderCardsTab();
    } else if (tab === 'chat') {
      if (window.OttSubStudyChat) window.OttSubStudyChat.show();
    } else if (tab === 'stats') {
      renderStatsTab();
    } else if (tab === 'ranking') {
      renderRankingTab();
      window.scrollTo(0, 0);
    } else {
      renderListTab();
    }
  }

  function renderAll(keepStudyOrder) {
    renderStatsAndFilters();
    if (state.activeTab === 'vocab' || state.activeTab === 'sentences') {
      renderListTab();
    } else if (state.activeTab === 'quiz' && !(isQuizMobile() && state.quizScreen !== 'play')) {
      var isExternalMode = state.quizMode === 'match' || state.quizMode === 'scramble' || state.quizMode === 'speak' || state.quizMode === 'speed' || state.quizMode === 'rain';
      // 오늘의 3단어 진행 중에는 동기화가 끝나도 세트를 새로 만들지 않음
      if (!keepStudyOrder && !isExternalMode && !state.quizSetTag) {
        buildQuiz();
      } else if (!isExternalMode) {
        renderQuiz();
      }
    } else if (state.activeTab === 'stats') {
      renderStatsTab();
    }
    // AI 대화: 단어장 · 수준이 바뀌었을 수 있으니 시작 카드만 새로 (대화는 그대로)
    if (window.OttSubStudyChat) window.OttSubStudyChat.refresh();
    // 카드 탭은 복습 진행 중인 큐를 유지해야 하므로 renderAll에서 다시 만들지 않음
  }

  function renderCardsTab() {
    var host = document.getElementById('tab-cards');
    if (!host) return;
    if (!Cards) {
      clearChildren(host);
      var box = document.createElement('div');
      box.className = 'empty-box';
      box.textContent = T('카드 모듈을 불러오지 못했습니다. 페이지를 새로고침해 주세요.');
      host.appendChild(box);
      return;
    }
    Cards.setData(state.vocab, state.sentences, state.lastSyncedAt);
    Cards.show();
  }

  var deferredInstallPrompt = null;

  function isStandaloneMode() {
    return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || Boolean(window.navigator.standalone);
  }

  function refreshPwaBanner() {
    var textEl = document.getElementById('pwa-banner-text');
    var installBtn = document.getElementById('pwa-install-btn');
    if (!pwaBanner || !textEl || !installBtn) return;
    if (isStandaloneMode()) {
      pwaBanner.classList.add('is-hidden');
      return;
    }
    var dismissed = false;
    try { dismissed = Boolean(localStorage.getItem(LS_PWA_DISMISSED)); } catch (_) {}
    if (dismissed) {
      pwaBanner.classList.add('is-hidden');
      return;
    }
    var ua = navigator.userAgent || '';
    if (deferredInstallPrompt) {
      textEl.textContent = T('홈 화면에 설치하면 주소창 없이 앱처럼 바로 실행할 수 있어요.');
      installBtn.classList.remove('is-hidden');
      pwaBanner.classList.remove('is-hidden');
    } else if (/KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line/i.test(ua)) {
      textEl.textContent = T('인앱 브라우저에서는 앱 설치가 제한됩니다. 우측 메뉴에서 Chrome 또는 Safari로 열어 설치해 주세요.');
      installBtn.classList.add('is-hidden');
      pwaBanner.classList.remove('is-hidden');
    } else if (/iPhone|iPad|iPod/i.test(ua) && !/CriOS|FxiOS/i.test(ua)) {
      textEl.textContent = T('iPhone 앱 설치: 하단 공유(□↑) 버튼을 누른 뒤 "홈 화면에 추가"를 선택하세요.');
      installBtn.classList.add('is-hidden');
      pwaBanner.classList.remove('is-hidden');
    }
  }

  function hideBootView() {
    var bv = document.getElementById('boot-view');
    if (bv) bv.classList.add('is-hidden');
  }

  function showLoggedInUi() {
    hideBootView();
    authView.classList.add('is-hidden');
    appView.classList.remove('is-hidden');
    bottomNav.classList.remove('is-hidden');
    syncBtn.classList.remove('is-hidden');
    signoutBtn.classList.remove('is-hidden');
    // 화면 캡처·공유 시 노출되지 않도록 이메일은 표시하지 않음
    headerSub.textContent = T('☁️ 로그인됨 · 자동 동기화');
    refreshPwaBanner();
  }

  function showLoggedOutUi() {
    hideBootView();
    authView.classList.remove('is-hidden');
    appView.classList.add('is-hidden');
    bottomNav.classList.add('is-hidden');
    syncBtn.classList.add('is-hidden');
    signoutBtn.classList.add('is-hidden');
    headerSub.textContent = T('PC 확장과 클라우드 자동 연동');
  }

  // Wire events
  document.getElementById('pwa-dismiss-btn').addEventListener('click', function () {
    pwaBanner.classList.add('is-hidden');
    try { localStorage.setItem(LS_PWA_DISMISSED, '1'); } catch (_) {}
  });

  document.getElementById('pwa-install-btn').addEventListener('click', async function () {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      var choice = await deferredInstallPrompt.userChoice;
      if (choice && choice.outcome === 'accepted') {
        pwaBanner.classList.add('is-hidden');
      }
    } catch (_) {}
    deferredInstallPrompt = null;
    document.getElementById('pwa-install-btn').classList.add('is-hidden');
  });

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    deferredInstallPrompt = e;
    refreshPwaBanner();
  });

  window.addEventListener('appinstalled', function () {
    deferredInstallPrompt = null;
    if (pwaBanner) pwaBanner.classList.add('is-hidden');
    showToast(T('OttSub 앱이 설치되었습니다!'));
  });

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
  }
  refreshPwaBanner();

  function isRememberChecked() {
    var remEl = document.getElementById('remember-me');
    return !remEl || remEl.checked;
  }

  // 로그인 성공 공통 처리: 계정 범위 확인 → 화면 전환 → 클라우드 동기화
  async function completeLogin(s, quiet) {
    state.session = s;
    if (s && s.user && s.user.id) applyAccountScope(s.user.id);
    setAuthStatus('', false);
    showLoggedInUi();
    openTabFromUrl();
    await syncFromCloud(Boolean(quiet));
  }

  document.getElementById('google-login-btn').addEventListener('click', function () {
    var gBtn = this;
    gBtn.disabled = true;
    setAuthStatus(T('로그인 서버를 확인하는 중...'), false);
    Promise.resolve(Auth.startGoogleLogin(isRememberChecked())).then(function (r) {
      if (r && r.ok === false) {
        gBtn.disabled = false;
        setAuthStatus(r.error, true);
      } else {
        setAuthStatus(T('Google 로그인 페이지로 이동합니다...'), false);
      }
    });
  });

  document.getElementById('email-auth-form').addEventListener('submit', async function (e) {
    e.preventDefault();
    var email = document.getElementById('email-input').value.trim();
    var password = document.getElementById('password-input').value;
    if (!email || !password) return;
    setAuthStatus(T('로그인 중...'), false);
    var res = await Auth.signInWithPassword(email, password, isRememberChecked());
    if (!res.ok) {
      setAuthStatus(res.error, true);
      return;
    }
    await completeLogin(res.session, false);
  });

  document.getElementById('email-signup-btn').addEventListener('click', async function () {
    var email = document.getElementById('email-input').value.trim();
    var password = document.getElementById('password-input').value;
    if (!email || password.length < 6) {
      setAuthStatus(T('이메일과 6자 이상의 비밀번호를 입력해 주세요.'), true);
      return;
    }
    setAuthStatus(T('회원가입 처리 중...'), false);
    var res = await Auth.signUp(email, password, isRememberChecked());
    if (!res.ok) {
      setAuthStatus(res.error, true);
      return;
    }
    if (res.session) {
      await completeLogin(res.session, false);
    } else {
      setAuthStatus(T('인증 메일을 발송했습니다. 메일 확인 후 로그인해 주세요.'), false);
    }
  });

  syncBtn.addEventListener('click', function () {
    syncFromCloud(false).then(function (ok) {
      // 카드 SRS · 일일 학습량도 함께 올림
      if (ok && Cards) return Cards.pushSettings();
    });
  });

  var menuToggle = document.getElementById('menu-toggle');
  var mobileDrawer = document.getElementById('mobile-drawer');
  function closeMenuDrawer() {
    if (!mobileDrawer || !menuToggle) return;
    mobileDrawer.classList.add('is-hidden');
    menuToggle.setAttribute('aria-expanded', 'false');
    menuToggle.textContent = '☰';
  }
  if (menuToggle && mobileDrawer) {
    menuToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = mobileDrawer.classList.contains('is-hidden');
      mobileDrawer.classList.toggle('is-hidden', !open);
      menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuToggle.textContent = open ? '✕' : '☰';
    });
    document.addEventListener('click', function (e) {
      if (!mobileDrawer.classList.contains('is-hidden') && !mobileDrawer.contains(e.target) && e.target !== menuToggle) {
        closeMenuDrawer();
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeMenuDrawer();
    });
    // 📚 학습 메뉴: 같은 페이지(#vocab/#quiz/#stats/#ranking) 이동은 메뉴를 닫고 탭 전환
    Array.prototype.slice.call(mobileDrawer.querySelectorAll('#drawer-study-grid a[data-nav]')).forEach(function (a) {
      a.addEventListener('click', function (e) {
        var nav = a.getAttribute('data-nav');
        var isInPage = /^\.\/study\.html#/.test(a.getAttribute('href') || '');
        closeMenuDrawer();
        if (!isInPage) return;
        // 같은 해시를 다시 누르면 hashchange가 발생하지 않으므로 직접 전환
        if (state.session && ((window.location.hash || '').replace(/^#/, '') === nav || nav === 'learn')) {
          e.preventDefault();
          switchTab(nav);
        }
      });
    });
  }

  signoutBtn.addEventListener('click', async function () {
    closeMenuDrawer();
    await Auth.signOut();
    state.session = null;
    state.vocab = [];
    state.sentences = [];
    state.srs = {};
    clearAllAuthStorage();
    if (Cards) Cards.resetAccount();
    showLoggedOutUi();
    showToast(T('로그아웃됨'));
  });

  document.getElementById('show-filter').addEventListener('change', function (e) {
    state.showFilter = e.target.value;
    renderAll();
  });

  document.getElementById('mastery-filter').addEventListener('change', function (e) {
    state.masteryFilter = e.target.value;
    renderAll();
  });

  document.getElementById('search-input').addEventListener('input', function (e) {
    state.search = e.target.value;
    renderAll();
  });

  var filterToggleBtn = document.getElementById('filter-toggle-btn');
  if (filterToggleBtn) {
    filterToggleBtn.addEventListener('click', function () {
      var open = !document.body.classList.contains('filters-open');
      document.body.classList.toggle('filters-open', open);
      filterToggleBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }
  document.getElementById('reset-filter-btn').addEventListener('click', function () {
    state.langFilter = 'all';
    state.showFilter = 'all';
    state.masteryFilter = 'all';
    state.search = '';
    document.getElementById('mastery-filter').value = 'all';
    document.getElementById('search-input').value = '';
    renderAll();
  });

  document.getElementById('mask-orig-btn').addEventListener('click', function () {
    state.maskOrig = !state.maskOrig;
    renderAll();
  });

  document.getElementById('mask-ko-btn').addEventListener('click', function () {
    state.maskKo = !state.maskKo;
    renderAll();
  });

  function setQuizSource(srcVal) {
    setQuizSourceUi(srcVal);
    renderStatsAndFilters();
    buildQuiz();
  }
  document.getElementById('quiz-src-vocab').addEventListener('click', function () { setQuizSource('vocab'); });
  document.getElementById('quiz-src-sent').addEventListener('click', function () { setQuizSource('sentences'); });
  document.getElementById('quiz-source').addEventListener('change', function () {
    setQuizSource(this.value);
  });
  var LS_QUIZ_SCALE = 'ottsub_quiz_font_scale';
  var quizFontScale = 1;
  try {
    var savedScale = parseFloat(localStorage.getItem(LS_QUIZ_SCALE));
    if (Number.isFinite(savedScale) && savedScale >= 0.85 && savedScale <= 1.45) {
      quizFontScale = savedScale;
    }
  } catch (_) {}

  function applyQuizFontScale(nextScale) {
    var clamped = Math.min(1.4, Math.max(0.85, Math.round(Number(nextScale || 1) * 100) / 100));
    quizFontScale = clamped;
    var stg = document.getElementById('quiz-stage');
    if (stg) stg.style.setProperty('--quiz-scale', String(clamped));
    var rstBtn = document.getElementById('quiz-font-reset');
    if (rstBtn) rstBtn.textContent = Math.round(clamped * 100) + '%';
    try { localStorage.setItem(LS_QUIZ_SCALE, String(clamped)); } catch (_) {}
  }
  applyQuizFontScale(quizFontScale);

  document.getElementById('quiz-font-dec').addEventListener('click', function () {
    applyQuizFontScale(quizFontScale - 0.1);
  });
  document.getElementById('quiz-font-reset').addEventListener('click', function () {
    applyQuizFontScale(1);
  });
  document.getElementById('quiz-font-inc').addEventListener('click', function () {
    applyQuizFontScale(quizFontScale + 0.1);
  });

  document.getElementById('quiz-new-btn').addEventListener('click', function () {
    buildQuiz(state.quizMode === 'ai');
  });
  var weakOnlyBtn = document.getElementById('quiz-weak-only-btn');
  if (weakOnlyBtn) {
    weakOnlyBtn.addEventListener('click', function () {
      state.quizWeakOnly = !state.quizWeakOnly;
      weakOnlyBtn.classList.toggle('is-weak-on', state.quizWeakOnly);
      buildQuiz(false);
    });
  }
  Array.prototype.slice.call(document.querySelectorAll('#quiz-type-row .quiz-type-chip[data-qtype]')).forEach(function (b) {
    b.addEventListener('click', function () { setQuizTypePref(b.getAttribute('data-qtype')); });
  });
  var quizTypeAiBtn = document.getElementById('quiz-type-ai');
  if (quizTypeAiBtn) quizTypeAiBtn.addEventListener('click', goAiQuiz);
  Array.prototype.slice.call(document.querySelectorAll('#scramble-type-row .quiz-type-chip')).forEach(function (b) {
    b.addEventListener('click', function () {
      if (!window.OttSubLab || typeof window.OttSubLab.setScrambleType !== 'function') return;
      window.OttSubLab.setScrambleType(b.getAttribute('data-stype'));
      syncScrambleTypeRow();
      buildQuiz(false);
    });
  });
  syncQuizTypeRow();

  QUIZ_MODE_BUTTONS.forEach(function (pair) {
    var el = document.getElementById(pair[1]);
    if (!el) return;
    el.addEventListener('click', function () {
      setQuizModeUi(pair[0]);
      buildQuiz(false);
    });
  });

  Array.prototype.slice.call(document.querySelectorAll('button.nav-tab[data-tab]')).forEach(function (btn) {
    btn.addEventListener('click', function () {
      switchTab(btn.getAttribute('data-tab'));
    });
  });

  document.getElementById('quiz-start-btn').addEventListener('click', enterQuizPlay);
  document.getElementById('quiz-back-btn').addEventListener('click', function () {
    if (history.state && history.state.ottsubQuizPlay) history.back();
    else exitQuizPlay();
  });
  window.addEventListener('popstate', function () {
    if (state.activeTab === 'quiz' && state.quizScreen === 'play' && isQuizMobile()) exitQuizPlay();
  });
  if (quizMobileMq && quizMobileMq.addEventListener) {
    // 화면 폭이 바뀌면(회전·창 크기) 배치만 다시 맞춤 — PC 폭으로 넓어지면 빈 무대를 채움
    quizMobileMq.addEventListener('change', function () {
      if (state.activeTab !== 'quiz') return;
      var stageEl = document.getElementById('quiz-stage');
      if (stageEl && stageEl.firstChild) {
        if (isQuizMobile()) { state.quizScreen = 'play'; pushQuizPlayHistory(); }
        syncQuizScreen();
      } else {
        buildQuiz();
      }
    });
  }

  // 공부 › 💬 AI 대화 (assets/js/study-chat.js) — Gemini는 이 기기 키로 직접 부름
  if (window.OttSubStudyChat) {
    window.OttSubStudyChat.init({
      host: document.getElementById('tab-chat'),
      getVocab: function () { return state.vocab; },
      getSentences: function () { return state.sentences; },
      getLevels: function () { var v = loadJson(LS_LEARNER_LEVELS, []); return Array.isArray(v) ? v : []; },
      hasKey: function () { return Boolean(getLocalGeminiConfig().key); },
      geminiRequest: geminiRequest,
      testKey: async function (key) {
        var r = await geminiRequest({ key: key, prompt: 'Reply with the single word OK.', maxTokens: 20, totalMs: 25000 });
        if (r.ok) return { ok: true };
        var C = window.OttSubChatCore;
        return { ok: false, error: C && C.describeError ? C.describeError(r).title : r.error };
      },
      saveKey: function (key) {
        localStorage.setItem('ottsub_web_gemini_key', key);
        try { sessionStorage.removeItem('ottsub_web_gemini_key'); } catch (_) {}
        renderAll();
      },
      maskSlur: function (t) { return String(t || '').replace(new RegExp(KO_SLUR_RE.source, 'g'), '○○'); },
      renderText: renderFormattedAiText,
      speak: function (text, lang) { speakText(text, lang); },
      dictUrl: Cards && typeof Cards.dictUrl === 'function' ? function (w, lang) { return Cards.dictUrl(w, lang); } : null,
      dictLink: Cards && typeof Cards.dictLink === 'function' ? function (w, lang) { return Cards.dictLink(w, lang); } : null,
      toast: showToast,
      openAiSettings: function () { window.location.href = './settings.html#ai'; }
    });
  }

  Array.prototype.slice.call(document.querySelectorAll('#study-sub-seg .study-sub-btn')).forEach(function (btn) {
    btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-sub')); });
  });

  var segVocabBtn = document.getElementById('seg-vocab-btn');
  var segSentBtn = document.getElementById('seg-sent-btn');
  if (segVocabBtn) segVocabBtn.addEventListener('click', function () { switchTab('vocab'); });
  if (segSentBtn) segSentBtn.addEventListener('click', function () { switchTab('sentences'); });

  // 주소의 #탭 (또는 ?tab=)으로 첫 화면 열기
  function openTabFromUrl() {
    var hashTab = (window.location.hash || '').replace(/^#/, '');
    var qTab = '';
    try { qTab = new URLSearchParams(window.location.search).get('tab') || ''; } catch (_) {}
    var initialTab = hashTab || qTab;
    if (VALID_TABS.indexOf(initialTab) !== -1) {
      switchTab(initialTab);
    } else {
      renderAll();
    }
  }

  // 퀴즈에서 틀린 항목은 카드 복습 기한을 오늘로 당김 (이미 카드로 복습 중인 항목만)
  window.addEventListener('ottsub:quiz-wrong', function (e) {
    var d = e && e.detail;
    if (Cards && typeof Cards.markDueToday === 'function' && d && d.item) Cards.markDueToday(d.item);
  });

  if (Cards) {
    Cards.mount({
      speakText: function (text, lang) { speakText(text, lang); },
      showToast: showToast,
      saveCache: function () {
        saveCacheStore({ vocab: state.vocab, sentences: state.sentences, lastSyncedAt: state.lastSyncedAt });
      },
      isActive: function () {
        return state.activeTab === 'cards' && Boolean(state.session) && !appView.classList.contains('is-hidden');
      }
    });
  }

  // Boot: OAuth 복귀(PKCE/hash) 처리 또는 저장된 세션 복원
  (async function init() {
    state.srs = loadJson(LS_SRS, {});
    applyLearnerQuizDemo();
    if (globalThis.OttSubI18n && globalThis.OttSubI18n.onChange) globalThis.OttSubI18n.onChange(applyLearnerQuizDemo);
    var remCheckbox = document.getElementById('remember-me');
    if (remCheckbox && !Auth.getRememberMe()) remCheckbox.checked = false;

    // 로그인 확인(토큰 갱신)이 오래 걸리면 안내 문구 추가 — 로그인 창 대신 로딩 화면 유지
    var bootSlowTimer = setTimeout(function () {
      var sub = document.getElementById('boot-sub');
      if (sub) sub.classList.remove('is-hidden');
    }, 5000);

    function enterApp(session, offline) {
      if (session && session.user && session.user.id) applyAccountScope(session.user.id);
      else if (Cards) Cards.loadLocal();
      state.srs = loadJson(LS_SRS, {});
      var cached = getRememberMe() ? loadJson(LS_CACHE, null) : null;
      if (cached) {
        state.vocab = Array.isArray(cached.vocab) ? cached.vocab : [];
        state.sentences = Array.isArray(cached.sentences) ? cached.sentences : [];
        state.lastSyncedAt = cached.lastSyncedAt || '';
      }
      if (Cards) Cards.setData(state.vocab, state.sentences, state.lastSyncedAt);
      setAuthStatus('', false);
      showLoggedInUi();
      if (offline) headerSub.textContent = T('📴 오프라인 · 저장본 보는 중');
      openTabFromUrl();
    }

    try {
      await Auth.handleRedirect(setAuthStatus);

      var valid = await ensureSession();
      if (valid) {
        enterApp(valid, false);
        await syncFromCloud(true);
      } else {
        // 네트워크 오류로 토큰 갱신만 실패한 경우 세션은 그대로 남아 있음 → 로그아웃된 것처럼 보이지 않게
        // 저장된 내용으로 열고, 연결이 돌아오면 다시 확인·동기화
        var stored = Auth.getSession();
        if (stored && stored.refresh_token && stored.user && stored.user.id) {
          state.session = stored;
          enterApp(stored, true);
          showToast(navigator.onLine === false ? T('인터넷 연결이 불안정해 저장된 내용으로 표시합니다') : T('로그인 서버에 연결하지 못해 저장된 내용으로 표시합니다. 잠시 뒤 다시 연결해요'));
          var retryOnline = async function () {
            var s2 = await ensureSession();
            if (s2) {
              window.removeEventListener('online', retryOnline);
              headerSub.textContent = T('☁️ 로그인됨 · 자동 동기화');
              await syncFromCloud(true);
            } else if (!Auth.getSession()) {
              // 서버가 세션을 거부(만료·로그아웃) → 이제는 진짜 로그인 필요
              window.removeEventListener('online', retryOnline);
              state.session = null;
              showLoggedOutUi();
            }
          };
          window.addEventListener('online', retryOnline);
          setTimeout(retryOnline, 15000);
        } else {
          showLoggedOutUi();
        }
      }
    } catch (err) {
      showLoggedOutUi();
    } finally {
      clearTimeout(bootSlowTimer);
    }
    window.addEventListener('hashchange', function () {
      if (!state.session) return;
      var h = (window.location.hash || '').replace(/^#/, '');
      if (VALID_TABS.indexOf(h) !== -1) switchTab(h);
    });
  })();
})();
