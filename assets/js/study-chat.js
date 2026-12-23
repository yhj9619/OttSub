// OttSub Pages — 공부 › 💬 AI 대화 (확장 단어장 페이지 채팅 서랍 ui/vocab-chat.js를 웹으로 옮긴 것)
// - 탭: 💬 질문 · 🗣 회화 · ✍️ 작문 (탭마다 대화가 따로)
// - 대화 규칙은 공용 assets/js/chat-core.js (확장 background와 같은 파일), 시작 카드 · 상태 줄 · 오류 말풍선은 chat-practice-ui.js,
//   🎤 · 🔊는 chat-voice.js, 키 연결 카드는 gemini-connect.js — 네 파일 모두 확장 extension/src/lib/와 같은 파일
// - Gemini는 이 기기 키(ottsub_web_gemini_key)로 study.js geminiRequest가 직접 부름 (x-goog-api-key 헤더)
// - 지난 대화는 이 기기 localStorage(ottsub_chat_threads_v1, 계정별)에만 — 클라우드 동기화 없음
// - 답 말풍선의 단어를 누르면 아래 시트(내 단어장 뜻 · 듣기 · 네이버 사전 · Gemini 뜻 · 이 단어로 질문)
// - innerHTML을 쓰지 않는다.
(function () {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };
  var errT = function (s) { var I = globalThis.OttSubI18n; return I && I.err ? I.err(s) : s; }; // 한국어 원문으로 온 오류 글 번역
  if (window.OttSubStudyChat) return;

  var LS_THREADS = 'ottsub_chat_threads_v1';
  // 지운 대화 id (최근 300개) — 다른 탭에 열려 있던 대화가 나중에 다시 저장되어 살아나지 않게 (확장 aiChatDeletedIds와 같은 역할)
  var LS_DELETED = 'ottsub_chat_deleted_v1';
  var LS_USE_VOCAB = 'ottsub_chat_use_vocab_v1';
  var LS_ASK_LANG = 'ottsub_chat_ask_lang_v1'; // 질문 탭 언어 ('' = 자동: 붙인 단어 · 단어장에 가장 많은 언어)
  // 언어 고르기에 늘 보이는 언어 (단어장에 없어도 고를 수 있게)
  var COMMON_LANGS = ['en', 'zh', 'ja', 'es', 'fr', 'de', 'vi', 'th', 'ru', 'it', 'pt', 'ar', 'ms'];
  var SS_PANES = 'ottsub_wchat_panes';
  var SS_SHOW = 'ottsub_wchat_show';
  var MAX_THREADS = 50;
  var MAX_MSGS = 120;
  var MAX_ATTACH = 30;
  var BLOCK_VOCAB = '[내 단어장]';
  var BLOCK_SENT = '[내 표현 노트]';
  var QUICK_WITH_ITEMS = [
    [N_('예문 만들기'), '붙인 단어(문장)마다 드라마에 나올 법한 자연스러운 예문을 2개씩 만들어 줘. 한국어 뜻도 같이.'],
    [N_('차이 비교'), '붙인 단어(문장)들의 뜻 · 뉘앙스 차이를 비교해서 알려 줘.'],
    [N_('유의어'), '붙인 단어마다 비슷한 뜻의 단어(유의어) 2~3개를 알려 줘. 뜻 · 뉘앙스 차이와 짧은 예문, 한국어 뜻도 같이.'],
    [N_('반의어'), '붙인 단어마다 반대 뜻의 단어(반의어)를 짧은 예문과 한국어 뜻과 함께 알려 줘. 딱 맞는 반의어가 없으면 그렇다고 말해 줘.'],
    [N_('외우는 요령'), '붙인 단어를 쉽게 외울 수 있는 요령(어원 · 연상 · 짝꿍 표현)을 알려 줘.']
  ];
  var PANES = [
    ['ask', T('💬 질문'), T('단어 · 문장을 붙여 무엇이든 질문')],
    ['talk', T('🗣 회화'), T('고른 단어로 상황극 회화 연습')],
    ['write', T('✍️ 작문'), T('고른 단어로 한 문장씩 쓰거나 말해 보고 고쳐 받기')]
  ];
  var PLACEHOLDER = {
    ask: T('질문을 입력하세요'),
    talk: T('대답을 입력하세요 — 모르면 한국어로 써도 됩니다'),
    write: T('문장을 쓰거나 🎤로 말해 보세요 — 모르면 한국어로 물어봐도 됩니다')
  };
  var MODE_TAG = { talk: '🗣', write: '✍️', quiz: '🎯' };

  var api = null;
  var host = null;
  var root = null;
  var modesEl, statusEl, setupEl, listEl, composeEl, inputEl, sendBtn, trayEl, quickEl, askToolsEl, pickerEl, pickerInput, pickerList, histBtn, vocabBtn, sheetEl;
  var pane = 'ask';
  var paneData = { ask: { messages: [], meta: null }, talk: { messages: [], meta: null }, write: { messages: [], meta: null } };
  var messages = [];
  var meta = null;
  var attached = [];
  var busy = false;
  var busySince = 0;
  var histOpen = false;
  var statusOpen = false;
  var useVocab = false;
  var setupBuiltFor = { talk: false, write: false };
  var micCtl = null;
  var fullBtn = null;
  var vocabNoteEl = null;
  var langSel = null;
  var askLang = '';
  var full = false; // 크게 보기: 머리글 · 하단 메뉴를 숨기고 채팅이 화면을 꽉 채움
  var SS_FULL = 'ottsub_wchat_full';
  var MOBILE_MQ = window.matchMedia ? window.matchMedia('(max-width: 680px), (pointer: coarse) and (max-height: 500px)') : null; // study.js quizMobileMq와 같게
  var meaningCache = {};
  var gtCache = {}; // Google 번역 뜻 (메모리, 단어 시트용)
  var sheetSeq = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function button(cls, text, title) {
    var b = el('button', cls, text);
    b.type = 'button';
    if (title) b.title = title;
    return b;
  }
  function Core() { return window.OttSubChatCore || null; }
  function CP() { return window.OttSubChatPractice || null; }
  function vocab() { return (api && api.getVocab && api.getVocab()) || []; }
  function sentences() { return (api && api.getSentences && api.getSentences()) || []; }
  function hasKey() { return Boolean(api && api.hasKey && api.hasKey()); }
  function toast(t) { if (api && api.toast) api.toast(t); }

  function lsGet(k, fb) {
    try { var v = JSON.parse(localStorage.getItem(k) || 'null'); return v == null ? fb : v; } catch (_) { return fb; }
  }
  function lsSet(k, v) {
    try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (_) { return false; }
  }

  // 음성 언어: 연습 언어 → 대화 언어 → 질문 탭에서 고른 언어 → 붙인 항목 → 단어장에 가장 많은 언어
  function voiceLang() {
    if (meta && (meta.poolLang || meta.lang)) return meta.poolLang || meta.lang;
    if (pane === 'ask' && askLang) return askLang;
    var a = attached.map(function (x) { return x.item && x.item.lang; }).filter(Boolean)[0];
    if (a) return a;
    return (savedLangs()[0] || [])[0] || '';
  }
  function baseLang(v) { return String(v || '').toLowerCase().split(/[-_]/)[0]; }
  // 단어장 · 표현 노트에 있는 언어 [코드, 개수] (많은 순)
  function savedLangs() {
    var count = {};
    vocab().concat(sentences()).forEach(function (v) {
      var l = v && baseLang(v.lang);
      if (l) count[l] = (count[l] || 0) + 1;
    });
    return Object.keys(count).sort(function (x, y) { return count[y] - count[x]; }).map(function (k) { return [k, count[k]]; });
  }
  function langLabel(code) { return (CP() && CP().langName ? CP().langName(code) : '') || code; }

  function oneLine(v) { return String(v == null ? '' : v).replace(/\s*\n\s*/g, ' ').trim(); }
  function listText(v) { return Array.isArray(v) ? v.map(oneLine).filter(Boolean).join(', ') : oneLine(v); }

  // ── 확장 background 대신: 연습 단어 고르기 · 질문 ──
  function weakIds() {
    var L = window.OttSubLab;
    if (!L || typeof L.getItemScore !== 'function') return [];
    var out = [];
    vocab().forEach(function (it) { if (it && it.id != null && L.getItemScore('vocab', it) < 0) out.push(String(it.id)); });
    sentences().forEach(function (it) { if (it && it.id != null && L.getItemScore('sentences', it) < 0) out.push(String(it.id)); });
    return out.slice(0, 500);
  }

  function send(msg) {
    var C = Core();
    if (!C) return Promise.resolve({ ok: false, error: T('대화 모듈을 불러오지 못했습니다. 새로고침해 주세요.') });
    if (msg && msg.type === 'CHAT_PRACTICE_POOL') return Promise.resolve(C.practicePool(vocab(), sentences(), msg));
    if (msg && msg.type === 'AI_CHAT') return askGemini(msg);
    return Promise.resolve(null);
  }

  async function askGemini(msg) {
    var C = Core();
    // '내 언어'가 한국어가 아닌 학습자: 배우는 언어(연습 단어 · 문맥의 언어, 모르면 한국어)로 연습, 설명은 내 언어로 (chat-core buildLearnerRequest)
    var I = globalThis.OttSubI18n;
    var exL = I && I.learnsKorean && I.learnsKorean() && C.EXPLAIN_LANG_NAMES ? C.EXPLAIN_LANG_NAMES[I.lang()] : '';
    if (exL && msg && !msg.explainLang) msg = Object.assign({}, msg, { explainLang: exL });
    var req = C.buildRequest(msg, { vocab: vocab(), sentences: sentences(), levels: (api.getLevels && api.getLevels()) || [] });
    if (!req.ok) return req;
    // 회화 · 작문은 칸(JSON)으로 받아 외국어 문장에 한국어가 섞이지 않게, 묻기는 글로 받아 섞인 줄 검사 (확장 background와 같은 흐름)
    var r = await C.askChecked(req, function (o) {
      return api.geminiRequest({ system: o.system, schema: o.schema || null, contents: req.contents, maxTokens: 1600, temperature: req.temperature, totalMs: o.totalMs });
    });
    if (!r || !r.ok) return r || { ok: false, error: N_('빈 응답을 받았습니다.') }; // chat-core explainError가 가리는 글 — 번역 안 함
    var text = api.maskSlur ? api.maskSlur(r.text) : r.text;
    if (!String(text || '').trim()) return { ok: false, error: N_('빈 응답을 받았습니다.') };
    return { ok: true, text: text, truncated: r.truncated, vocabUsed: req.vocabUsed };
  }

  // ── 탭 ──
  function paneForMode(mode) {
    return mode === 'talk' ? 'talk' : mode === 'write' || mode === 'quiz' ? 'write' : 'ask';
  }
  function switchPane(p, keepHist) {
    if (!paneData[p] || busy) return;
    paneData[pane] = { messages: messages, meta: meta };
    pane = p;
    messages = paneData[p].messages;
    meta = paneData[p].meta;
    if (!keepHist) histOpen = false;
    statusOpen = false;
    togglePicker(false);
    saveSession();
    render();
  }

  // ── 붙일 항목 ──
  function itemKey(kind, item) { return kind + ':' + (item.id || (kind === 'vocab' ? item.word : item.sentence)); }
  function vocabLine(it) {
    var s = '- ' + oneLine(it.word);
    if (it.pinyin) s += ' (' + oneLine(it.pinyin) + ')';
    var ko = listText(it.korean);
    if (ko) s += ': ' + ko;
    var ctx = oneLine(it.sentenceZh);
    if (ctx) s += ' — 예문: ' + ctx + (it.sentenceKo ? ' / ' + oneLine(it.sentenceKo) : '');
    if (it.showTitle) s += ' [' + oneLine(it.showTitle) + ']';
    return s.slice(0, 400);
  }
  function sentenceLine(it) {
    var s = '- 「' + oneLine(it.sentence) + '」';
    if (it.translation) s += ' ' + oneLine(it.translation);
    if (it.showTitle) s += ' [' + oneLine(it.showTitle) + (it.episodeInfo ? ' ' + oneLine(it.episodeInfo) : '') + ']';
    return s.slice(0, 500);
  }
  function buildAttachBlock() {
    var v = attached.filter(function (a) { return a.kind === 'vocab'; });
    var s = attached.filter(function (a) { return a.kind === 'sentences'; });
    var parts = [];
    if (v.length) parts.push([BLOCK_VOCAB].concat(v.map(function (a) { return vocabLine(a.item); })).join('\n'));
    if (s.length) parts.push([BLOCK_SENT].concat(s.map(function (a) { return sentenceLine(a.item); })).join('\n'));
    return parts.join('\n');
  }
  function addItems(list) {
    (Array.isArray(list) ? list : []).forEach(function (x) {
      if (!x || !x.item || attached.length >= MAX_ATTACH) return;
      var key = itemKey(x.kind, x.item);
      if (attached.some(function (a) { return a.key === key; })) return;
      attached.push({ key: key, kind: x.kind, item: x.item });
    });
    renderTray();
  }
  function removeAttach(key) {
    attached = attached.filter(function (a) { return a.key !== key; });
    renderTray();
  }

  function renderTray() {
    if (!trayEl) return;
    trayEl.textContent = '';
    var show = pane === 'ask' && attached.length > 0;
    trayEl.classList.toggle('is-hidden', !show);
    attached.forEach(function (a) {
      var chip = el('span', 'wchat-att wchat-att-' + (a.kind === 'vocab' ? 'w' : 's'));
      var label = a.kind === 'vocab' ? oneLine(a.item.word) : '「' + oneLine(a.item.sentence) + '」';
      chip.appendChild(el('span', '', label.length > 24 ? label.slice(0, 23) + '…' : label));
      var x = button('wchat-att-x', '✕', T('빼기'));
      x.addEventListener('click', function () { removeAttach(a.key); });
      chip.appendChild(x);
      trayEl.appendChild(chip);
    });
    if (attached.length > 1) {
      var clear = button('wchat-att-clear', T('모두 빼기'));
      clear.addEventListener('click', function () { attached = []; renderTray(); });
      trayEl.appendChild(clear);
    }
    renderQuick();
  }

  function renderQuick() {
    if (!quickEl) return;
    quickEl.textContent = '';
    var show = pane === 'ask' && attached.length > 0;
    quickEl.classList.toggle('is-hidden', !show);
    if (!show) return;
    QUICK_WITH_ITEMS.forEach(function (q) {
      var b = button('wchat-chip', T(q[0]), q[1]);
      b.addEventListener('click', function () {
        var cur = inputEl.value.trim();
        inputEl.value = cur ? cur + '\n' + q[1] : q[1];
        sendMessage();
      });
      quickEl.appendChild(b);
    });
    var w = button('wchat-chip wchat-chip-practice', T('✍️ 이 단어로 작문'), T('붙인 항목을 연습 단어로 작문 탭에서 새로 시작'));
    w.addEventListener('click', function () {
      var pool = attached.map(function (a) {
        var it = a.item;
        return {
          kind: a.kind,
          id: it.id != null ? String(it.id) : '',
          word: a.kind === 'vocab' ? oneLine(it.word) : oneLine(it.sentence),
          pinyin: a.kind === 'vocab' ? oneLine(it.pinyin) : '',
          ko: a.kind === 'vocab' ? listText(it.korean) : oneLine(it.translation),
          show: oneLine(it.showTitle)
        };
      });
      var langs = attached.map(function (a) { return a.item.lang; }).filter(Boolean);
      attached = [];
      renderTray();
      if (busy) return;
      switchPane('write');
      startPractice({ mode: 'write', pool: pool, lang: langs[0] || '', show: '', scope: '', count: pool.length });
    });
    quickEl.appendChild(w);
  }

  // ── 내 단어 고르기 ──
  function togglePicker(force) {
    if (!pickerEl) return;
    var show = typeof force === 'boolean' ? force : pickerEl.classList.contains('is-hidden');
    pickerEl.classList.toggle('is-hidden', !show);
    if (show) {
      pickerInput.value = '';
      renderPicker();
    }
  }
  function savedMs(it) {
    var t = Date.parse(it && it.savedAt);
    return isFinite(t) ? t : 0;
  }
  function renderPicker() {
    if (!pickerList) return;
    var q = pickerInput.value.trim().toLowerCase();
    var all = vocab().map(function (item) { return { kind: 'vocab', item: item }; })
      .concat(sentences().map(function (item) { return { kind: 'sentences', item: item }; }));
    var hay = function (x) {
      return (x.kind === 'vocab'
        ? (x.item.word || '') + ' ' + (x.item.pinyin || '') + ' ' + listText(x.item.korean) + ' ' + (x.item.showTitle || '')
        : (x.item.sentence || '') + ' ' + (x.item.translation || '') + ' ' + (x.item.showTitle || '')).toLowerCase();
    };
    var hits = (q ? all.filter(function (x) { return hay(x).indexOf(q) !== -1; }) : all.slice().sort(function (a, b) { return savedMs(b.item) - savedMs(a.item); })).slice(0, 40);
    pickerList.textContent = '';
    if (!hits.length) {
      pickerList.appendChild(el('div', 'wchat-pick-empty', all.length ? T('찾는 항목이 없습니다.') : T('단어장 · 표현 노트가 비어 있습니다.')));
      return;
    }
    hits.forEach(function (x) {
      var key = itemKey(x.kind, x.item);
      var on = attached.some(function (a) { return a.key === key; });
      var row = button('wchat-pick-row' + (on ? ' is-on' : ''));
      row.appendChild(el('span', 'wchat-pick-tag', x.kind === 'vocab' ? T('단어') : T('문장')));
      row.appendChild(el('span', 'wchat-pick-main', x.kind === 'vocab' ? oneLine(x.item.word) : oneLine(x.item.sentence)));
      row.appendChild(el('span', 'wchat-pick-sub', x.kind === 'vocab' ? listText(x.item.korean) : oneLine(x.item.translation)));
      row.addEventListener('click', function () {
        if (on) removeAttach(key);
        else addItems([x]);
        renderPicker();
      });
      pickerList.appendChild(row);
    });
  }

  // ── 저장 ──
  function saveSession() {
    paneData[pane] = { messages: messages, meta: meta };
    try {
      var data = {};
      Object.keys(paneData).forEach(function (k) {
        data[k] = { messages: paneData[k].messages.slice(-MAX_MSGS), meta: paneData[k].meta };
      });
      sessionStorage.setItem(SS_PANES, JSON.stringify({ pane: pane, data: data }));
    } catch (_) {}
  }
  function loadSession() {
    try {
      var saved = JSON.parse(sessionStorage.getItem(SS_PANES) || 'null');
      if (saved && saved.data) {
        Object.keys(paneData).forEach(function (k) {
          var d = saved.data[k];
          if (!d) return;
          paneData[k] = {
            messages: Array.isArray(d.messages) ? d.messages.filter(function (x) { return x && typeof x.text === 'string'; }) : [],
            meta: d.meta && typeof d.meta.id === 'string' ? d.meta : null
          };
        });
        if (paneData[saved.pane]) pane = saved.pane;
      }
    } catch (_) {}
    messages = paneData[pane].messages;
    meta = paneData[pane].meta;
  }

  function readThreads() {
    var list = lsGet(LS_THREADS, []);
    return Array.isArray(list) ? list.filter(function (t) { return t && t.id && Array.isArray(t.messages); }) : [];
  }
  function writeThreads(list) {
    list.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    list = list.slice(0, MAX_THREADS);
    // 저장 공간이 모자라면 오래된 대화부터 빼고 다시 (마지막 하나를 지워 빈 목록이 돼도 꼭 저장 — 예전엔 안 써서 지운 대화가 남았음)
    while (!lsSet(LS_THREADS, list) && list.length) list.pop();
  }
  function newId() { return 'w' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
  function threadTitle(msgs) {
    var first = msgs.filter(function (m) { return m.role === 'user'; })[0];
    if (!first) return '';
    var lines = String(first.text).split('\n');
    var words = lines.filter(function (l) { return /^- /.test(l); }).map(function (l) { return l.slice(2).replace(/^「([^」]*)」.*/, '「$1」').replace(/[ (:—].*$/, ''); }).filter(Boolean);
    var question = lines.filter(function (l) { return l && l !== BLOCK_VOCAB && l !== BLOCK_SENT && !/^- /.test(l); }).join(' ').replace(/\s+/g, ' ').trim();
    var t = question || '';
    if (words.length) t = t ? t + ' — ' + words.slice(0, 4).join(', ') + (words.length > 4 ? ' 외' : '') : words.slice(0, 6).join(', ');
    return t.length > 80 ? t.slice(0, 79) + '…' : t;
  }
  function persist() {
    var msgs = messages.filter(function (m) { return m.role === 'user' || m.role === 'model'; });
    if (!msgs.length) {
      saveSession();
      return;
    }
    var now = Date.now();
    if (!meta || !meta.id) meta = { id: newId(), createdAt: now, show: '', lang: pane === 'ask' ? askLang : '' };
    // 다른 탭에서 지운 대화면 다시 저장하지 않고 비움
    if (readDeleted().indexOf(String(meta.id)) !== -1) {
      if (dropDeleted([meta.id], true)) toast(T('다른 창에서 지운 대화라 저장하지 않고 비웠어요.'));
      return;
    }
    saveSession();
    var t = {};
    Object.keys(meta).forEach(function (k) { t[k] = meta[k]; });
    t.title = meta.mode && CP() ? CP().threadTitle(meta) : threadTitle(msgs);
    t.updatedAt = now;
    t.messages = msgs.slice(-MAX_MSGS).map(function (m) { return { role: m.role, text: String(m.text).slice(0, 8000), at: m.at || now }; });
    var list = readThreads().filter(function (x) { return x.id !== t.id; });
    list.unshift(t);
    writeThreads(list);
  }

  function startPractice(cfg) {
    if (busy || !cfg || !Array.isArray(cfg.pool) || !cfg.pool.length) return;
    var now = Date.now();
    messages = [];
    histOpen = false;
    statusOpen = false;
    meta = { id: newId(), createdAt: now, show: cfg.show || '', lang: cfg.lang || '', mode: cfg.mode, focus: '', pool: cfg.pool, poolLang: cfg.lang || '', scope: cfg.scope || '', ended: false };
    try { sessionStorage.setItem(SS_SHOW, cfg.show || ''); } catch (_) {}
    inputEl.value = CP() ? CP().startText(cfg) : (cfg.mode === 'talk' ? '회화 연습을 하자.' : '작문 연습을 하자.');
    sendMessage();
  }
  function endPractice() {
    if (busy || !meta || !meta.mode || meta.ended) return;
    meta.ended = true;
    inputEl.value = CP() ? CP().END_TEXT : '끝낼게. 오늘 연습 정리해 줘.';
    sendMessage();
  }
  function newChat() {
    if (busy) return;
    messages = [];
    meta = null;
    histOpen = false;
    statusOpen = false;
    if (pane !== 'ask') setupBuiltFor[pane] = false;
    saveSession();
    render();
  }
  function openThread(t) {
    if (!t || busy) return;
    var p = paneForMode(t.mode);
    if (p !== pane) switchPane(p, true);
    messages = t.messages.map(function (m) { return { role: m.role, text: m.text, at: m.at }; });
    meta = {
      id: t.id, createdAt: t.createdAt, show: t.show || '', lang: t.lang || '', mode: t.mode || '', focus: t.focus || '',
      pool: Array.isArray(t.pool) ? t.pool : [], poolLang: t.poolLang || '', scope: t.scope || '', ended: Boolean(t.ended)
    };
    histOpen = false;
    statusOpen = false;
    saveSession();
    render();
  }
  function readDeleted() {
    var list = lsGet(LS_DELETED, []);
    return Array.isArray(list) ? list.map(String) : [];
  }
  function deleteThread(id) {
    lsSet(LS_DELETED, readDeleted().filter(function (x) { return x !== id; }).concat([String(id)]).slice(-300));
    writeThreads(readThreads().filter(function (x) { return x.id !== id; }));
    if (!dropDeleted([id], false)) render();
  }
  // 지운 대화(ids)는 이 탭에서도 비움 — 답을 기다리는 탭은 그대로 두고(force면 비움), 답이 온 뒤 저장할 때 다시 걸러짐
  function dropDeleted(ids, force) {
    var set = {};
    (Array.isArray(ids) ? ids : []).forEach(function (x) { set[String(x)] = true; });
    paneData[pane] = { messages: messages, meta: meta };
    var changed = false;
    Object.keys(paneData).forEach(function (k) {
      var m = paneData[k].meta;
      if (m && m.id && set[String(m.id)] && (force || !(busy && k === pane))) {
        paneData[k] = { messages: [], meta: null };
        if (k !== 'ask') setupBuiltFor[k] = false;
        changed = true;
      }
    });
    if (!changed) return false;
    messages = paneData[pane].messages;
    meta = paneData[pane].meta;
    saveSession();
    if (root) render();
    return true;
  }

  // ── 그리기 ──
  function appendUser(target, text) {
    var lines = String(text || '').split('\n');
    var box = null;
    var rest = [];
    lines.forEach(function (l) {
      if (l === BLOCK_VOCAB || l === BLOCK_SENT) {
        if (!box) {
          box = el('div', 'wchat-quote');
          target.appendChild(box);
        }
        box.appendChild(el('div', 'wchat-quote-head', l === BLOCK_VOCAB ? T('내 단어장') : T('내 표현 노트')));
      } else if (box && /^- /.test(l) && !rest.length) {
        box.appendChild(el('div', 'wchat-quote-line', l.slice(2)));
      } else {
        rest.push(l);
      }
    });
    var q = rest.join('\n').trim();
    if (q) target.appendChild(el('div', 'wchat-user-text', q));
  }
  function fmtDate(ms) {
    var d = new Date(Number(ms) || 0);
    if (!ms || isNaN(d.getTime())) return '';
    var p = function (n) { return String(n).padStart(2, '0'); };
    var hm = p(d.getHours()) + ':' + p(d.getMinutes());
    if (d.toDateString() === new Date().toDateString()) return T('오늘 {hm}', { hm: hm });
    return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + hm;
  }

  function renderHistory() {
    var list = readThreads();
    listEl.textContent = '';
    listEl.appendChild(el('div', 'wchat-hist-head', T('지난 대화 {n}건 — 이 기기에만 저장돼요 (최근 {max}개)', { n: list.length, max: MAX_THREADS })));
    if (!list.length) {
      listEl.appendChild(el('div', 'wchat-empty', T('아직 저장된 대화가 없습니다.')));
      return;
    }
    var curId = meta && meta.id;
    list.forEach(function (t) {
      var row = el('div', 'wchat-hist-row' + (t.id === curId ? ' is-on' : ''));
      var open = button('wchat-hist-open');
      open.appendChild(el('div', 'wchat-hist-title', (MODE_TAG[t.mode] ? MODE_TAG[t.mode] + ' ' : '') + (t.title || T('(제목 없음)'))));
      var n = t.messages.filter(function (m) { return m.role === 'user'; }).length;
      open.appendChild(el('div', 'wchat-hist-sub', [t.show || '', fmtDate(t.updatedAt), T('말 {n}개', { n: n })].filter(Boolean).join(' · ')));
      open.addEventListener('click', function () { openThread(t); });
      var del = button('wchat-hist-del', '✕', T('이 대화 지우기'));
      del.addEventListener('click', function () {
        if (window.confirm(T('이 대화를 지울까요?'))) deleteThread(t.id);
      });
      row.appendChild(open);
      row.appendChild(del);
      listEl.appendChild(row);
    });
  }

  function renderModes() {
    Array.prototype.slice.call(modesEl.querySelectorAll('.wchat-mode-tab')).forEach(function (b) {
      var p = b.getAttribute('data-pane');
      var on = p === pane;
      b.classList.toggle('is-on', on);
      b.setAttribute('aria-selected', String(on));
      b.disabled = busy && !on;
      var d = on ? { messages: messages, meta: meta } : paneData[p];
      b.classList.toggle('has-chat', p !== 'ask' && Boolean(d && d.meta && d.messages.length));
    });
  }

  function buildSetup() {
    var cp = CP();
    if (!cp || !setupEl) return;
    var shows = '';
    try { shows = sessionStorage.getItem(SS_SHOW) || ''; } catch (_) {}
    cp.renderSetup(setupEl, {
      mode: pane,
      send: send,
      getWeakIds: weakIds,
      defaults: { show: shows, lang: '' },
      hasKey: hasKey(),
      levelTip: T('설정 › 👤 프로필에서 언어 수준 고르기 (PC 확장과 함께 씀) — 수준에 맞춰 말을 걸어 줍니다'),
      onChangeLevel: function () { window.location.href = './settings.html#profile'; },
      onStart: function (cfg) { startPractice(cfg); }
    });
    setupBuiltFor[pane] = true;
  }

  function renderStatus() {
    var cp = CP();
    var showIt = pane !== 'ask' && meta && meta.mode && !histOpen && cp;
    statusEl.classList.toggle('is-hidden', !showIt);
    if (!showIt) return;
    cp.renderStatus(statusEl, {
      meta: meta,
      messages: messages,
      expanded: statusOpen,
      busy: busy,
      onToggle: function () { statusOpen = !statusOpen; renderStatus(); },
      onEnd: endPractice,
      onRestart: newChat
    });
  }

  function renderConnect() {
    if (!window.OttSubGeminiConnect) {
      listEl.appendChild(el('div', 'wchat-empty', T('AI 대화를 쓰려면 Gemini API 키가 필요합니다. 설정 › AI API 키에서 키를 등록해 주세요.')));
      return;
    }
    window.OttSubGeminiConnect.render(listEl, {
      theme: 'light',
      inline: true,
      feature: T('AI 대화 기능'),
      keyNote: T('키는 이 기기 브라우저에만 저장되고 클라우드 동기화에 들어가지 않아요.'),
      testKey: function (key) { return api.testKey(key); },
      saveKey: function (key) { return api.saveKey(key); },
      onConnected: function () { setupBuiltFor = { talk: false, write: false }; render(); },
      onOpenSettings: api.openAiSettings || null
    });
  }

  function render() {
    if (!root) return;
    if (micCtl) micCtl.sync();
    histBtn.classList.toggle('is-on', histOpen);
    renderModes();
    var isAsk = pane === 'ask';
    var noKey = !hasKey();
    var showSetup = !noKey && !isAsk && !meta && !histOpen;
    setupEl.classList.toggle('is-hidden', !showSetup);
    listEl.classList.toggle('is-hidden', showSetup);
    composeEl.classList.toggle('is-hidden', showSetup || histOpen || noKey);
    askToolsEl.classList.toggle('is-hidden', !isAsk);
    if (!isAsk) togglePicker(false);
    if (isAsk) syncLangSel();
    renderTray();
    inputEl.placeholder = PLACEHOLDER[pane] + (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches ? T(' (Enter 보내기 · Shift+Enter 줄바꿈)') : '');
    renderStatus();
    closeSheet();
    if (showSetup) {
      if (!setupBuiltFor[pane] || setupEl.getAttribute('data-pane') !== pane) {
        setupEl.setAttribute('data-pane', pane);
        buildSetup();
      }
      return;
    }
    if (histOpen) {
      renderHistory();
      return;
    }
    listEl.textContent = '';
    if (noKey) {
      renderConnect();
      return;
    }
    if (!messages.length && isAsk) {
      var empty = el('div', 'wchat-empty');
      empty.appendChild(el('div', 'wchat-empty-title', T('내 단어 · 문장으로 Gemini에게 물어보세요')));
      empty.appendChild(el('div', '', T('아래 [내 단어]로 단어장 항목을 붙이거나 단어 카드의 [질문]을 누르면 뜻 · 예문 · 작품이 함께 전달됩니다. 답에 나온 단어를 누르면 뜻을 볼 수 있어요. 내 단어로 연습하려면 위의 회화 · 작문 탭을 고르세요.')));
      empty.appendChild(el('div', 'wchat-empty-lang', T('공부하는 언어가 여럿이면 아래 [언어]에서 고르세요. 말하기 · 듣기도 그 언어로 해요.')));
      listEl.appendChild(empty);
    }
    messages.forEach(function (m) {
      var b = el('div', 'wchat-msg wchat-' + (m.role === 'model' ? 'ai' : m.role === 'error' ? 'err' : 'me'));
      if (m.role === 'model') {
        var body = el('div', 'wchat-ai-text');
        if (api.renderText) api.renderText(body, m.text);
        else body.textContent = m.text;
        b.appendChild(body);
      } else if (m.role === 'user') {
        appendUser(b, m.text);
      } else if (CP() && CP().renderError) {
        CP().renderError(b, m, { busy: busy, onRetry: retry, onFixKey: api.openAiSettings || null });
      } else {
        b.textContent = m.text;
      }
      if (m.role === 'model' && isAsk && m.used && (m.used.words || m.used.sentences)) {
        b.appendChild(el('div', 'wchat-used', m.used.sentences ? T('내 단어 {words}개 · 문장 {sentences}개 참고', { words: m.used.words, sentences: m.used.sentences }) : T('내 단어 {words}개 참고', { words: m.used.words })));
      }
      if (m.role === 'model') {
        var tools = el('div', 'wchat-msg-tools');
        if (window.OttSubChatVoice) tools.appendChild(window.OttSubChatVoice.speakButton(document, 'wchat-speak', m.text, voiceLang, toast));
        var copy = button('wchat-copy', T('복사'));
        copy.addEventListener('click', async function () {
          try { await navigator.clipboard.writeText(m.text); copy.textContent = T('복사됨'); } catch (_) { copy.textContent = T('실패'); }
          setTimeout(function () { copy.textContent = T('복사'); }, 1200);
        });
        tools.appendChild(copy);
        b.appendChild(tools);
      }
      listEl.appendChild(b);
    });
    if (busy) {
      var w = el('div', 'wchat-msg wchat-ai wchat-wait', T('Gemini가 생각하는 중…'));
      if (CP() && CP().mountWait) CP().mountWait(w, busySince);
      listEl.appendChild(w);
    }
    sendBtn.disabled = busy;
    if (CP() && CP().stickBottom) CP().stickBottom(listEl);
    else listEl.scrollTop = listEl.scrollHeight;
  }

  async function sendMessage() {
    if (busy || !inputEl) return;
    if (!hasKey()) {
      render();
      return;
    }
    var isAsk = pane === 'ask';
    var q = inputEl.value.trim();
    var block = isAsk ? buildAttachBlock() : '';
    if (!q && !block) return;
    var text = (block ? block + '\n' + (q || '붙인 항목에 대해 설명해 줘.') : q).slice(0, 4000);
    var pickMost = function (vals) {
      var c = {};
      vals.filter(Boolean).forEach(function (v) { c[v] = (c[v] || 0) + 1; });
      return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; })[0] || '';
    };
    var guess = isAsk ? { show: pickMost(attached.map(function (a) { return a.item.showTitle; })), lang: pickMost(attached.map(function (a) { return a.item.lang; })) } : null;
    inputEl.value = '';
    if (micCtl && micCtl.isOn()) micCtl.stop();
    if (isAsk) attached = [];
    togglePicker(false);
    messages = messages.filter(function (m) { return m.role !== 'error'; });
    messages.push({ role: 'user', text: text, at: Date.now() });
    var askL = isAsk ? (askLang || (guess && guess.lang) || '') : '';
    if (isAsk && guess && (guess.show || askL) && !(meta && meta.id)) {
      meta = { id: newId(), createdAt: Date.now(), show: guess.show, lang: askL };
    }
    await requestReply();
  }

  function retry() {
    if (busy) return;
    messages = messages.filter(function (m) { return m.role !== 'error'; });
    var last = messages[messages.length - 1];
    if (!last || last.role !== 'user') {
      render();
      return;
    }
    requestReply();
  }

  async function requestReply() {
    var isAsk = pane === 'ask';
    busy = true;
    busySince = Date.now();
    histOpen = false;
    persist();
    render();
    var practice = !isAsk && meta && meta.mode;
    var hasPool = practice && Array.isArray(meta.pool) && meta.pool.length;
    var res = null;
    try {
      res = await send({
        type: 'AI_CHAT',
        messages: messages.filter(function (m) { return m.role === 'user' || m.role === 'model'; }),
        context: { show: (meta && meta.show) || '', lang: (meta && (meta.poolLang || meta.lang)) || '' },
        useVocab: isAsk ? useVocab : false,
        mode: practice ? meta.mode : '',
        focus: practice && !hasPool ? (meta.focus || '') : '',
        pool: hasPool ? meta.pool : undefined,
        poolLang: hasPool ? meta.poolLang : undefined,
        weakIds: (isAsk && useVocab) || (practice && !hasPool) ? weakIds() : []
      });
    } catch (err) {
      res = { ok: false, error: (err && err.message) || '' };
    }
    busy = false;
    if (res && res.ok && res.text) {
      messages.push({ role: 'model', text: res.truncated ? res.text + '\n' + T('(답이 길어 중간에 잘렸어요. "이어서"라고 보내면 계속합니다.)') : res.text, at: Date.now(), used: res.vocabUsed || null });
    } else {
      messages.push(CP() && CP().errorMessage ? CP().errorMessage(res) : { role: 'error', text: T('답을 받지 못했습니다: {v}', { v: (res && errT(res.error)) || T('알 수 없는 오류') }) });
    }
    persist();
    render();
  }

  // ── 답 속 단어 누르기 → 아래 시트 ──
  function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
      var p = document.caretPositionFromPoint(x, y);
      return p ? { node: p.offsetNode, offset: p.offset } : null;
    }
    if (document.caretRangeFromPoint) {
      var r = document.caretRangeFromPoint(x, y);
      return r ? { node: r.startContainer, offset: r.startOffset } : null;
    }
    return null;
  }
  // 마지막으로 누른 단어 자리(글 조각 + 위치) — 시트가 열린 채 같은 자리를 다시 누르면 닫기
  var lastHit = null;
  var sheetHit = null;
  function wordAt(x, y) {
    lastHit = null;
    var c = caretAt(x, y);
    if (!c || !c.node || c.node.nodeType !== 3) return '';
    var text = c.node.textContent || '';
    var lang = voiceLang() || undefined;
    var segs = [];
    try {
      var seg = new Intl.Segmenter(lang, { granularity: 'word' });
      segs = Array.from(seg.segment(text));
    } catch (_) {
      return '';
    }
    // 커서는 글자 앞뒤 어느 쪽에도 잡히므로 맞닿은 단어(최대 2개) 중 손가락이 실제로 놓인 것을 고름
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      if (!s.isWordLike || c.offset < s.index || c.offset > s.index + s.segment.length) continue;
      try {
        var rg = document.createRange();
        rg.setStart(c.node, s.index);
        rg.setEnd(c.node, s.index + s.segment.length);
        var hit = Array.prototype.some.call(rg.getClientRects(), function (rc) { return x >= rc.left - 1 && x <= rc.right + 1 && y >= rc.top - 2 && y <= rc.bottom + 2; });
        if (hit) {
          lastHit = { node: c.node, index: s.index };
          return s.segment;
        }
      } catch (_) {
        lastHit = { node: c.node, index: s.index };
        return s.segment;
      }
    }
    return '';
  }
  function skipWord(w) {
    if (!w || /[가-힣ㄱ-ㆎ]/.test(w) || /^[\d\s.,]+$/.test(w)) return true;
    var lang = (voiceLang() || '').split('-')[0];
    if ((lang === 'zh' || lang === 'ja' || lang === 'ko') && /^[A-Za-zÀ-ɏ̀-ͯ]+$/.test(w)) return true;
    return false;
  }
  function savedMeaning(w) {
    var it = vocab().filter(function (v) { return v && (v.word === w || v.simplified === w || v.traditional === w); })[0];
    return it ? listText(String(it.korean || '').split('\n')[0]).slice(0, 80) || T('저장됨') : '';
  }
  function closeSheet() {
    sheetHit = null;
    if (sheetEl) sheetEl.classList.add('is-hidden');
  }
  function sheetOpen() { return Boolean(sheetEl && !sheetEl.classList.contains('is-hidden')); }
  function openSheet(word) {
    var lang = voiceLang();
    sheetEl.textContent = '';
    sheetEl.classList.remove('is-hidden');
    var head = el('div', 'wchat-sheet-head');
    head.appendChild(el('strong', 'wchat-sheet-word', word));
    var x = button('wchat-sheet-x', '✕', T('닫기'));
    x.addEventListener('click', closeSheet);
    head.appendChild(x);
    sheetEl.appendChild(head);
    var saved = savedMeaning(word);
    var seq = ++sheetSeq;
    if (saved) {
      sheetEl.appendChild(el('div', 'wchat-sheet-mean', T('내 단어장: {v}', { v: saved })));
    } else {
      // 내 단어장에 없으면 내장 사전 → (없거나 추정이면) Google 번역 뜻을 바로 (Gemini 사용량을 쓰지 않음)
      var gt = el('div', 'wchat-sheet-mean is-unset', T('뜻을 찾는 중…'));
      sheetEl.appendChild(gt);
      var D = window.OttSubDict;
      (D ? D.lookup(word, lang) : Promise.resolve(null)).catch(function () { return null; }).then(function (hit) {
        if (seq !== sheetSeq) return;
        if (hit && hit.meanings.length) {
          gt.textContent = '';
          gt.classList.remove('is-unset');
          gt.appendChild(document.createTextNode(hit.meanings.slice(0, 6).join(', ')));
          gt.appendChild(el('span', 'wchat-sheet-src', hit.guessed ? T('내장 사전 · 추정') : T('내장 사전')));
          var sub = [hit.reading, hit.note].filter(Boolean).join(' · ');
          if (sub) gt.appendChild(el('div', 'wchat-sheet-sub', sub));
          if (!hit.guessed) return;
        }
        var line = hit ? el('div', 'wchat-sheet-mean is-unset', T('번역 찾는 중…')) : gt;
        if (hit) gt.parentNode.insertBefore(line, gt.nextSibling);
        googleMeaning(word, hit ? hit.lang : lang).then(function (t) {
          if (seq !== sheetSeq) return;
          line.textContent = '';
          if (t) {
            line.classList.remove('is-unset');
            line.appendChild(document.createTextNode(t));
            line.appendChild(el('span', 'wchat-sheet-src', T('Google 번역')));
          } else if (hit) {
            line.remove();
          } else {
            line.textContent = T('뜻을 불러오지 못했어요. [뜻 보기]로 Gemini에게 물어보세요.');
          }
        });
      });
    }
    var ai = el('div', 'wchat-sheet-ai is-hidden');
    sheetEl.appendChild(ai);
    var row = el('div', 'wchat-sheet-actions');
    var say = button('wchat-sheet-btn', T('🔊 듣기'));
    say.addEventListener('click', function () { if (api.speak) api.speak(word, lang); });
    row.appendChild(say);
    // 배우는 언어 × 내 언어에 맞는 사전이 없으면 버튼 없음. 네이버가 아니면 사전 이름을 그대로
    var dl = api.dictLink ? api.dictLink(word, lang) : (api.dictUrl ? { url: api.dictUrl(word, lang), provider: 'naver' } : null);
    if (dl && dl.url) {
      var a = el('a', 'wchat-sheet-btn', dl.provider === 'naver' ? T('네이버 사전 ↗') : dl.label + ' ↗');
      a.href = dl.url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      row.appendChild(a);
    }
    var mean = button('wchat-sheet-btn', T('✨ 뜻 보기'), T('Gemini로 이 대화 속 뜻을 짧게'));
    var key = (lang || '') + '|' + word;
    var showMeaning = function (t) {
      ai.classList.remove('is-hidden');
      if (api.renderText) api.renderText(ai, t);
      else ai.textContent = t;
    };
    if (meaningCache[key]) showMeaning(meaningCache[key]);
    mean.addEventListener('click', async function () {
      if (meaningCache[key]) { showMeaning(meaningCache[key]); return; }
      mean.disabled = true;
      ai.classList.remove('is-hidden');
      ai.textContent = T('뜻을 찾는 중…');
      var ctx = '';
      var lastAi = messages.filter(function (m) { return m.role === 'model' && m.text.indexOf(word) !== -1; }).slice(-1)[0];
      if (lastAi) {
        var i = lastAi.text.indexOf(word);
        ctx = lastAi.text.slice(Math.max(0, i - 60), i + word.length + 60).replace(/\s+/g, ' ');
      }
      var prompt = '한국인 학습자에게 아래 ' + (lang || '') + ' 단어를 아주 짧게 설명해 주세요. 마크다운 기호 없이 2줄:\n' +
        '1줄: 발음(있으면) · 한국어 뜻 (이 문장에서 쓰인 뜻 먼저)\n2줄: 짧은 예문 — 한국어 해석\n단어: ' + word + (ctx ? '\n문장: ' + ctx : '');
      var r = await api.geminiRequest({ prompt: prompt, maxTokens: 220, totalMs: 30000 });
      mean.disabled = false;
      if (r.ok) {
        meaningCache[key] = r.text;
        showMeaning(r.text);
      } else {
        ai.textContent = Core() ? Core().describeError(r).line : (errT(r.error) || T('실패'));
      }
    });
    row.appendChild(mean);
    var ask = button('wchat-sheet-btn', T('💬 이 단어로 질문'));
    ask.addEventListener('click', function () {
      closeSheet();
      inputEl.value = '「' + word + '」는 무슨 뜻이고 어떻게 써? 예문도 알려 줘.';
      try { inputEl.focus(); } catch (_) {}
    });
    row.appendChild(ask);
    sheetEl.appendChild(row);
  }

  // Google 번역(gtx) 짧은 뜻: 번역 + 사전 뜻(있으면 품사별 앞쪽 몇 개). 실패하면 ''
  function gtLang(lang) {
    var l = String(lang || '').toLowerCase();
    if (!l) return 'auto';
    if (l === 'zh' || l === 'zh-hans' || l === 'zh-cn') return 'zh-CN';
    if (/^zh-(hant|tw|hk)/.test(l)) return 'zh-TW';
    if (l === 'he' || l === 'iw') return 'iw';
    return baseLang(l);
  }
  function googleMeaning(word, lang) {
    var sl = gtLang(lang);
    var key = sl + '|' + (globalThis.OttSubI18n && globalThis.OttSubI18n.lang ? globalThis.OttSubI18n.lang() : 'ko') + '|' + word;
    if (gtCache[key] != null) return Promise.resolve(gtCache[key]);
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, 8000);
    // 한국어 학습자는 뜻을 '내 언어'로
    var I = globalThis.OttSubI18n;
    var tl = I && I.learnsKorean && I.learnsKorean() ? gtLang(I.lang()) : 'ko';
    var url = 'https://translate.googleapis.com/translate_a/single?client=gtx&sl=' + encodeURIComponent(sl) + '&tl=' + encodeURIComponent(tl) + '&dt=t&dt=bd&q=' + encodeURIComponent(word);
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      clearTimeout(timer);
      if (!Array.isArray(d)) return '';
      var main = (Array.isArray(d[0]) ? d[0] : []).map(function (x) { return x && x[0] ? String(x[0]) : ''; }).join('').trim();
      var seen = {};
      var list = [];
      if (main) { seen[main] = true; list.push(main); }
      (Array.isArray(d[1]) ? d[1] : []).forEach(function (g) {
        (g && Array.isArray(g[1]) ? g[1] : []).slice(0, 3).forEach(function (t) {
          t = String(t || '').trim();
          if (t && !seen[t] && list.length < 5) { seen[t] = true; list.push(t); }
        });
      });
      var out = list.join(', ');
      if (api.maskSlur) out = api.maskSlur(out);
      // 번역해도 그대로면(고유명사 · 못 찾음) 뜻이 없는 것으로
      if (out === word) out = '';
      gtCache[key] = out;
      return out;
    }).catch(function () { clearTimeout(timer); return ''; });
  }

  // ── 화면 ──
  function viewH() {
    var vv = window.visualViewport;
    return Math.round(vv && vv.height ? vv.height : window.innerHeight);
  }
  // 휴대폰: 페이지가 스크롤되지 않게 채팅 높이를 하단 메뉴 위까지 딱 맞춤 (목록만 안에서 스크롤)
  function fitHeight() {
    if (!root || !host || host.classList.contains('is-hidden')) return;
    if (full) { root.style.height = viewH() + 'px'; return; }
    var mobile = Boolean(MOBILE_MQ && MOBILE_MQ.matches);
    document.body.classList.toggle('chat-on', mobile);
    var top = root.getBoundingClientRect().top + (window.scrollY || 0);
    var nav = document.querySelector('.bottom-nav');
    var navH = nav && getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().height : 0;
    var h = Math.round(viewH() - top - navH - (mobile ? 6 : 10));
    h = mobile ? Math.max(240, h) : Math.max(420, Math.min(h, 900));
    root.style.height = h + 'px';
    if (!mobile) return;
    // 그래도 남는 페이지 높이(여백 · 안내 띠)가 있으면 그만큼 줄임
    var over = document.documentElement.scrollHeight - window.innerHeight;
    if (over > 0) root.style.height = Math.max(240, h - over) + 'px';
    if (window.scrollY) window.scrollTo(0, 0);
  }

  // 크게 보기를 켤 때 방문 기록을 하나 넣어, 휴대폰 뒤로 가기 · 브라우저 뒤로 가기가 페이지를 떠나지 않고 크게 보기만 끄게 함
  var fullPushed = false;
  function setFull(on) {
    if (on) {
      applyFull(true);
      if (!fullPushed) {
        if (history.state && history.state.wchatFull) fullPushed = true; // 새로고침: 이미 넣어 둔 기록
        else try { history.pushState(Object.assign({}, history.state || {}, { wchatFull: true }), ''); fullPushed = true; } catch (_) {}
      }
      return;
    }
    applyFull(false);
    if (fullPushed) {
      fullPushed = false;
      try { history.back(); } catch (_) {}
    }
  }
  window.addEventListener('popstate', function (e) {
    var st = e.state || history.state;
    if (full && !(st && st.wchatFull)) {
      fullPushed = false;
      if (sheetOpen()) closeSheet();
      applyFull(false);
    }
  });
  function applyFull(on) {
    full = Boolean(on);
    document.body.classList.toggle('chat-full', full);
    if (fullBtn) {
      fullBtn.textContent = full ? T('작게 보기') : T('크게 보기');
      fullBtn.title = full ? T('원래 화면으로 (Esc)') : T('머리글과 메뉴를 숨기고 채팅을 화면 가득 보기');
      fullBtn.classList.toggle('is-on', full);
      fullBtn.setAttribute('aria-pressed', String(full));
    }
    try { if (full) sessionStorage.setItem(SS_FULL, '1'); else sessionStorage.removeItem(SS_FULL); } catch (_) {}
    if (!full) root.style.height = '';
    fitHeight();
    if (listEl) listEl.scrollTop = listEl.scrollHeight;
  }

  function build() {
    root = el('div', 'wchat');
    var head = el('div', 'wchat-head');
    var backBtn = button('wchat-back', '←', T('원래 화면으로 (Esc · 뒤로 가기)'));
    backBtn.setAttribute('aria-label', T('크게 보기 끄기'));
    backBtn.addEventListener('click', function () { setFull(false); });
    head.appendChild(backBtn);
    modesEl = el('div', 'wchat-modes');
    modesEl.setAttribute('role', 'tablist');
    PANES.forEach(function (p) {
      var b = button('wchat-mode-tab', p[1], p[2]);
      b.setAttribute('data-pane', p[0]);
      b.setAttribute('role', 'tab');
      b.addEventListener('click', function () { if (p[0] !== pane || histOpen) switchPane(p[0]); });
      modesEl.appendChild(b);
    });
    head.appendChild(modesEl);
    var tools = el('div', 'wchat-tools');
    var newBtn = button('wchat-tool', T('＋ 새 대화'), T('지금 탭의 대화는 지난 대화에 남겨 두고 새로 시작'));
    newBtn.addEventListener('click', newChat);
    histBtn = button('wchat-tool', T('🗂 지난 대화'), T('이 기기에 저장된 지난 대화'));
    histBtn.addEventListener('click', function () { if (!busy) { histOpen = !histOpen; render(); } });
    tools.appendChild(newBtn);
    tools.appendChild(histBtn);
    fullBtn = button('wchat-tool wchat-full-btn', T('크게 보기'), T('머리글과 메뉴를 숨기고 채팅을 화면 가득 보기'));
    fullBtn.setAttribute('aria-pressed', 'false');
    fullBtn.addEventListener('click', function () { setFull(!full); });
    tools.appendChild(fullBtn);
    head.appendChild(tools);
    root.appendChild(head);

    statusEl = el('div', 'wchat-status is-hidden');
    root.appendChild(statusEl);
    setupEl = el('div', 'wchat-setup is-hidden');
    root.appendChild(setupEl);
    listEl = el('div', 'wchat-list');
    root.appendChild(listEl);
    listEl.addEventListener('click', function (e) {
      if (e.target.closest('button, a, input, .wchat-me, .wchat-err')) return;
      if (!e.target.closest('.wchat-ai-text')) return;
      var sel = window.getSelection && window.getSelection();
      if (sel && String(sel).trim()) return; // 글을 고르는 중이면 그대로
      var w = wordAt(e.clientX, e.clientY);
      if (!w || skipWord(w)) { closeSheet(); return; }
      // 열려 있는 그 단어를 한 번 더 누르면 닫기
      if (sheetOpen() && sheetHit && lastHit && sheetHit.node === lastHit.node && sheetHit.index === lastHit.index) { closeSheet(); return; }
      openSheet(w);
      sheetHit = lastHit;
    });
    sheetEl = el('div', 'wchat-sheet is-hidden');
    sheetEl.setAttribute('role', 'dialog');
    sheetEl.setAttribute('aria-label', T('단어 뜻'));
    root.appendChild(sheetEl);

    composeEl = el('div', 'wchat-compose');
    pickerEl = el('div', 'wchat-picker is-hidden');
    pickerInput = el('input', 'wchat-pick-search');
    pickerInput.type = 'search';
    pickerInput.placeholder = T('단어 · 문장 · 뜻 · 작품명 검색 (누르면 붙이기)');
    pickerInput.addEventListener('input', renderPicker);
    pickerList = el('div', 'wchat-pick-list');
    pickerEl.appendChild(pickerInput);
    pickerEl.appendChild(pickerList);
    composeEl.appendChild(pickerEl);
    trayEl = el('div', 'wchat-tray is-hidden');
    composeEl.appendChild(trayEl);
    quickEl = el('div', 'wchat-quick is-hidden');
    composeEl.appendChild(quickEl);

    var row = el('div', 'wchat-input-row');
    inputEl = el('textarea', 'wchat-input');
    inputEl.rows = 2;
    inputEl.addEventListener('keydown', function (e) {
      // Enter 보내기 · Shift+Enter 줄바꿈 (확장 채팅과 같음, 한글 조합 중 Enter는 글자 확정)
      if (CP() && CP().isSendKey ? CP().isSendKey(e) : (e.key === 'Enter' && !e.shiftKey && !e.isComposing)) {
        e.preventDefault();
        sendMessage();
      }
    });
    sendBtn = button('wchat-send', T('보내기'));
    sendBtn.addEventListener('click', sendMessage);
    row.appendChild(inputEl);
    if (window.OttSubChatVoice) {
      micCtl = window.OttSubChatVoice.attachMic(row, { cls: 'wchat', input: inputEl, getLang: voiceLang, toast: toast });
    }
    row.appendChild(sendBtn);
    composeEl.appendChild(row);

    askToolsEl = el('div', 'wchat-subrow');
    langSel = el('select', 'wchat-lang');
    langSel.title = T('질문할 언어 — 🎤 말하기 · 🔊 듣기 · 단어장 알려 주기도 이 언어로 해요. 자동이면 붙인 단어나 단어장에 가장 많은 언어로');
    langSel.setAttribute('aria-label', T('질문 언어'));
    langSel.addEventListener('change', function () { setAskLang(langSel.value); });
    askToolsEl.appendChild(langSel);
    var pickBtn = button('wchat-mini', T('📒 내 단어'), T('단어장 · 표현 노트에서 골라 질문에 붙이기'));
    pickBtn.addEventListener('click', function () { togglePicker(); });
    askToolsEl.appendChild(pickBtn);
    vocabBtn = button('wchat-mini wchat-vocab-toggle', T('📒 단어장 알려 주기'), T('켜면 질문할 때마다 내 단어장 · 표현 노트(같은 언어, 최대 1,000단어 · 40문장 — 질문 · 작품과 가까운 것부터)를 Gemini에 함께 보냅니다. 내 단어장을 아는 답을 받는 대신 질문이 길어져 무료 사용량(분당 · 하루 한도)을 더 빨리 씁니다.'));
    vocabBtn.addEventListener('click', function () {
      useVocab = !useVocab;
      lsSet(LS_USE_VOCAB, useVocab);
      syncVocabBtn();
    });
    askToolsEl.appendChild(vocabBtn);
    vocabNoteEl = el('span', 'wchat-vocab-note', T('질문마다 내 단어(최대 1,000개)를 함께 보내 Gemini가 내 단어장을 알고 답해요. 대신 질문이 길어져 무료 사용량을 더 빨리 써요.'));
    vocabNoteEl.hidden = true;
    askToolsEl.appendChild(vocabNoteEl);
    askToolsEl.appendChild(el('span', 'wchat-note-inline', T('답에 나온 단어를 누르면 뜻을 볼 수 있어요')));
    composeEl.appendChild(askToolsEl);
    root.appendChild(composeEl);
    host.appendChild(root);
    window.addEventListener('resize', fitHeight);
    if (window.visualViewport) window.visualViewport.addEventListener('resize', fitHeight); // 휴대폰 키보드
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape' || !full) return;
      if (sheetOpen()) { closeSheet(); return; }
      setFull(false);
    });
  }

  // ── 질문 언어 ──
  // 고른 값은 다음 새 대화의 기본값으로 남고, 지금 대화가 있으면 그 대화 언어도 바꿈
  function setAskLang(v) {
    askLang = baseLang(v);
    lsSet(LS_ASK_LANG, askLang);
    if (pane === 'ask' && meta) {
      meta.lang = askLang;
      persist();
    }
    syncLangSel();
    if (micCtl) micCtl.sync();
  }
  function syncLangSel() {
    if (!langSel) return;
    var cur = baseLang((pane === 'ask' && meta && meta.lang) || askLang);
    var saved = savedLangs();
    var have = {};
    langSel.textContent = '';
    var auto = el('option', '', (saved.length ? T('언어: 자동 ({lang})', { lang: langLabel(saved[0][0]) }) : T('언어: 자동')));
    auto.value = '';
    langSel.appendChild(auto);
    var addGroup = function (label, list) {
      if (!list.length) return;
      var g = el('optgroup');
      g.label = label;
      list.forEach(function (x) {
        var o = el('option', '', (x[1] ? T('언어: {lang} · {n}개', { lang: langLabel(x[0]), n: x[1] }) : T('언어: {lang}', { lang: langLabel(x[0]) })));
        o.value = x[0];
        have[x[0]] = true;
        g.appendChild(o);
      });
      langSel.appendChild(g);
    };
    addGroup(T('내 단어장'), saved);
    var I18 = globalThis.OttSubI18n;
    var common = I18 && I18.learnsKorean && I18.learnsKorean() ? ['ko'].concat(COMMON_LANGS) : COMMON_LANGS; // '내 언어'가 한국어가 아니면 한국어도
    var others = common.filter(function (l) { return !saved.some(function (x) { return x[0] === l; }); }).map(function (l) { return [l, 0]; });
    if (cur && !have[cur] && others.every(function (x) { return x[0] !== cur; })) others.unshift([cur, 0]);
    addGroup(T('다른 언어'), others);
    langSel.value = cur;
    langSel.classList.toggle('is-on', Boolean(cur));
  }

  function syncVocabBtn() {
    if (!vocabBtn) return;
    vocabBtn.classList.toggle('is-on', useVocab);
    vocabBtn.setAttribute('aria-pressed', String(useVocab));
    vocabBtn.textContent = useVocab ? T('📒 단어장 알려 주는 중') : T('📒 단어장 알려 주기');
    if (vocabNoteEl) vocabNoteEl.hidden = !useVocab;
  }

  // ── 바깥에서 부르는 것 ──
  function init(opts) {
    if (root) return;
    api = opts || {};
    host = api.host || document.getElementById('tab-chat');
    if (!host) return;
    useVocab = lsGet(LS_USE_VOCAB, false) === true;
    askLang = baseLang(lsGet(LS_ASK_LANG, ''));
    loadSession();
    build();
    syncVocabBtn();
    // 새로고침으로 되살린 대화가 그사이 지워졌으면 비움, 다른 탭에서 지우면 여기서도 비움
    dropDeleted(readDeleted(), false);
    window.addEventListener('storage', function (e) {
      if (e.key === LS_DELETED) {
        var before = {};
        try { (JSON.parse(e.oldValue || '[]') || []).forEach(function (x) { before[String(x)] = true; }); } catch (_) {}
        var added = readDeleted().filter(function (x) { return !before[x]; });
        if (!dropDeleted(added, false) && histOpen) render();
      } else if (e.key === LS_THREADS && histOpen && !busy) {
        render();
      }
    });
    if (CP() && CP().setLevels && api.getLevels) CP().setLevels(api.getLevels());
  }
  // 탭을 열 때마다: 연습 시작 카드는 지금 단어장 기준으로 다시 고름
  function show() {
    if (!root) return;
    var keepFull = false;
    try { keepFull = sessionStorage.getItem(SS_FULL) === '1'; } catch (_) {}
    if (keepFull !== full) setFull(keepFull);
    if (pane !== 'ask' && !meta) setupBuiltFor[pane] = false;
    render();
    fitHeight();
    setTimeout(fitHeight, 60);
  }
  // 단어장 · 수준이 바뀌면 (동기화 뒤)
  function refresh() {
    if (!root) return;
    if (CP() && CP().setLevels && api.getLevels) CP().setLevels(api.getLevels());
    setupBuiltFor = { talk: false, write: false };
    if (!host.classList.contains('is-hidden') && !busy) render();
  }
  function askAbout(list) {
    if (!root) return;
    if (pane !== 'ask' && !busy) switchPane('ask');
    addItems(list);
    render();
    setTimeout(function () { try { inputEl.focus(); } catch (_) {} }, 50);
  }
  // 로그아웃 · 계정 바뀜: 이 탭의 대화도 비움 (지난 대화 목록은 study.js가 계정별 키로 지움)
  function reset() {
    paneData = { ask: { messages: [], meta: null }, talk: { messages: [], meta: null }, write: { messages: [], meta: null } };
    messages = [];
    meta = null;
    attached = [];
    histOpen = false;
    setupBuiltFor = { talk: false, write: false };
    try { sessionStorage.removeItem(SS_PANES); } catch (_) {}
    if (root && !busy) render();
  }

  // 다른 탭으로 떠날 때: 크게 보기 · 높이 맞춤을 풀어 다른 화면에 남지 않게 (크게 보기는 돌아오면 다시 켜짐)
  function leave() {
    if (micCtl && micCtl.isOn()) micCtl.stop();
    document.body.classList.remove('chat-on', 'chat-full');
    full = false;
    fullPushed = false;
    if (fullBtn) { fullBtn.textContent = T('크게 보기'); fullBtn.classList.remove('is-on'); fullBtn.setAttribute('aria-pressed', 'false'); }
  }

  window.OttSubStudyChat = { init: init, show: show, refresh: refresh, askAbout: askAbout, reset: reset, leave: leave, stopVoice: function () { if (micCtl && micCtl.isOn()) micCtl.stop(); } };
})();
