(function (global) {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };

  var LS_MATCH_BEST = 'ottsub_lab_match_best_v1';
  var LS_MATCH_HIDE_PINYIN = 'ottsub_lab_match_hide_pinyin';
  var LS_AI_REPORT = 'ottsub_lab_ai_report_v1';
  var LS_WRONG_ITEMS = 'ottsub_wrong_items_v1'; // 예전 틀림 횟수 (점수로 옮겨 감)
  var LS_QUIZ_SCORE = 'ottsub_quiz_score_v1';   // 항목별 퀴즈 점수 { key: [점수, 마지막 출제 ms] }
  var LS_QUIZ_SCORE_DIRTY = 'ottsub_quiz_score_dirty_v1'; // 아직 서버에 안 올린 점수 키
  var LS_QUIZ_SCORE_UID = 'ottsub_quiz_score_uid';       // 이 기기 점수의 주인(로그인 사용자)
  var LS_CARD_DAYS = 'ottsub_card_days_v1';           // 날짜별 카드 복습 수 { "YYYY-MM-DD": n } (최근 60일, 학습 물결용)

  var LANG_NAMES = {
    zh: T('중국어'), 'zh-Hans': T('중국어(간체)'), 'zh-Hant': T('중국어(번체)'),
    en: T('영어'), ja: T('일본어'), ko: T('한국어'), es: T('스페인어'), fr: T('프랑스어'),
    de: T('독일어'), pt: T('포르투갈어'), it: T('이탈리아어'), ru: T('러시아어'),
    vi: T('베트남어'), th: T('태국어'), id: T('인도네시아어'), ar: T('아랍어'), other: T('기타')
  };

  var labState = {
    matchHost: null,
    matchApi: null,
    matchSource: 'vocab',
    matchTimerId: null,
    matchStartMs: 0,
    matchElapsedEl: null,
    matchCombo: 0,
    matchMistakes: 0,
    matchMatched: 0,
    matchTotal: 0,
    matchPickedLeft: null,
    matchPickedRight: null,

    scrambleHost: null,
    scrambleApi: null,
    scrambleIdx: 0,
    scramblePool: [],
    scrambleTokens: [],
    scramblePicked: [],
    scrambleChecked: false,
    scrambleCorrect: false,
    scrambleResults: {},
    scrambleStates: {},
    scrambleConfirmFinish: false,
    scrambleLoggedIdx: {}, // 이미 퀴즈 기록에 넣은 문제 번호 (세트 중간에 나가도 푼 만큼 기록)

    statsHost: null,
    statsApi: null,
    reportLoading: false,
    reportError: '',

    speakHost: null,
    speakApi: null,
    speakSource: 'vocab',
    speakDeck: [],
    speakIdx: 0,
    speakHideOrig: true,
    speakScores: {},
    speakLoggedIdx: {}, // 이미 퀴즈 기록에 넣은 문제 번호 (세트 중간에 나가도 말한 만큼 기록)
    speakUseExample: false
  };

  // 퀴즈 효과음 (quiz-sfx.js 미로드 환경에서도 안전)
  function sfx(name, delayMs) {
    var S = global.OttSubSfx;
    if (!S || typeof S.play !== 'function') return;
    if (delayMs) setTimeout(function () { S.play(name); }, delayMs);
    else S.play(name);
  }

  // 퀴즈 자동 발음 설정 (quiz-sfx.js 미로드 시 기본 ON)
  function soundPref(key) {
    var S = global.OttSubSfx;
    return S && typeof S.getPref === 'function' ? S.getPref(key) : true;
  }

  function emitQuizLog(hostApi, entry) {
    // 짝 맞추기 · 문장 순서 · 말하기 완료 시 1회 호출됨
    sfx('complete', 350);
    if (hostApi && typeof hostApi.recordQuizLog === 'function') {
      try { hostApi.recordQuizLog(entry); } catch (_) {}
    }
  }

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function renderResultList(parent, rows, hostApi) {
    if (!rows || !rows.length) return;
    var list = document.createElement('div');
    list.className = 'quiz-result-list';
    rows.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'quiz-result-row';
      var badge = document.createElement('span');
      badge.className = 'quiz-res-badge ' + (r.status === 'ok' ? 'is-ok' : (r.status === 'err' ? 'is-err' : 'is-skip'));
      badge.textContent = r.badge;
      var txt = document.createElement('div');
      txt.className = 'quiz-res-text';
      var main = document.createElement('div');
      main.className = 'quiz-res-main';
      main.textContent = r.main;
      txt.appendChild(main);
      // 중국어 병음 등 발음 표기를 함께 (원문이 그대로 보이는 행만)
      var pin = r.item && r.item.pinyin ? String(r.item.pinyin).trim() : '';
      if (pin && pin !== String(r.main || '').trim()) {
        var pinEl = document.createElement('div');
        pinEl.className = 'quiz-res-pin';
        pinEl.textContent = pin;
        txt.appendChild(pinEl);
      }
      if (r.sub) {
        var sub = document.createElement('div');
        sub.className = 'quiz-res-sub';
        sub.textContent = r.sub;
        txt.appendChild(sub);
      }
      row.appendChild(badge);
      row.appendChild(txt);
      if (r.item && hostApi && typeof hostApi.toggleMastered === 'function') {
        var mBtn = document.createElement('button');
        mBtn.type = 'button';
        mBtn.className = 'status-toggle-btn mastery-toggle' + (r.item.mastered ? ' is-done' : '');
        mBtn.setAttribute('aria-pressed', r.item.mastered ? 'true' : 'false');
        mBtn.textContent = T('외움');
        mBtn.addEventListener('click', function () {
          hostApi.toggleMastered(r.kind || 'vocab', r.item);
          mBtn.className = 'status-toggle-btn mastery-toggle' + (r.item.mastered ? ' is-done' : '');
          mBtn.setAttribute('aria-pressed', r.item.mastered ? 'true' : 'false');
        });
        row.appendChild(mBtn);
      }
      list.appendChild(row);
    });
    parent.appendChild(list);
  }

  function loadJson(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {}
  }

  function shuffleArr(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = a[i];
      a[i] = a[j];
      a[j] = tmp;
    }
    return a;
  }

  // 시작 버튼을 누른 뒤 게임 영역(보기 버튼까지)이 화면 안에 들어오도록 아래로 스르륵 스크롤.
  // 카드가 화면보다 커도 위쪽이 헤더 밑으로 잘리지 않을 만큼만 내려간다. 모션 줄이기 설정이면 바로 이동.
  function revealBelow(el) {
    try {
      if (!el || !el.getBoundingClientRect) return;
      var rect = el.getBoundingClientRect();
      var navH = 0;
      var nav = document.querySelector('.bottom-nav');
      if (nav) {
        var nr = nav.getBoundingClientRect();
        if (nr.height > 0 && global.getComputedStyle(nav).display !== 'none') navH = nr.height;
      }
      var headerEl = document.querySelector('.app-header');
      var headerH = headerEl ? headerEl.getBoundingClientRect().height : 0;
      var topLimit = headerH + 10;
      var bottomLimit = global.innerHeight - navH - 12;
      var fits = rect.height <= (bottomLimit - topLimit);
      // 카드가 화면에 들어오면 카드 맨 위를 헤더 바로 아래에 맞춘다(시원하게 내려가서 보기까지 전부 보임).
      // 화면보다 크면 위쪽이 잘리지 않는 선까지만 내려간다.
      var delta = fits ? (rect.top - topLimit) : Math.min(rect.bottom - bottomLimit, rect.top - topLimit);
      if (Math.abs(delta) <= 2 || (!fits && delta <= 0)) return;
      var reduce = Boolean(global.matchMedia && global.matchMedia('(prefers-reduced-motion: reduce)').matches);
      global.scrollBy({ top: delta, behavior: reduce ? 'auto' : 'smooth' });
    } catch (_) {}
  }

  // 문장 순서: Space = 정답 확인 → (확인 뒤) 다음 문장. 확인 직후 0.45초 동안은 눌러도 넘어가지 않아 실수로 결과를 놓치지 않는다.
  function onScrambleKey(e) {
    var host = labState.scrambleHost;
    if (!host || !host.isConnected) return;
    if (!host.querySelector('.scramble-quiz') || !host.offsetParent) return;
    if (e.code !== 'Space' && e.key !== ' ') return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    var t = e.target;
    var tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
    if (tag === 'input' || tag === 'textarea' || tag === 'select' || tag === 'button' || tag === 'a' || (t && t.isContentEditable)) return;
    var prim = host.querySelector('.scramble-quiz .scr-primary');
    if (!prim) return;
    e.preventDefault();
    if (prim.disabled || Date.now() < (labState.scrambleKeyLockUntil || 0)) return;
    prim.click();
  }

  function bindScrambleKey() {
    if (labState.scrambleKeyBound) return;
    labState.scrambleKeyBound = true;
    document.addEventListener('keydown', onScrambleKey);
  }

  function unbindScrambleKey() {
    if (!labState.scrambleKeyBound) return;
    labState.scrambleKeyBound = false;
    document.removeEventListener('keydown', onScrambleKey);
  }

  // 문장 순서: 결과 화면(🏁)까지 가야만 기록되던 문제 — 세트 중간에 다른 탭·모드로 가거나 창을 닫아도
  // 정답 확인한 문장은 기록에 넣음. 같은 문장은 두 번 세지 않음(scrambleLoggedIdx).
  function flushScrambleLog(withSound) {
    var api = labState.scrambleApi;
    if (!api) return;
    var res = labState.scrambleResults || {};
    if (!labState.scrambleLoggedIdx) labState.scrambleLoggedIdx = {};
    var logged = labState.scrambleLoggedIdx;
    var total = 0;
    var ok = 0;
    Object.keys(res).forEach(function (k) {
      if (typeof res[k] !== 'boolean' || logged[k]) return;
      logged[k] = 1;
      total++;
      if (res[k]) ok++;
    });
    if (!total) return;
    var first = labState.scramblePool && labState.scramblePool[0];
    var entry = {
      mode: 'scramble',
      source: first && first.kind === 'vocab' ? 'vocab' : 'sentences',
      total: total,
      correct: ok,
      score: Math.round((ok / total) * 100)
    };
    if (withSound) { emitQuizLog(api, entry); return; }
    if (typeof api.recordQuizLog === 'function') {
      try { api.recordQuizLog(entry); } catch (_) {}
    }
  }

  // 말하기: 결과 화면까지 가지 않아도 채점된 항목은 기록에 넣음 (문장 순서와 같은 방식).
  // total = 이번에 새로 기록하는 채점 항목 수, correct = 그중 60점 이상, score = 평균 발음 점수
  function flushSpeakLog(withSound) {
    var api = labState.speakApi;
    if (!api) return;
    var scores = labState.speakScores || {};
    if (!labState.speakLoggedIdx) labState.speakLoggedIdx = {};
    var logged = labState.speakLoggedIdx;
    var total = 0;
    var ok = 0;
    var sum = 0;
    Object.keys(scores).forEach(function (k) {
      var sc = scores[k];
      if (typeof sc !== 'number' || logged[k]) return;
      logged[k] = 1;
      total++;
      sum += sc;
      if (sc >= 60) ok++;
    });
    if (!total) return;
    var entry = { mode: 'speak', source: labState.speakSource, total: total, correct: ok, score: Math.round(sum / total) };
    if (withSound) { emitQuizLog(api, entry); return; }
    if (typeof api.recordQuizLog === 'function') {
      try { api.recordQuizLog(entry); } catch (_) {}
    }
  }

  if (global.addEventListener) {
    global.addEventListener('pagehide', function () { flushScrambleLog(false); flushSpeakLog(false); });
  }

  function stop() {
    flushScrambleLog(false);
    flushSpeakLog(false);
    stopRain();
    unbindScrambleKey();
    if (labState.matchTimerId) {
      clearInterval(labState.matchTimerId);
      labState.matchTimerId = null;
    }
  }

  function isCjkText(text, lang) {
    var l = String(lang || '').toLowerCase();
    return l === 'zh' || l === 'zh-hans' || l === 'zh-hant' || l === 'ja' || l === 'ko' ||
      /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/.test(String(text || ''));
  }

  function splitSentenceToChips(sentence, lang) {
    var clean = String(sentence || '').trim();
    if (!clean) return [];
    if (isCjkText(clean, lang)) {
      var stripped = clean.replace(/[\s\u3000.,!?;:'"“”‘’()\[\]{}《》〈〉「」『』【】、。！？，；：]+/g, '');
      var chars = stripped.split('');
      if (chars.length <= 5) return chars;
      var targetChunks = Math.min(8, Math.max(4, Math.ceil(chars.length / 2.5)));
      var chunkSize = Math.max(2, Math.ceil(chars.length / targetChunks));
      var chunks = [];
      for (var i = 0; i < chars.length; i += chunkSize) {
        chunks.push(chars.slice(i, i + chunkSize).join(''));
      }
      return chunks;
    }
    var words = clean.replace(/[.,!?;:"“”()\[\]{}]+/g, '').trim().split(/\s+/).filter(Boolean);
    if (words.length <= 8) return words;
    var grouped = [];
    for (var w = 0; w < words.length; w += 2) {
      grouped.push(words.slice(w, w + 2).join(' '));
    }
    return grouped;
  }

  function getWrongItemKey(kind, item) {
    if (!item || typeof item !== 'object') return '';
    var k = kind === 'sentences' ? 's' : 'v';
    var raw = item.clientId || item.id || (k === 's' ? item.sentence : item.word) || '';
    return raw ? (k + ':' + String(raw).trim().toLowerCase()) : '';
  }

  // ===== 항목별 퀴즈 점수 (기기별 localStorage) =====
  // 기본 0점, 틀리면 -2 · 맞히면 +1 (찍어서 맞을 수 있으니 틀린 쪽을 더 크게), 범위 -6 ~ +4.
  // 스피드 O/X처럼 찍기 확률이 높은 모드는 light: 틀리면 -1 · 맞혀도 0.
  // 점수가 낮을수록 출제 확률이 높고(pickWeighted), 0 미만이면 🔥 취약 단어.
  // 예전 틀림 횟수(LS_WRONG_ITEMS)는 처음 읽을 때 점수로 옮김(횟수 × -2).
  var SCORE_MIN = -6;
  var SCORE_MAX = 4;
  var STALE_MS = 14 * 86400000;

  function loadScoreMap() {
    var map = loadJson(LS_QUIZ_SCORE, null);
    if (map && typeof map === 'object') return map;
    map = {};
    var dirty = {};
    var legacy = loadJson(LS_WRONG_ITEMS, {});
    Object.keys(legacy || {}).forEach(function (k) {
      var n = Number(legacy[k]) || 0;
      // 언제 풀었는지 모르므로 가장 오래된 시각(1ms)으로 — 다른 기기의 실제 기록이 있으면 그쪽이 이김
      if (n > 0) { map[k] = [Math.max(SCORE_MIN, -2 * n), 1]; dirty[k] = 1; }
    });
    saveJson(LS_QUIZ_SCORE, map);
    saveJson(LS_QUIZ_SCORE_DIRTY, dirty);
    return map;
  }

  function getItemScoreRec(map, kind, item) {
    var key = getWrongItemKey(kind, item);
    var rec = key ? map[key] : null;
    return Array.isArray(rec) ? { s: Number(rec[0]) || 0, t: Number(rec[1]) || 0 } : null;
  }

  function getItemScore(kind, item) {
    var rec = getItemScoreRec(loadScoreMap(), kind, item);
    return rec ? rec.s : 0;
  }

  function recordWrongItem(kind, item, isWrong, opts) {
    var key = getWrongItemKey(kind, item);
    if (!key) return;
    var light = Boolean(opts && opts.light);
    var map = loadScoreMap();
    var cur = Array.isArray(map[key]) ? (Number(map[key][0]) || 0) : 0;
    var delta = isWrong ? (light ? -1 : -2) : (light ? 0 : 1);
    var next = Math.max(SCORE_MIN, Math.min(SCORE_MAX, cur + delta));
    if (!isWrong && cur < 0 && next >= 0) bumpBadgeCounter('recover'); // 🔥 약점 극복 배지
    map[key] = [next, Date.now()];
    saveJson(LS_QUIZ_SCORE, map);
    var dirty = loadJson(LS_QUIZ_SCORE_DIRTY, {});
    dirty[key] = 1;
    saveJson(LS_QUIZ_SCORE_DIRTY, dirty);
    try { global.dispatchEvent(new global.CustomEvent('ottsub:quiz-score-changed')); } catch (_) {}
    // 틀린 항목을 카드 복습 등 다른 기능이 알 수 있게 알림 (Pages: 카드 복습에 오늘 넣기)
    if (isWrong) {
      try {
        global.dispatchEvent(new global.CustomEvent('ottsub:quiz-wrong', { detail: { kind: kind, item: item } }));
      } catch (_) {}
    }
  }

  function isWrongItem(kind, item) {
    return getItemScore(kind, item) < 0;
  }

  // 항목을 지우면 이 기기의 점수도 지움 (서버 쪽은 DB 트리거가 지움)
  function forgetItemScore(kind, item) {
    var key = getWrongItemKey(kind, item);
    if (!key) return;
    var map = loadScoreMap();
    var dirty = loadJson(LS_QUIZ_SCORE_DIRTY, {});
    if (!(key in map) && !(key in dirty)) return;
    delete map[key];
    delete dirty[key];
    saveJson(LS_QUIZ_SCORE, map);
    saveJson(LS_QUIZ_SCORE_DIRTY, dirty);
  }

  // ===== 퀴즈 점수 클라우드 동기화 (네트워크는 각 앱이: Pages study.js / PC vocab.js→background) =====
  // 서버 테이블 quiz_item_scores: item_key · score · seen_at. 쓰기는 rpc/upsert_my_quiz_scores.
  // 계정이 바뀌면(로그인 사용자 다름) 이 기기의 점수를 비움. 로그인 전에 푼 기록은 처음 로그인한 계정으로 올림.
  function setScoreOwner(uid) {
    uid = String(uid || '');
    if (!uid) return;
    var prev = '';
    try { prev = global.localStorage.getItem(LS_QUIZ_SCORE_UID) || ''; } catch (_) {}
    if (prev && prev !== uid) {
      saveJson(LS_QUIZ_SCORE, {});
      saveJson(LS_QUIZ_SCORE_DIRTY, {});
      saveJson(LS_BADGES, null); // 배지도 계정마다 따로
    }
    try { global.localStorage.setItem(LS_QUIZ_SCORE_UID, uid); } catch (_) {}
  }

  // 아직 서버에 안 올린 점수 (최대 limit개)
  function getDirtyScoreRows(limit) {
    var map = loadScoreMap();
    var dirty = loadJson(LS_QUIZ_SCORE_DIRTY, {});
    var rows = [];
    Object.keys(dirty).forEach(function (k) {
      if (rows.length >= (limit || 500)) return;
      var rec = map[k];
      if (!Array.isArray(rec)) return;
      var ms = Number(rec[1]) || 1;
      rows.push({ item_key: k, score: Number(rec[0]) || 0, seen_at: new Date(ms).toISOString() });
    });
    return rows;
  }

  // 올린 뒤: 그사이 다시 바뀌지 않은 항목만 '올림' 처리
  function markScoresSynced(rows) {
    var map = loadScoreMap();
    var dirty = loadJson(LS_QUIZ_SCORE_DIRTY, {});
    (rows || []).forEach(function (r) {
      var rec = map[r.item_key];
      if (Array.isArray(rec) && new Date(Number(rec[1]) || 0).toISOString() === r.seen_at) delete dirty[r.item_key];
    });
    saveJson(LS_QUIZ_SCORE_DIRTY, dirty);
  }

  // 서버 점수 합치기: 더 최근에 푼 쪽(seen_at)이 이김. 반영한 개수를 돌려줌
  function mergeRemoteScores(rows) {
    if (!Array.isArray(rows) || !rows.length) return 0;
    var map = loadScoreMap();
    var dirty = loadJson(LS_QUIZ_SCORE_DIRTY, {});
    var changed = 0;
    rows.forEach(function (r) {
      if (!r || !r.item_key) return;
      var k = String(r.item_key);
      var ms = Date.parse(r.seen_at) || 0;
      var s = Math.max(SCORE_MIN, Math.min(SCORE_MAX, Number(r.score) || 0));
      var rec = map[k];
      var localMs = Array.isArray(rec) ? (Number(rec[1]) || 0) : -1;
      if (ms > localMs) {
        map[k] = [s, ms];
        delete dirty[k];
        changed++;
      } else if (ms === localMs && Array.isArray(rec) && Number(rec[0]) === s) {
        delete dirty[k];
      }
    });
    saveJson(LS_QUIZ_SCORE, map);
    saveJson(LS_QUIZ_SCORE_DIRTY, dirty);
    return changed;
  }

  // 출제 가중치: -6 → 4배, 0 → 1배, +4 → 0.3배. 퀴즈에 한 번도 안 나온 항목 1.2배,
  // 2주 넘게 안 나온 항목은 점수가 높아도 1배 이상으로 되살림(잊어버릴 때쯤 다시 확인)
  function itemWeight(map, kind, item, now) {
    var rec = getItemScoreRec(map, kind, item);
    if (!rec) return 1.2;
    var w = rec.s < 0 ? 1 + (-rec.s) * 0.5 : 1 - rec.s * 0.175;
    if (rec.t && now - rec.t > STALE_MS) w = Math.max(w, 1) * 1.3;
    return Math.max(0.3, w);
  }

  // 가중 무작위 n개 (같은 항목 중복 없음). 감싼 객체면 getRef(x) → { kind, item }으로 실제 항목을 알려 줌
  function pickWeighted(kind, items, n, getRef) {
    var list = Array.isArray(items) ? items : [];
    var map = loadScoreMap();
    var now = Date.now();
    return list.map(function (it) {
      var ref = getRef ? getRef(it) : null;
      var w = ref ? itemWeight(map, ref.kind, ref.item, now) : itemWeight(map, kind, it, now);
      return { it: it, key: Math.pow(Math.random(), 1 / w) };
    }).sort(function (a, b) { return b.key - a.key; }).slice(0, n).map(function (x) { return x.it; });
  }

  function getFilteredPool(apiObj, sourceKind) {
    var data = apiObj.getData();
    var langFilter = data.langFilter || 'all';
    var masteryFilter = data.masteryFilter || 'all';
    var weakOnly = Boolean(data.weakOnly);
    var list = sourceKind === 'sentences' ? (data.sentences || []) : (data.vocab || []);
    var valid = list.filter(function (it) {
      if (masteryFilter !== 'mastered' && it.mastered) return false;
      if (weakOnly && !isWrongItem(sourceKind, it)) return false;
      var main = sourceKind === 'sentences' ? it.sentence : it.word;
      var mean = sourceKind === 'sentences' ? it.translation : it.korean;
      return Boolean(main && mean);
    });
    if (langFilter !== 'all') {
      var byLang = valid.filter(function (it) { return it.lang === langFilter; });
      if (byLang.length >= 4) return byLang;
    }
    return valid;
  }

  // ===== 1. Speed Match (used inside Quiz tab) =====
  function renderMatchInto(containerEl, hostApi, sourceKind) {
    stop();
    labState.matchHost = containerEl;
    labState.matchApi = hostApi;
    labState.matchSource = sourceKind === 'sentences' ? 'sentences' : 'vocab';
    clearEl(containerEl);

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card';

    var top = document.createElement('div');
    top.className = 'lab-head-row';
    var titleEl = document.createElement('span');
    titleEl.style.cssText = 'font-size:13.5px; font-weight:800; color:var(--text);';
    titleEl.textContent = labState.matchSource === 'sentences' ? T('💬 표현 노트 짝 맞추기') : T('📖 단어장 짝 맞추기');

    var metaRight = document.createElement('div');
    metaRight.className = 'lab-meta-row';
    var timerSpan = document.createElement('span');
    timerSpan.className = 'lab-timer-pill';
    timerSpan.textContent = T('0.0초');
    var comboSpan = document.createElement('span');
    comboSpan.className = 'lab-combo-pill';
    comboSpan.textContent = T('콤보 0');
    var bestMap = loadJson(LS_MATCH_BEST, {});
    var bestSec = bestMap[labState.matchSource];
    var bestSpan = document.createElement('span');
    bestSpan.className = 'lab-best-pill';
    bestSpan.textContent = bestSec ? T('최고 {sec}초', { sec: bestSec.toFixed(1) }) : T('첫 도전');

    metaRight.appendChild(timerSpan);
    metaRight.appendChild(comboSpan);
    metaRight.appendChild(bestSpan);
    top.appendChild(titleEl);
    top.appendChild(metaRight);
    card.appendChild(top);

    var pool = getFilteredPool(hostApi, labState.matchSource);
    if (pool.length < 3) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.style.marginTop = '10px';
      empty.textContent = T('짝 맞추기를 시작하려면 최소 3개 이상의 저장된 항목이 필요합니다.');
      card.appendChild(empty);
      containerEl.appendChild(card);
      return;
    }

    var items = pickWeighted(labState.matchSource, pool, Math.min(6, pool.length));

    labState.matchCombo = 0;
    labState.matchMistakes = 0;
    labState.matchMatched = 0;
    labState.matchTotal = items.length;
    labState.matchPickedLeft = null;
    labState.matchPickedRight = null;
    labState.matchStartMs = 0;
    labState.matchElapsedEl = timerSpan;

    var started = false;
    var canUseKeyboard = false;
    try {
      canUseKeyboard = Boolean(window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches);
    } catch (_) { canUseKeyboard = false; }

    var hint = document.createElement('div');
    hint.className = 'lab-hint';
    hint.textContent = T('왼쪽 단어를 먼저 훑어보고, 시작하면 오른쪽 뜻이 나타납니다. 빠르게 짝지어 보세요!');
    card.appendChild(hint);

    // Start button floats in the vertical middle of the (still hidden) meaning column, so the left words stay readable.
    var startRow = document.createElement('div');
    startRow.style.cssText = 'position:absolute; top:0; bottom:0; right:0; left:calc(50% + 4px); display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:2;';
    var startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn btn-primary';
    startBtn.style.cssText = 'pointer-events:auto; display:inline-flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-width:132px; max-width:92%; padding:12px 18px; font-size:15px; font-weight:800; line-height:1.2; border-radius:12px; box-shadow:0 6px 18px rgba(15,23,42,0.22);';
    var startLabel = document.createElement('span');
    startLabel.textContent = T('▶ 시작하기');
    startBtn.appendChild(startLabel);
    if (canUseKeyboard) {
      var keyHint = document.createElement('span');
      keyHint.style.cssText = 'font-size:11.5px; font-weight:600; opacity:0.85;';
      keyHint.textContent = '(Space)';
      startBtn.appendChild(keyHint);
    }
    startRow.appendChild(startBtn);

    var grid = document.createElement('div');
    grid.className = 'lab-match-grid';

    var hidePinyin = Boolean(loadJson(LS_MATCH_HIDE_PINYIN, false));
    var hasAnyPinyin = items.some(function (x) { return Boolean(x.pinyin); });
    if (hasAnyPinyin) {
      var pyToggleBtn = document.createElement('button');
      pyToggleBtn.type = 'button';
      pyToggleBtn.className = 'btn btn-sm' + (hidePinyin ? ' is-active' : '');
      pyToggleBtn.textContent = hidePinyin ? T('👁️ 병음 보이기') : T('🙈 병음 가리기');
      pyToggleBtn.addEventListener('click', function () {
        hidePinyin = !hidePinyin;
        saveJson(LS_MATCH_HIDE_PINYIN, hidePinyin);
        pyToggleBtn.classList.toggle('is-active', hidePinyin);
        pyToggleBtn.textContent = hidePinyin ? T('👁️ 병음 보이기') : T('🙈 병음 가리기');
        Array.prototype.slice.call(grid.querySelectorAll('.lab-tile-sub')).forEach(function (el) {
          el.classList.toggle('is-hidden', hidePinyin);
        });
      });
      metaRight.appendChild(pyToggleBtn);
    }

    var leftList = shuffleArr(items);
    var rightList = shuffleArr(items);

    function ensureTimerStarted() {
      if (labState.matchStartMs) return;
      labState.matchStartMs = Date.now();
      labState.matchTimerId = setInterval(function () {
        if (!labState.matchElapsedEl) return;
        var sec = (Date.now() - labState.matchStartMs) / 1000;
        labState.matchElapsedEl.textContent = T('{sec}초', { sec: sec.toFixed(1) });
      }, 100);
    }

    var resultHost = document.createElement('div');
    var wrongIds = {};

    function tryResolvePair() {
      if (!labState.matchPickedLeft || !labState.matchPickedRight) return;
      var l = labState.matchPickedLeft;
      var r = labState.matchPickedRight;
      labState.matchPickedLeft = null;
      labState.matchPickedRight = null;
      l.el.classList.remove('is-selected');
      r.el.classList.remove('is-selected');

      if (l.id === r.id) {
        l.el.classList.add('is-matched');
        r.el.classList.add('is-matched');
        l.el.disabled = true;
        r.el.disabled = true;
        labState.matchMatched++;
        labState.matchCombo++;
        comboSpan.textContent = T('콤보 {n}', { n: labState.matchCombo });
        if (labState.matchMatched < labState.matchTotal) sfx('tick');

        if (labState.matchMatched >= labState.matchTotal) {
          stop();
          var elapsed = Math.max(0.1, (Date.now() - (labState.matchStartMs || Date.now())) / 1000);
          timerSpan.textContent = T('{sec}초', { sec: elapsed.toFixed(1) });
          var isNewBest = !bestSec || elapsed < bestSec;
          if (labState.matchTotal >= 6) noteBadgeBest({ match: elapsed });
          if (isNewBest) {
            bestMap[labState.matchSource] = elapsed;
            saveJson(LS_MATCH_BEST, bestMap);
            bestSpan.textContent = T('최고 {sec}초', { sec: elapsed.toFixed(1) });
          }
          clearEl(resultHost);
          var done = document.createElement('div');
          done.className = 'lab-done-box';
          var title = document.createElement('div');
          title.className = 'lab-done-title';
          title.textContent = isNewBest ? T('🏆 신기록 달성! {sec}초', { sec: elapsed.toFixed(1) }) : T('🎉 클리어! {sec}초', { sec: elapsed.toFixed(1) });
          var sub = document.createElement('div');
          sub.className = 'lab-done-sub';
          sub.textContent = T('총 {pairs}쌍 완료 · 실수 {miss}회', { pairs: labState.matchTotal, miss: labState.matchMistakes });
          var retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'btn btn-primary';
          retryBtn.style.marginTop = '12px';
          retryBtn.textContent = T('🔄 새 문제');
          retryBtn.addEventListener('click', function () {
            renderMatchInto(containerEl, hostApi, labState.matchSource);
          });
          var matchRows = items.map(function (it) {
            var hadWrong = Boolean(wrongIds[it.id]);
            return {
              status: hadWrong ? 'err' : 'ok',
              badge: hadWrong ? '✕' : '✓',
              main: labState.matchSource === 'sentences' ? it.sentence : it.word,
              sub: labState.matchSource === 'sentences' ? it.translation : it.korean,
              item: it,
              kind: labState.matchSource
            };
          });
          done.appendChild(title);
          done.appendChild(sub);
          renderResultList(done, matchRows, hostApi);
          done.appendChild(retryBtn);
          resultHost.appendChild(done);
          items.forEach(function (it) {
            recordWrongItem(labState.matchSource, it, Boolean(wrongIds[it.id]));
          });
          var wrongPairCount = items.filter(function (it) { return Boolean(wrongIds[it.id]); }).length;
          var cleanPairs = Math.max(0, labState.matchTotal - wrongPairCount);
          var matchScore = labState.matchTotal > 0 ? Math.round((cleanPairs / labState.matchTotal) * 100) : 100;
          emitQuizLog(hostApi, {
            mode: 'match',
            source: labState.matchSource,
            total: labState.matchTotal,
            correct: cleanPairs,
            score: matchScore,
            sec: Number(elapsed.toFixed(1))
          });
        }
      } else {
        labState.matchCombo = 0;
        labState.matchMistakes++;
        sfx('wrong');
        wrongIds[l.id] = true;
        wrongIds[r.id] = true;
        comboSpan.textContent = T('콤보 0');
        l.el.classList.add('is-wrong');
        r.el.classList.add('is-wrong');
        setTimeout(function () {
          l.el.classList.remove('is-wrong');
          r.el.classList.remove('is-wrong');
        }, 360);
      }
    }

    function makeLeftBtn(it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lab-tile';
      b.textContent = labState.matchSource === 'sentences' ? it.sentence : it.word;
      if (it.pinyin && String(it.pinyin).trim() !== String(labState.matchSource === 'sentences' ? it.sentence : it.word).trim()) {
        var sub = document.createElement('span');
        sub.className = 'lab-tile-sub' + (hidePinyin ? ' is-hidden' : '');
        sub.textContent = it.pinyin;
        b.appendChild(sub);
      }
      b.addEventListener('click', function () {
        if (b.disabled || !started) return;
        ensureTimerStarted();
        if (labState.matchPickedLeft) labState.matchPickedLeft.el.classList.remove('is-selected');
        b.classList.add('is-selected');
        labState.matchPickedLeft = { id: it.id, el: b };
        tryResolvePair();
      });
      return b;
    }

    function makeRightBtn(it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'lab-tile is-meaning';
      b.textContent = '❔';
      b.style.opacity = '0.55';
      b.setAttribute('aria-label', T('시작하면 뜻이 공개됩니다'));
      b.setAttribute('data-meaning', labState.matchSource === 'sentences' ? it.translation : it.korean);
      b.addEventListener('click', function () {
        if (b.disabled || !started) return;
        ensureTimerStarted();
        if (labState.matchPickedRight) labState.matchPickedRight.el.classList.remove('is-selected');
        b.classList.add('is-selected');
        labState.matchPickedRight = { id: it.id, el: b };
        tryResolvePair();
      });
      return b;
    }

    for (var i = 0; i < leftList.length; i++) {
      grid.appendChild(makeLeftBtn(leftList[i]));
      grid.appendChild(makeRightBtn(rightList[i]));
    }

    function onStartKey(e) {
      if (started || !card.isConnected) {
        document.removeEventListener('keydown', onStartKey);
        return;
      }
      if (e.code !== 'Space' && e.key !== ' ') return;
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      var t = e.target;
      var tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || (t && t.isContentEditable)) return;
      // Only when the match card is actually on screen (quiz tab visible)
      if (!card.offsetParent) return;
      e.preventDefault();
      startGame();
    }

    function startGame() {
      if (started) return;
      started = true;
      document.removeEventListener('keydown', onStartKey);
      Array.prototype.slice.call(grid.querySelectorAll('.lab-tile.is-meaning')).forEach(function (el) {
        el.textContent = el.getAttribute('data-meaning') || '';
        el.removeAttribute('data-meaning');
        el.removeAttribute('aria-label');
        el.style.opacity = '';
      });
      if (startRow.parentNode) startRow.parentNode.removeChild(startRow);
      hint.textContent = T('왼쪽 원어와 오른쪽 한국어 뜻을 빠르게 짝지어 보세요!');
      ensureTimerStarted();
    }

    startBtn.addEventListener('click', startGame);
    document.addEventListener('keydown', onStartKey);

    var boardWrap = document.createElement('div');
    boardWrap.className = 'lab-match-board';
    boardWrap.style.position = 'relative';
    boardWrap.appendChild(grid);
    boardWrap.appendChild(startRow);
    card.appendChild(boardWrap);
    card.appendChild(resultHost);
    containerEl.appendChild(card);
  }

  // ===== 2. Sentence Scramble (used inside Quiz tab) =====
  function buildScramblePool(apiObj) {
    var data = apiObj.getData();
    var langFilter = data.langFilter || 'all';
    var masteryFilter = data.masteryFilter || 'all';
    var weakOnly = Boolean(data.weakOnly);
    var candidates = [];
    (data.sentences || []).forEach(function (s) {
      if (masteryFilter !== 'mastered' && s.mastered) return;
      if (weakOnly && !isWrongItem('sentences', s)) return;
      if (s.sentence && s.translation) {
        candidates.push({ text: s.sentence, ko: s.translation, lang: s.lang, show: s.showTitle || '', item: s, kind: 'sentences' });
      }
    });
    if (candidates.length === 0) {
      (data.vocab || []).forEach(function (v) {
        if (masteryFilter !== 'mastered' && v.mastered) return;
        if (weakOnly && !isWrongItem('vocab', v)) return;
        if (v.sentenceZh && v.sentenceKo) {
          candidates.push({ text: v.sentenceZh, ko: v.sentenceKo, lang: v.lang, show: v.showTitle || '', item: v, kind: 'vocab' });
        }
      });
    }
    if (langFilter !== 'all') {
      var byLang = candidates.filter(function (c) { return c.lang === langFilter; });
      if (byLang.length > 0) candidates = byLang;
    }
    var multiChip = candidates.filter(function (c) {
      return splitSentenceToChips(c.text, c.lang).length >= 2;
    });
    if (multiChip.length > 0) candidates = multiChip;
    return pickWeighted('', candidates, 10, function (c) { return { kind: c.kind, item: c.item }; });
  }

  function loadScrambleItem(idx) {
    if (labState.scramblePool.length === 0) return;
    labState.scrambleConfirmFinish = false;
    if (idx >= labState.scramblePool.length) {
      labState.scrambleIdx = labState.scramblePool.length;
      return;
    }
    labState.scrambleIdx = Math.max(0, idx);
    if (!labState.scrambleStates) labState.scrambleStates = {};
    var st = labState.scrambleStates[labState.scrambleIdx];
    if (!st) {
      var item = labState.scramblePool[labState.scrambleIdx];
      var chips = splitSentenceToChips(item.text, item.lang);
      st = {
        tokens: shuffleArr(chips.map(function (c, i) { return { id: i, text: c }; })),
        picked: [],
        checked: false,
        correct: false,
        hinted: false,
        reveal: false
      };
      labState.scrambleStates[labState.scrambleIdx] = st;
    }
    // 이미 풀던 문제로 돌아오면 고른 조각·확인 결과를 그대로 복원 (실수로 넘어가도 잃지 않도록)
    labState.scrambleTokens = st.tokens;
    labState.scramblePicked = st.picked;
    labState.scrambleChecked = st.checked;
    labState.scrambleCorrect = st.correct;
  }

  function scrambleUnanswered() {
    var list = [];
    for (var i = 0; i < labState.scramblePool.length; i++) {
      if (typeof labState.scrambleResults[i] !== 'boolean') list.push(i);
    }
    return list;
  }

  // 문장 순서 문제 유형: mix(전체 — 3문제마다 듣기) · read(보고 맞추기) · listen(듣고 맞추기). 기기별 저장
  var LS_SCRAMBLE_TYPE = 'ottsub_scramble_type_v1';

  function getScrambleType() {
    try {
      var v = global.localStorage.getItem(LS_SCRAMBLE_TYPE);
      return v === 'read' || v === 'listen' ? v : 'mix';
    } catch (_) {
      return 'mix';
    }
  }

  function setScrambleType(t) {
    try { global.localStorage.setItem(LS_SCRAMBLE_TYPE, t === 'read' || t === 'listen' ? t : 'mix'); } catch (_) {}
  }

  function renderScrambleView() {
    var containerEl = labState.scrambleHost;
    var hostApi = labState.scrambleApi;
    if (!containerEl || !hostApi) return;
    clearEl(containerEl);

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card scramble-quiz';

    if (labState.scramblePool.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = T('문장 순서 맞추기를 하려면 2어절 이상의 표현 노트나 예문이 있는 단어를 저장해 주세요.');
      card.appendChild(empty);
      containerEl.appendChild(card);
      return;
    }

    if (labState.scrambleIdx >= labState.scramblePool.length) {
      var totalSc = labState.scramblePool.length;
      var okSc = 0;
      var scRows = labState.scramblePool.map(function (it, idx) {
        var r = labState.scrambleResults[idx];
        if (r === true) okSc++;
        return {
          status: r === true ? 'ok' : (r === false ? 'err' : 'skip'),
          badge: r === true ? '✓' : (r === false ? '✕' : '-'),
          main: it.text,
          sub: it.ko,
          item: it.item,
          kind: it.kind
        };
      });
      var scPct = totalSc > 0 ? Math.round((okSc / totalSc) * 100) : 0;
      var doneBox = document.createElement('div');
      doneBox.className = 'lab-done-box';
      doneBox.style.marginTop = '0';
      doneBox.appendChild(buildScoreSummary(okSc, totalSc));
      var doneTitle = document.createElement('div');
      doneTitle.className = 'lab-done-title';
      doneTitle.textContent = T('🎉 문장 순서 세트 완료! ({ok} / {total} · {pct}%)', { ok: okSc, total: totalSc, pct: scPct });
      var doneSub = document.createElement('div');
      doneSub.className = 'lab-done-sub';
      doneSub.textContent = T('이번 세트 결과 요약');
      var backBtn = document.createElement('button');
      backBtn.type = 'button';
      backBtn.className = 'btn';
      backBtn.style.cssText = 'margin-top:12px;margin-right:8px;';
      backBtn.textContent = T('← 문제로 돌아가기');
      backBtn.title = T('결과를 보기 전의 마지막 문제로 돌아갑니다');
      backBtn.addEventListener('click', function () {
        loadScrambleItem(labState.scramblePool.length - 1);
        renderScrambleView();
      });
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-primary';
      retryBtn.style.marginTop = '12px';
      retryBtn.textContent = T('🔄 새 문제');
      retryBtn.addEventListener('click', function () {
        renderScrambleInto(containerEl, hostApi, true);
      });
      doneBox.appendChild(doneTitle);
      doneBox.appendChild(doneSub);
      renderResultList(doneBox, scRows, hostApi);
      doneBox.appendChild(backBtn);
      doneBox.appendChild(retryBtn);
      card.appendChild(doneBox);
      containerEl.appendChild(card);
      flushScrambleLog(true);
      return;
    }

    var idx = labState.scrambleIdx;
    var total = labState.scramblePool.length;
    var item = labState.scramblePool[idx];
    var expChips = splitSentenceToChips(item.text, item.lang);
    var expectedClean = expChips.join('');
    // 문제별 상태 저장 (조각을 고르거나 확인할 때마다 이 함수가 다시 불리므로 여기서 동기화)
    var st = labState.scrambleStates && labState.scrambleStates[idx];
    if (!st) { loadScrambleItem(idx); st = labState.scrambleStates[idx]; }
    st.tokens = labState.scrambleTokens;
    st.picked = labState.scramblePicked;
    st.checked = labState.scrambleChecked;
    st.correct = labState.scrambleCorrect;
    var sType = getScrambleType();
    var isListen = Boolean(global.speechSynthesis) && (sType === 'listen' || (sType === 'mix' && idx % 3 === 2));
    var goTo = function (n) {
      loadScrambleItem(n);
      renderScrambleView();
    };

    // 머리줄: ‹ 문장 3 / 10 › — 이동 화살표는 아래 '정답 확인'과 멀리 둬서 실수로 누르지 않게
    var head = document.createElement('div');
    head.className = 'scr-head';
    var prevNav = document.createElement('button');
    prevNav.type = 'button';
    prevNav.className = 'scr-nav';
    prevNav.textContent = '‹';
    prevNav.title = T('이전 문장 (풀던 상태가 그대로 남아 있어요)');
    prevNav.setAttribute('aria-label', T('이전 문장'));
    prevNav.disabled = idx === 0;
    prevNav.addEventListener('click', function () { goTo(idx - 1); });
    var prog = document.createElement('div');
    prog.className = 'scr-title';
    var progMain = document.createElement('span');
    progMain.className = 'scr-title-main';
    progMain.textContent = T('문장 {i} / {total}', { i: idx + 1, total: total });
    prog.appendChild(progMain);
    if (item.show) {
      var progShow = document.createElement('span');
      progShow.className = 'scr-title-sub';
      progShow.textContent = item.show;
      prog.appendChild(progShow);
    }
    var nextNav = document.createElement('button');
    nextNav.type = 'button';
    nextNav.className = 'scr-nav';
    nextNav.textContent = '›';
    nextNav.title = T('다음 문장 (안 푼 문제는 그대로 남아 있어요)');
    nextNav.setAttribute('aria-label', T('다음 문장'));
    if (idx >= total - 1) {
      nextNav.textContent = '🏁';
      nextNav.title = T('결과 보기');
      nextNav.setAttribute('aria-label', T('결과 보기'));
    }
    nextNav.addEventListener('click', function () {
      if (idx < total - 1) { goTo(idx + 1); return; }
      if (scrambleUnanswered().length > 0) {
        labState.scrambleConfirmFinish = true;
        renderScrambleView();
      } else {
        goTo(total);
      }
    });
    head.appendChild(prevNav);
    head.appendChild(prog);
    head.appendChild(nextNav);
    card.appendChild(head);

    // 문제 점: 정답·오답·건너뜀을 한눈에, 눌러서 바로 이동
    var dots = document.createElement('div');
    dots.className = 'scr-dots';
    for (var di = 0; di < total; di++) {
      var dot = document.createElement('button');
      var r = labState.scrambleResults[di];
      var visited = Boolean(labState.scrambleStates && labState.scrambleStates[di]);
      dot.type = 'button';
      dot.className = 'scr-dot' +
        (di === idx ? ' is-current' : '') +
        (r === true ? ' is-ok' : (r === false ? ' is-err' : (visited && di !== idx ? ' is-skip' : '')));
      dot.title = T('{i}번 문장', { i: di + 1 }) + (r === true ? T(' · 정답') : (r === false ? T(' · 오답') : (visited ? T(' · 아직 안 풀었어요') : '')));
      dot.setAttribute('aria-label', dot.title);
      dot.addEventListener('click', (function (n) { return function () { goTo(n); }; })(di));
      dots.appendChild(dot);
    }
    card.appendChild(dots);

    // 문제 상자: 뜻 보고 맞추기 / 듣고 맞추기 (유형 칩에 따라)
    var promptBox = document.createElement('div');
    promptBox.className = 'lab-scramble-prompt' + (isListen ? ' is-listen' : '');
    if (isListen) {
      var lTag = document.createElement('div');
      lTag.className = 'scr-tag';
      lTag.textContent = T('🎧 듣고 맞추기');
      var lBtn = document.createElement('button');
      lBtn.type = 'button';
      lBtn.className = 'btn btn-primary scr-listen-btn';
      lBtn.textContent = T('🔊 문장 듣기');
      lBtn.addEventListener('click', function () { hostApi.speakText(item.text, item.lang); });
      promptBox.appendChild(lTag);
      promptBox.appendChild(lBtn);
      if (st.reveal || labState.scrambleChecked) {
        var lKo = document.createElement('div');
        lKo.className = 'scr-listen-ko';
        lKo.textContent = item.ko;
        promptBox.appendChild(lKo);
      } else {
        var lReveal = document.createElement('button');
        lReveal.type = 'button';
        lReveal.className = 'btn btn-sm';
        lReveal.textContent = T('💬 뜻 보기');
        lReveal.addEventListener('click', function () { st.reveal = true; renderScrambleView(); });
        promptBox.appendChild(lReveal);
      }
    } else {
      var mTag = document.createElement('div');
      mTag.className = 'scr-tag';
      mTag.textContent = T('💬 이 뜻이 되도록 맞춰 보세요');
      var mTxt = document.createElement('div');
      mTxt.className = 'scr-prompt-text';
      mTxt.textContent = item.ko;
      promptBox.appendChild(mTag);
      promptBox.appendChild(mTxt);
    }
    card.appendChild(promptBox);

    // 답 자리: 고른 조각 + 남은 빈칸 (확인 후에는 틀린 자리만 빨갛게)
    var ansBox = document.createElement('div');
    ansBox.className = 'lab-answer-zone' + (labState.scrambleChecked ? (labState.scrambleCorrect ? ' is-correct' : ' is-wrong') : '');
    var lockedCorrect = labState.scrambleChecked && labState.scrambleCorrect;
    labState.scramblePicked.forEach(function (tok, pos) {
      var chip = document.createElement('button');
      chip.type = 'button';
      var mis = labState.scrambleChecked && !labState.scrambleCorrect && expChips[pos] !== tok.text;
      chip.className = 'lab-chip is-picked' + (mis ? ' is-misplaced' : '') + (labState.scrambleChecked && !mis ? ' is-right' : '');
      chip.textContent = tok.text;
      chip.disabled = lockedCorrect;
      chip.addEventListener('click', function () {
        if (labState.scrambleChecked && labState.scrambleCorrect) return;
        labState.scramblePicked.splice(pos, 1);
        labState.scrambleChecked = false;
        renderScrambleView();
      });
      ansBox.appendChild(chip);
    });
    for (var sl = labState.scramblePicked.length; sl < labState.scrambleTokens.length; sl++) {
      var slot = document.createElement('span');
      slot.className = 'scr-slot';
      slot.textContent = String(sl + 1);
      ansBox.appendChild(slot);
    }
    card.appendChild(ansBox);

    var poolBox = document.createElement('div');
    poolBox.className = 'lab-chip-pool';
    labState.scrambleTokens.forEach(function (tok) {
      var used = labState.scramblePicked.some(function (p) { return p.id === tok.id; });
      var chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'lab-chip' + (used ? ' is-used' : '');
      chip.textContent = tok.text;
      chip.disabled = used || lockedCorrect;
      chip.addEventListener('click', function () {
        labState.scramblePicked.push(tok);
        labState.scrambleChecked = false;
        renderScrambleView();
      });
      poolBox.appendChild(chip);
    });
    card.appendChild(poolBox);

    // 확인 후 피드백
    if (labState.scrambleChecked) {
      var fb = document.createElement('div');
      fb.className = 'lab-feedback ' + (labState.scrambleCorrect ? 'is-ok' : 'is-err');
      fb.textContent = labState.scrambleCorrect
        ? T('정답입니다! 🎉  {text}', { text: item.text }) + (st.hinted ? T('  (힌트를 써서 점수에는 반영되지 않았어요)') : '')
        : T('조금 달라요! 빨간 조각이 틀린 자리예요. 정답: {text}', { text: item.text });
      card.appendChild(fb);
    }

    // 아래줄: 보조(비우기·힌트) … 주 버튼(정답 확인 → 확인 뒤엔 다음)
    var actions = document.createElement('div');
    actions.className = 'scr-actions';

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-sm';
    resetBtn.textContent = T('↺ 비우기');
    resetBtn.disabled = lockedCorrect || labState.scramblePicked.length === 0;
    resetBtn.addEventListener('click', function () {
      labState.scramblePicked = [];
      labState.scrambleChecked = false;
      renderScrambleView();
    });
    actions.appendChild(resetBtn);

    var hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = 'btn btn-sm';
    hintBtn.textContent = T('💡 힌트');
    hintBtn.title = T('다음에 올 조각 하나를 알려 줍니다 (쓰면 이 문제는 점수에 반영되지 않아요)');
    hintBtn.disabled = lockedCorrect || labState.scramblePicked.length >= labState.scrambleTokens.length;
    hintBtn.addEventListener('click', function () {
      var keep = 0;
      while (keep < labState.scramblePicked.length && labState.scramblePicked[keep].text === expChips[keep]) keep++;
      labState.scramblePicked = labState.scramblePicked.slice(0, keep);
      var wantText = expChips[keep];
      var tok = null;
      for (var ti = 0; ti < labState.scrambleTokens.length; ti++) {
        var cand = labState.scrambleTokens[ti];
        var taken = labState.scramblePicked.some(function (p) { return p.id === cand.id; });
        if (!taken && cand.text === wantText) { tok = cand; break; }
      }
      if (tok) labState.scramblePicked.push(tok);
      labState.scrambleChecked = false;
      st.hinted = true;
      renderScrambleView();
    });
    actions.appendChild(hintBtn);

    var primary = document.createElement('button');
    primary.type = 'button';
    primary.className = 'btn btn-primary scr-primary';
    var isLast = idx === total - 1;
    if (labState.scrambleChecked) {
      primary.textContent = isLast ? T('결과 보기 🏁') : T('다음 문장 →');
      primary.addEventListener('click', function () {
        if (isLast) {
          var left = scrambleUnanswered();
          if (left.length > 0) {
            labState.scrambleConfirmFinish = true;
            renderScrambleView();
            return;
          }
        }
        goTo(idx + 1);
      });
    } else {
      primary.textContent = T('정답 확인');
      primary.disabled = labState.scramblePicked.length < labState.scrambleTokens.length;
      primary.addEventListener('click', function () {
        var userStr = labState.scramblePicked.map(function (p) { return p.text; }).join('');
        labState.scrambleKeyLockUntil = Date.now() + 450;
        labState.scrambleChecked = true;
        labState.scrambleCorrect = userStr === expectedClean;
        labState.scrambleResults[idx] = labState.scrambleCorrect;
        if (!(labState.scrambleCorrect && st.hinted)) recordWrongItem(item.kind, item.item, !labState.scrambleCorrect);
        sfx(labState.scrambleCorrect ? 'correct' : 'wrong');
        // 틀렸을 때도 정답 문장을 들려줌
        if (soundPref('scrambleReadAnswer')) hostApi.speakText(item.text, item.lang);
        renderScrambleView();
      });
    }
    var canKey = false;
    try { canKey = Boolean(global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches); } catch (_) {}
    if (canKey) {
      var keyHint = document.createElement('span');
      keyHint.className = 'scr-key';
      keyHint.textContent = 'Space';
      primary.appendChild(keyHint);
    }
    actions.appendChild(primary);
    card.appendChild(actions);

    // 안 푼 문제가 남은 채로 끝내려 할 때 한 번 더 확인
    if (labState.scrambleConfirmFinish) {
      var left2 = scrambleUnanswered();
      var warn = document.createElement('div');
      warn.className = 'scr-confirm';
      var warnTxt = document.createElement('div');
      warnTxt.className = 'scr-confirm-text';
      warnTxt.textContent = T('아직 안 푼 문장이 {n}개 있어요 ({list}번). 지금 끝낼까요?', { n: left2.length, list: left2.map(function (n) { return n + 1; }).join(', ') });
      var warnBtns = document.createElement('div');
      warnBtns.className = 'scr-confirm-btns';
      var goBack = document.createElement('button');
      goBack.type = 'button';
      goBack.className = 'btn btn-primary btn-sm';
      goBack.textContent = T('돌아가서 풀기');
      goBack.addEventListener('click', function () { goTo(left2[0]); });
      var endNow = document.createElement('button');
      endNow.type = 'button';
      endNow.className = 'btn btn-sm';
      endNow.textContent = T('그대로 끝내기');
      endNow.addEventListener('click', function () {
        labState.scrambleConfirmFinish = false;
        labState.scrambleIdx = total;
        renderScrambleView();
      });
      warnBtns.appendChild(goBack);
      warnBtns.appendChild(endNow);
      warn.appendChild(warnTxt);
      warn.appendChild(warnBtns);
      card.appendChild(warn);
    }

    containerEl.appendChild(card);
  }

  function renderScrambleInto(containerEl, hostApi, forceReset) {
    stop();
    labState.scrambleHost = containerEl;
    labState.scrambleApi = hostApi;
    bindScrambleKey();
    if (forceReset || labState.scramblePool.length === 0) {
      labState.scrambleResults = {};
      labState.scrambleStates = {};
      labState.scrambleLoggedIdx = {};
      labState.scramblePool = buildScramblePool(hostApi);
      loadScrambleItem(0);
    }
    renderScrambleView();
  }

  // ===== 3. Learning Stats & AI Report Tab =====
  // 카드 한 장을 평가할 때마다 호스트(Pages study-cards.js · PC vocab.js)가 호출 → 오늘 날짜 칸 +1 (60일 보관)
  function loadCardDays() {
    try {
      var raw = global.localStorage.getItem(LS_CARD_DAYS);
      var v = raw ? JSON.parse(raw) : null;
      return v && typeof v === 'object' ? v : {};
    } catch (_) {
      return {};
    }
  }

  function recordCardReview() {
    var map = loadCardDays();
    var k = formatDayKey(new Date());
    map[k] = (Number(map[k]) || 0) + 1;
    var keys = Object.keys(map).sort();
    while (keys.length > 60) delete map[keys.shift()];
    try { global.localStorage.setItem(LS_CARD_DAYS, JSON.stringify(map)); } catch (_) {}
    bumpBadgeCounter('cards');
  }

  // 날짜별 카드 복습 수: 이 기기 기록과, 동기화된 카드 일정(마지막 복습 시각 u)으로 센 수 중 큰 값.
  // 오늘은 카드 일일 기록(cardToday)과도 비교 (다른 기기에서 한 복습도 반영되도록)
  function computeCardsByDay(data) {
    var out = {};
    var log = loadCardDays();
    Object.keys(log).forEach(function (k) { out[k] = Number(log[k]) || 0; });
    var srs = data && data.cardSrs && typeof data.cardSrs === 'object' ? data.cardSrs : null;
    if (srs) {
      var fromSrs = {};
      Object.keys(srs).forEach(function (key) {
        var rec = srs[key];
        var u = rec && Number(rec.u);
        if (!u) return;
        var k = formatDayKey(new Date(u));
        fromSrs[k] = (fromSrs[k] || 0) + 1;
      });
      Object.keys(fromSrs).forEach(function (k) { out[k] = Math.max(out[k] || 0, fromSrs[k]); });
    }
    var todayK = formatDayKey(new Date());
    var ct = Number(data && data.cardToday) || 0;
    if (ct > (out[todayK] || 0)) out[todayK] = ct;
    return out;
  }

  function formatDayKey(d) {
    var y = d.getFullYear();
    var m = d.getMonth() + 1;
    var day = d.getDate();
    return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function computeStreakWithFreeze(activeDayMap) {
    var today = new Date();
    var totalActive = 0;
    for (var i = 0; i < 90; i++) {
      var d0 = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i);
      if (activeDayMap[formatDayKey(d0)]) totalActive++;
    }
    var earnedFreezes = Math.min(3, Math.floor(totalActive / 7));
    var freezesLeft = earnedFreezes;
    // 연속 = 실제로 공부한 날 수. 보호권은 하루 빈 날을 건너 그 전에 공부한 날로 이어 줄 때만 쓰고, 빈 날은 세지 않음.
    // (예전엔 연속이 끝난 뒤의 빈 날에도 보호권을 쓰며 하루씩 더해 3일 공부가 5일로 보였음 — 2026-12-22)
    var streak = 0;
    var usedFreezes = 0;
    var pending = 0; // 아직 이어 줄 공부한 날을 못 찾은 빈 날
    var pendingKeys = [];
    var frozenDays = {}; // 보호권으로 이어진 빈 날 (통계 달력에 노란 칸)
    for (var off = 0; off < 90; off++) {
      var sd = new Date(today.getFullYear(), today.getMonth(), today.getDate() - off);
      var k = formatDayKey(sd);
      if (activeDayMap[k]) {
        streak++;
        usedFreezes += pending;
        freezesLeft -= pending;
        pendingKeys.forEach(function (pk) { frozenDays[pk] = true; });
        pending = 0;
        pendingKeys = [];
      } else if (off === 0) {
        continue; // 오늘은 아직 안 했어도 어제까지의 연속을 그대로 보여 줌
      } else if (streak > 0 && pending < freezesLeft) {
        pending++;
        pendingKeys.push(k);
      } else {
        break;
      }
    }
    return { streak: streak, freezes: freezesLeft, usedFreezes: usedFreezes, frozenDays: frozenDays };
  }

  // '공부한 날' 지도: 단어 · 표현 저장, 퀴즈, 카드 복습 중 하나라도 한 날.
  // 물결 달력 · 연속 물결 · 퀴즈 성과 · 배지 · 랭킹 카드가 모두 이 하나로 센다 (예전엔 곳마다 달라 숫자가 어긋났음 — 2026-12-22)
  function computeActiveDayMap(data) {
    var map = {};
    var vocab = Array.isArray(data && data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data && data.sentences) ? data.sentences : [];
    vocab.concat(sents).forEach(function (it) {
      if (!it || !it.savedAt) return;
      var dt = new Date(it.savedAt);
      if (!isNaN(dt.getTime())) map[formatDayKey(dt)] = true;
    });
    (Array.isArray(data && data.quizLog) ? data.quizLog : []).forEach(function (q) {
      if (!q) return;
      var k = q.day ? String(q.day) : '';
      if (!k && q.at) {
        var qd = new Date(q.at);
        if (!isNaN(qd.getTime())) k = formatDayKey(qd);
      }
      if (k) map[k] = true;
    });
    var cards = computeCardsByDay(data);
    Object.keys(cards).forEach(function (k) { if (cards[k] > 0) map[k] = true; });
    return map;
  }

  // 연속 물결(보호권 포함) — { streak, freezes, usedFreezes }
  function computeStreak(data) {
    return computeStreakWithFreeze(computeActiveDayMap(data));
  }

  function computeWaveLevel(data) {
    var vocab = Array.isArray(data && data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data && data.sentences) ? data.sentences : [];
    var quizLog = Array.isArray(data && data.quizLog) ? data.quizLog : [];
    var allItems = vocab.concat(sents);
    var totalSaved = allItems.length;
    var mastered = allItems.filter(function (x) { return x && x.mastered; }).length;
    var totalQuizQ = 0;
    var perfectSets = 0;
    quizLog.forEach(function (q) {
      if (!q) return;
      totalQuizQ += Math.max(0, Number(q.total) || 0);
      if (Number(q.score) >= 100) perfectSets++;
    });
    var xp = (totalSaved * 5) + (mastered * 10) + (totalQuizQ * 3) + (perfectSets * 10);
    var level = Math.floor(Math.sqrt(xp / 50)) + 1;
    var curLvXp = Math.pow(level - 1, 2) * 50;
    var nextLvXp = Math.pow(level, 2) * 50;
    var span = Math.max(1, nextLvXp - curLvXp);
    var progressPct = Math.max(0, Math.min(100, Math.round(((xp - curLvXp) / span) * 100)));
    var title = T('💧 물방울');
    if (level >= 100) title = T('🌟 수평선 너머');
    else if (level >= 50) title = T('✨ 끝없는 바다');
    else if (level >= 30) title = T('🧭 대양');
    else if (level >= 20) title = T('🌌 심해');
    else if (level >= 15) title = T('🌀 깊은바다');
    else if (level >= 10) title = T('🌊 파도');
    else if (level >= 5) title = T('🫧 잔물결');
    return {
      xp: xp,
      level: level,
      title: title,
      label: 'Lv.' + level + ' ' + title,
      nextLvXp: nextLvXp,
      progressPct: progressPct
    };
  }

  // ===== 공통 시각 요소: 점수 링 · 진행 막대 (순수 DOM/SVG, innerHTML 미사용) =====
  var SVG_NS = 'http://www.w3.org/2000/svg';
  function buildRing(pct, opts) {
    var o = opts || {};
    var size = o.size || 96;
    var stroke = o.stroke || 9;
    var r = (size - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var v = Math.max(0, Math.min(100, Number(pct) || 0));
    var wrap = document.createElement('div');
    wrap.className = 'ss-ring' + (o.cls ? ' ' + o.cls : '');
    wrap.style.width = size + 'px';
    wrap.style.height = size + 'px';
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('aria-hidden', 'true');
    var track = document.createElementNS(SVG_NS, 'circle');
    track.setAttribute('class', 'ss-ring-track');
    var fill = document.createElementNS(SVG_NS, 'circle');
    fill.setAttribute('class', 'ss-ring-fill');
    [track, fill].forEach(function (c) {
      c.setAttribute('cx', size / 2);
      c.setAttribute('cy', size / 2);
      c.setAttribute('r', r);
      c.setAttribute('fill', 'none');
      c.setAttribute('stroke-width', stroke);
    });
    fill.setAttribute('stroke-linecap', 'round');
    fill.setAttribute('stroke-dasharray', String(circ));
    fill.setAttribute('stroke-dashoffset', String(circ));
    fill.setAttribute('transform', 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')');
    svg.appendChild(track);
    svg.appendChild(fill);
    wrap.appendChild(svg);
    var label = document.createElement('div');
    label.className = 'ss-ring-label';
    var big = document.createElement('div');
    big.className = 'ss-ring-big';
    big.textContent = o.big != null ? String(o.big) : (Math.round(v) + '%');
    label.appendChild(big);
    if (o.small) {
      var sm = document.createElement('div');
      sm.className = 'ss-ring-small';
      sm.textContent = o.small;
      label.appendChild(sm);
    }
    wrap.appendChild(label);
    // 다음 프레임에 채워서 차오르는 애니메이션
    var apply = function () { fill.setAttribute('stroke-dashoffset', String(circ * (1 - v / 100))); };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(function () { requestAnimationFrame(apply); });
    else apply();
    return wrap;
  }

  function buildProgressBar(done, total) {
    var track = document.createElement('div');
    track.className = 'ss-progress';
    track.setAttribute('role', 'progressbar');
    track.setAttribute('aria-valuemin', '0');
    track.setAttribute('aria-valuemax', String(total));
    track.setAttribute('aria-valuenow', String(done));
    var fill = document.createElement('div');
    fill.className = 'ss-progress-fill';
    fill.style.width = (total > 0 ? Math.max(0, Math.min(100, (done / total) * 100)) : 0) + '%';
    track.appendChild(fill);
    return track;
  }

  // 결과 화면 맨 위: 점수 링 + 한 줄 칭찬 + 맞음/틀림 칩
  function buildScoreSummary(correct, total) {
    var pct = total > 0 ? Math.round((correct / total) * 100) : 0;
    var box = document.createElement('div');
    box.className = 'ss-score-summary' + (pct >= 80 ? ' is-great' : (pct >= 50 ? ' is-ok' : ' is-low'));
    box.appendChild(buildRing(pct, { size: 112, stroke: 10, big: pct + '%', small: correct + ' / ' + total, cls: 'is-score' }));
    var side = document.createElement('div');
    side.className = 'ss-score-side';
    var msg = document.createElement('div');
    msg.className = 'ss-score-msg';
    msg.textContent = pct === 100 ? T('🏆 완벽해요!') : (pct >= 80 ? T('🎉 아주 잘했어요!') : (pct >= 50 ? T('👍 좋아요, 한 번 더!') : T('💪 틀린 건 다시 만나요')));
    var chips = document.createElement('div');
    chips.className = 'ss-score-chips';
    var okC = document.createElement('span');
    okC.className = 'ss-chip is-ok';
    okC.textContent = T('✓ 맞음 {n}', { n: correct });
    var errC = document.createElement('span');
    errC.className = 'ss-chip is-err';
    errC.textContent = T('✕ 틀림 {n}', { n: Math.max(0, total - correct) });
    chips.appendChild(okC);
    chips.appendChild(errC);
    side.appendChild(msg);
    side.appendChild(chips);
    box.appendChild(side);
    return box;
  }

  // ===== 도넛(파이) 차트: 순수 SVG/DOM — 상위 7개 + 기타, 가운데에 합계, 옆에 범례(이름·개수·비율) =====
  var PIE_COLORS = ['#2563eb', '#0ea5e9', '#14b8a6', '#22c55e', '#f59e0b', '#f97316', '#ef4444', '#8b5cf6'];
  var PIE_OTHER = '#94a3b8';
  function buildPieChart(entries, opts) {
    var o = opts || {};
    var list = entries.filter(function (e) { return e && e.value > 0; }).sort(function (a, b) { return b.value - a.value; });
    var MAXN = 7;
    if (list.length > MAXN + 1) {
      var restSum = list.slice(MAXN).reduce(function (s, e) { return s + e.value; }, 0);
      list = list.slice(0, MAXN).concat([{ label: T('기타'), value: restSum, other: true }]);
    }
    var total = list.reduce(function (s, e) { return s + e.value; }, 0);
    var wrap = document.createElement('div');
    wrap.className = 'stats-pie';
    var size = 132;
    var stroke = 22;
    var r = (size - stroke) / 2;
    var circ = 2 * Math.PI * r;
    var box = document.createElement('div');
    box.className = 'stats-pie-box';
    box.style.width = size + 'px';
    box.style.height = size + 'px';
    var svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + size + ' ' + size);
    svg.setAttribute('width', size);
    svg.setAttribute('height', size);
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', T('분포 차트'));
    var base = document.createElementNS(SVG_NS, 'circle');
    base.setAttribute('class', 'ss-ring-track');
    base.setAttribute('cx', size / 2);
    base.setAttribute('cy', size / 2);
    base.setAttribute('r', r);
    base.setAttribute('fill', 'none');
    base.setAttribute('stroke-width', stroke);
    svg.appendChild(base);
    var offset = 0;
    var gap = list.length > 1 ? 2 : 0;
    list.forEach(function (e, i) {
      var color = e.other ? PIE_OTHER : PIE_COLORS[i % PIE_COLORS.length];
      e.color = color;
      var seg = (e.value / total) * circ;
      var c = document.createElementNS(SVG_NS, 'circle');
      c.setAttribute('cx', size / 2);
      c.setAttribute('cy', size / 2);
      c.setAttribute('r', r);
      c.setAttribute('fill', 'none');
      c.setAttribute('stroke', color);
      c.setAttribute('stroke-width', stroke);
      c.setAttribute('stroke-dasharray', Math.max(0, seg - gap) + ' ' + (circ - Math.max(0, seg - gap)));
      c.setAttribute('stroke-dashoffset', String(-offset));
      c.setAttribute('transform', 'rotate(-90 ' + size / 2 + ' ' + size / 2 + ')');
      var tip = document.createElementNS(SVG_NS, 'title');
      tip.textContent = e.label + ' ' + (o.unit ? T(o.unit, { n: e.value }) : e.value) + ' (' + Math.round((e.value / total) * 100) + '%)';
      c.appendChild(tip);
      svg.appendChild(c);
      offset += seg;
    });
    box.appendChild(svg);
    var center = document.createElement('div');
    center.className = 'ss-ring-label';
    var cb = document.createElement('div');
    cb.className = 'ss-ring-big';
    cb.textContent = String(total);
    var cs = document.createElement('div');
    cs.className = 'ss-ring-small';
    cs.textContent = o.centerLabel || T('합계');
    center.appendChild(cb);
    center.appendChild(cs);
    box.appendChild(center);
    wrap.appendChild(box);

    var legend = document.createElement('div');
    legend.className = 'stats-pie-legend';
    list.forEach(function (e) {
      var row = document.createElement('div');
      row.className = 'stats-pie-row';
      var dot = document.createElement('span');
      dot.className = 'stats-pie-dot';
      dot.style.background = e.color;
      var name = document.createElement('span');
      name.className = 'stats-pie-name';
      name.textContent = e.label;
      var cnt = document.createElement('span');
      cnt.className = 'stats-pie-val';
      cnt.textContent = o.unit ? T(o.unit, { n: e.value }) : String(e.value);
      var pct = document.createElement('span');
      pct.className = 'stats-pie-pct';
      pct.textContent = Math.round((e.value / total) * 100) + '%';
      row.appendChild(dot);
      row.appendChild(name);
      row.appendChild(cnt);
      row.appendChild(pct);
      legend.appendChild(row);
    });
    wrap.appendChild(legend);
    return wrap;
  }

  // ===== 통계 화면 (2026-12-22 다시 짬) =====
  // 개요(학습 현황 · 오늘 미션 · 학습 활동) / 퀴즈 / 단어장(언어 · 작품) / 배지 / AI 리포트.
  // 숫자는 한 가지 글자색으로, 색은 막대 · 물결 칸 같은 그래프에만. 제목에는 이모지를 붙이지 않음 (AGENTS.md §6).
  function buildStatHead(titleText, right) {
    var head = document.createElement('div');
    head.className = 'st-head';
    var t = document.createElement('div');
    t.className = 'st-title';
    t.textContent = titleText;
    head.appendChild(t);
    if (right) {
      if (typeof right === 'string') {
        var r = document.createElement('div');
        r.className = 'st-head-meta';
        r.textContent = right;
        head.appendChild(r);
      } else {
        head.appendChild(right);
      }
    }
    return head;
  }

  // 숫자 줄: [{ lbl, val, sub }] — 칸마다 상자를 두지 않고 세로 구분선만
  function buildKpiStrip(items) {
    var wrap = document.createElement('div');
    wrap.className = 'st-kpis';
    items.forEach(function (k) {
      var box = document.createElement('div');
      box.className = 'st-kpi';
      var l = document.createElement('div');
      l.className = 'st-kpi-lbl';
      l.textContent = k.lbl;
      var v = document.createElement('div');
      v.className = 'st-kpi-val';
      v.textContent = k.val;
      box.appendChild(l);
      box.appendChild(v);
      if (k.sub) {
        var s = document.createElement('div');
        s.className = 'st-kpi-sub';
        s.textContent = k.sub;
        box.appendChild(s);
      }
      wrap.appendChild(box);
    });
    return wrap;
  }

  // 날짜별 활동 수: 저장 · 퀴즈(세트 · 문제) · 카드
  function computeActivityByDay(data) {
    var vocab = Array.isArray(data && data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data && data.sentences) ? data.sentences : [];
    var saves = {};
    vocab.concat(sents).forEach(function (it) {
      if (!it || !it.savedAt) return;
      var dt = new Date(it.savedAt);
      if (isNaN(dt.getTime())) return;
      var key = formatDayKey(dt);
      saves[key] = (saves[key] || 0) + 1;
    });
    var sets = {};
    var qs = {};
    (Array.isArray(data && data.quizLog) ? data.quizLog : []).forEach(function (q) {
      var k = q && q.day ? String(q.day) : '';
      if (!k && q && q.at) {
        var qd = new Date(q.at);
        if (!isNaN(qd.getTime())) k = formatDayKey(qd);
      }
      if (!k) return;
      sets[k] = (sets[k] || 0) + 1;
      qs[k] = (qs[k] || 0) + Math.max(1, Number(q.total) || 1);
    });
    var cards = computeCardsByDay(data);
    return {
      saves: saves, sets: sets, qs: qs, cards: cards,
      total: function (k) { return (saves[k] || 0) + (qs[k] || 0) + (cards[k] || 0); }
    };
  }

  // 개요: 학습 현황 (숫자 넷 + 레벨)
  function renderStatsOverviewCard(root, hostApi) {
    var data = hostApi.getData();
    var vocab = data.vocab || [];
    var sents = data.sentences || [];
    var allItems = vocab.concat(sents);
    var totalAll = allItems.length;
    var masteredAll = allItems.filter(function (x) { return x && x.mastered; }).length;
    var pct = totalAll > 0 ? Math.round((masteredAll / totalAll) * 100) : 0;
    var act = computeActivityByDay(data);
    var st = computeStreak(data);
    var today = new Date();
    var todayAct = act.total(formatDayKey(today));
    var weekActive = 0;
    for (var wo = 0; wo < 7; wo++) {
      if (act.total(formatDayKey(new Date(today.getFullYear(), today.getMonth(), today.getDate() - wo))) > 0) weekActive++;
    }

    var card = document.createElement('div');
    card.className = 'lab-card st-card st-overview';
    card.appendChild(buildStatHead(T('학습 현황')));
    card.appendChild(buildKpiStrip([
      { lbl: T('저장한 단어 · 표현'), val: String(totalAll), sub: T('단어 {v} · 표현 {s}', { v: vocab.length, s: sents.length }) },
      { lbl: T('외운 비율'), val: pct + '%', sub: T('{n}개 외움', { n: masteredAll }) },
      { lbl: T('연속 학습'), val: T('{n}일', { n: st.streak }), sub: st.usedFreezes > 0 ? T('보호권으로 {n}일 건너뜀', { n: st.usedFreezes }) : T('보호권 {n}개', { n: st.freezes }) },
      { lbl: T('최근 7일'), val: T('{n} / 7일', { n: weekActive }), sub: todayAct > 0 ? T('오늘 {n}개 학습', { n: todayAct }) : T('오늘은 아직 학습 전') }
    ]));

    var wv = computeWaveLevel(data);
    var lv = document.createElement('div');
    lv.className = 'st-level';
    var lvName = document.createElement('div');
    lvName.className = 'st-level-name';
    var lvNum = document.createElement('strong');
    lvNum.textContent = 'Lv.' + wv.level;
    var lvTitle = document.createElement('span');
    lvTitle.textContent = plainLabel(wv.title);
    lvName.appendChild(lvNum);
    lvName.appendChild(lvTitle);
    var lvBar = document.createElement('div');
    lvBar.className = 'st-bar';
    var lvFill = document.createElement('span');
    lvFill.style.width = Math.max(0, Math.min(100, wv.progressPct)) + '%';
    lvBar.appendChild(lvFill);
    var lvXp = document.createElement('div');
    lvXp.className = 'st-level-xp';
    lvXp.textContent = T('{xp} / {next} XP', { xp: wv.xp, next: wv.nextLvXp });
    lvXp.title = T('다음 레벨까지 {left} XP', { left: Math.max(0, wv.nextLvXp - wv.xp) });
    lv.appendChild(lvName);
    lv.appendChild(lvBar);
    lv.appendChild(lvXp);
    card.appendChild(lv);

    root.appendChild(card);
  }

  // 학습 활동: 최근 4주 물결(요일 맞춘 달력) + 최근 7일 막대
  function renderActivityCard(root, hostApi) {
    var data = hostApi.getData();
    var act = computeActivityByDay(data);
    var st = computeStreak(data);
    var today = new Date();

    var HM_STEPS = [1, 5, 15, 30, 50, 100];
    var HM_NAMES = [T('활동 없음'), T('잔물결'), T('물결'), T('너울'), T('큰 물결'), T('파도'), T('큰 파도')];
    var hmLevel = function (n) {
      for (var si = HM_STEPS.length - 1; si >= 0; si--) { if (n >= HM_STEPS[si]) return si + 1; }
      return 0;
    };
    var hmRangeLabel = function (li) {
      if (li === 0) return '0';
      var lo = HM_STEPS[li - 1];
      var hi = li < HM_STEPS.length ? HM_STEPS[li] - 1 : 0;
      return hi ? (lo + '~' + hi) : (lo + '+');
    };
    var DOW = [T('일'), T('월'), T('화'), T('수'), T('목'), T('금'), T('토')];

    // 이번 주 토요일까지 채운 4주 달력 (일요일 시작, 오늘 뒤 칸은 빈칸)
    var end = new Date(today.getFullYear(), today.getMonth(), today.getDate() + (6 - today.getDay()));
    var start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - 27);
    var activeDays = 0;

    var card = document.createElement('div');
    card.className = 'lab-card st-card st-activity';
    var cols = document.createElement('div');
    cols.className = 'st-cols';
    card.appendChild(buildStatHead(T('학습 활동')));
    card.appendChild(cols);

    // 왼쪽: 물결 달력
    var left = document.createElement('div');
    left.className = 'st-sec';
    var lt = document.createElement('div');
    lt.className = 'st-sub';
    var ltText = document.createElement('span');
    ltText.textContent = T('최근 4주 학습 물결');
    lt.appendChild(ltText);
    var helpBtn = document.createElement('button');
    helpBtn.type = 'button';
    helpBtn.className = 'stats-help-btn';
    helpBtn.textContent = '?';
    helpBtn.setAttribute('aria-label', T('학습 물결 설명'));
    helpBtn.setAttribute('aria-expanded', 'false');
    lt.appendChild(helpBtn);
    left.appendChild(lt);

    var help = document.createElement('div');
    help.className = 'st-help is-hidden';
    help.textContent = T('하루 동안 저장한 단어·표현, 푼 퀴즈 문제, 복습한 카드 수를 모두 더한 만큼 칸이 짙어집니다. 칸을 누르면(PC는 마우스를 올려도) 그날 기록이 보입니다.');
    var helpLines = [];
    for (var hl = 1; hl <= HM_STEPS.length; hl++) helpLines.push(HM_NAMES[hl] + ' ' + hmRangeLabel(hl));
    var helpScale = document.createElement('div');
    helpScale.className = 'st-help-scale';
    helpScale.textContent = helpLines.join(' · ');
    help.appendChild(helpScale);
    left.appendChild(help);
    helpBtn.addEventListener('click', function () {
      var open = help.classList.toggle('is-hidden') === false;
      helpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      helpBtn.classList.toggle('is-open', open);
    });

    var cal = document.createElement('div');
    cal.className = 'st-cal';
    DOW.forEach(function (d) {
      var h = document.createElement('div');
      h.className = 'st-cal-dow';
      h.textContent = d;
      cal.appendChild(h);
    });
    var dayLine = document.createElement('div');
    dayLine.className = 'st-day is-hidden';
    for (var i = 0; i < 28; i++) {
      var d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      var cell = document.createElement('div');
      var future = d > today;
      var k = formatDayKey(d);
      if (future) {
        cell.className = 'st-cal-cell is-future';
        cal.appendChild(cell);
        continue;
      }
      var s = act.saves[k] || 0;
      var q = act.qs[k] || 0;
      var sets = act.sets[k] || 0;
      var c = act.cards[k] || 0;
      var tot = s + q + c;
      if (tot > 0) activeDays++;
      var lvl = hmLevel(tot);
      var isToday = k === formatDayKey(today);
      var frozen = tot === 0 && Boolean(st.frozenDays && st.frozenDays[k]);
      cell.className = 'st-cal-cell is-lvl-' + lvl + (frozen ? ' is-frozen' : '') + (isToday ? ' is-today' : '');
      cell.title = (d.getMonth() + 1) + '/' + d.getDate() + ' ' + (tot > 0
        ? HM_NAMES[lvl] + T(' · 저장 {s} + 퀴즈 {q}문제({sets}세트) + 카드 {c}장 = {total}', { s: s, q: q, sets: sets, c: c, total: tot })
        : (frozen ? T('보호권으로 연속이 이어진 날') : T('활동 없음')));
      cell.addEventListener('click', (function (txt, el) {
        return function () {
          dayLine.textContent = txt;
          dayLine.classList.remove('is-hidden');
          Array.prototype.forEach.call(cal.querySelectorAll('.st-cal-cell'), function (x) { x.classList.toggle('is-picked', x === el); });
        };
      })(cell.title, cell));
      cal.appendChild(cell);
    }
    left.appendChild(cal);
    left.appendChild(dayLine);

    var foot = document.createElement('div');
    foot.className = 'st-cal-foot';
    var footText = document.createElement('span');
    footText.textContent = T('4주 중 {days}일 · 연속 {streak}일', { days: activeDays, streak: st.streak });
    foot.appendChild(footText);
    var legend = document.createElement('span');
    legend.className = 'st-legend';
    var lgLess = document.createElement('span');
    lgLess.textContent = T('적음');
    legend.appendChild(lgLess);
    [0, 1, 3, 5, 6].forEach(function (lv) {
      var sw = document.createElement('span');
      sw.className = 'st-cal-cell is-swatch is-lvl-' + lv;
      legend.appendChild(sw);
    });
    var lgMore = document.createElement('span');
    lgMore.textContent = T('많음');
    legend.appendChild(lgMore);
    if (st.usedFreezes > 0) {
      var fzSw = document.createElement('span');
      fzSw.className = 'st-cal-cell is-swatch is-frozen st-legend-frozen';
      legend.appendChild(fzSw);
      var fzTx = document.createElement('span');
      fzTx.textContent = T('보호권');
      legend.appendChild(fzTx);
    }
    foot.appendChild(legend);
    left.appendChild(foot);
    cols.appendChild(left);

    // 오른쪽: 최근 7일 막대
    var right = document.createElement('div');
    right.className = 'st-sec';
    var rt = document.createElement('div');
    rt.className = 'st-sub';
    rt.textContent = T('최근 7일 학습량');
    right.appendChild(rt);
    var week = [];
    for (var wo = 6; wo >= 0; wo--) {
      var wd = new Date(today.getFullYear(), today.getMonth(), today.getDate() - wo);
      week.push({ n: act.total(formatDayKey(wd)), dow: DOW[wd.getDay()], isToday: wo === 0 });
    }
    var max = Math.max(1, Math.max.apply(null, week.map(function (w) { return w.n; })));
    var chart = document.createElement('div');
    chart.className = 'st-week';
    week.forEach(function (w) {
      var col = document.createElement('div');
      col.className = 'st-week-col' + (w.isToday ? ' is-today' : '');
      col.title = T('{dow}요일: {n}개', { dow: w.dow, n: w.n });
      var val = document.createElement('div');
      val.className = 'st-week-val';
      val.textContent = w.n > 0 ? String(w.n) : '';
      var wrap = document.createElement('div');
      wrap.className = 'st-week-track';
      var bar = document.createElement('div');
      bar.className = 'st-week-bar' + (w.n === 0 ? ' is-empty' : '');
      bar.style.height = (w.n === 0 ? 3 : Math.max(6, Math.round((w.n / max) * 100))) + '%';
      wrap.appendChild(bar);
      var lab = document.createElement('div');
      lab.className = 'st-week-lab';
      lab.textContent = w.isToday ? T('오늘') : w.dow;
      col.appendChild(val);
      col.appendChild(wrap);
      col.appendChild(lab);
      chart.appendChild(col);
    });
    right.appendChild(chart);
    cols.appendChild(right);

    root.appendChild(card);
  }

  // 단어장 구성: 언어별 분포 (작품별 진행률 카드는 호스트가 바로 뒤에 붙임)
  function renderLibraryCard(root, hostApi) {
    var data = hostApi.getData();
    var allItems = (data.vocab || []).concat(data.sentences || []);
    if (!allItems.length) return;
    var langMap = {};
    allItems.forEach(function (it) {
      var lk = (it && it.lang) || 'other';
      langMap[lk] = (langMap[lk] || 0) + 1;
    });
    var entries = Object.keys(langMap).map(function (k) { return { key: k, count: langMap[k] }; })
      .sort(function (a, b) { return b.count - a.count; });
    var card = document.createElement('div');
    card.className = 'lab-card st-card st-library';
    card.appendChild(buildStatHead(T('언어별 분포'), T('{n}개 언어', { n: entries.length })));
    card.appendChild(buildPieChart(entries.map(function (le) {
      return { label: LANG_NAMES[le.key] || le.key, value: le.count };
    }), { unit: N_('{n}개'), centerLabel: T('전체') }));
    root.appendChild(card);
  }

  async function runAiAnalysis() {
    if (labState.reportLoading || !labState.statsApi) return;
    var data = labState.statsApi.getData();
    var vocab = data.vocab || [];
    var sents = data.sentences || [];
    if (vocab.length + sents.length < 5) {
      labState.reportError = T('단어나 표현 노트를 5개 이상 저장하면 AI 학습 리포트를 생성할 수 있습니다.');
      renderStatsInto(labState.statsHost, labState.statsApi);
      return;
    }

    labState.reportLoading = true;
    labState.reportError = '';
    renderStatsInto(labState.statsHost, labState.statsApi);

    try {
      var unmastered = vocab.filter(function (v) { return !v.mastered; });
      var sampleVocab = (unmastered.length >= 10 ? unmastered : vocab).slice(0, 40).map(function (v) {
        return v.word + '(' + (v.korean || '') + ', ' + (v.lang || '') + (v.showTitle ? ', ' + v.showTitle : '') + ')';
      });
      var sampleSents = sents.slice(0, 15).map(function (s) {
        return s.sentence + ' -> ' + (s.translation || '');
      });
      var prompt =
        '아래는 사용자가 OTT 영상을 보며 저장한 외국어 단어·표현 노트입니다.\n' +
        '사용자의 관심 주제/장르, 부족하거나 반복적으로 헷갈릴 만한 어휘 영역, 맞춤 학습 팁, 그리고 함께 외우면 좋은 보충 단어 5개를 JSON 객체로만 출력하세요.\n' +
        '출력 JSON 형식 (마크다운 코드펜스 금지):\n' +
        '{"interestSummary":"...","weaknessSummary":"...","studyTip":"...","recommendedWords":[{"word":"원어단어","reading":"병음/발음(없으면 빈문자열)","korean":"한국어 뜻","lang":"zh|ja|en 등 언어코드","reason":"추천 이유 1문장","example":"짧은 원어 예문"}]}\n\n' +
        '저장 단어 샘플:\n' + sampleVocab.join('\n') +
        (sampleSents.length ? ('\n\n저장 문장 샘플:\n' + sampleSents.join('\n')) : '');

      var raw = await labState.statsApi.callGeminiApi(prompt, true);
      var cleaned = String(raw || '').trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '')
        .trim();
      var parsed;
      try {
        parsed = JSON.parse(cleaned);
      } catch (_) {
        var os = cleaned.indexOf('{');
        var oe = cleaned.lastIndexOf('}');
        if (os !== -1 && oe > os) parsed = JSON.parse(cleaned.slice(os, oe + 1));
      }
      if (!parsed || typeof parsed !== 'object') throw new Error(T('AI 응답 JSON 형식을 해석하지 못했습니다.'));
      parsed.generatedAt = new Date().toLocaleString('ko-KR');
      saveJson(LS_AI_REPORT, parsed);
    } catch (err) {
      labState.reportError = (err && err.message) || T('AI 리포트 생성 실패');
    } finally {
      labState.reportLoading = false;
      renderStatsInto(labState.statsHost, labState.statsApi);
    }
  }

  var QUIZ_MODE_META = [
    { key: 'mc', label: T('📝 4지선다') },
    { key: 'speed', label: T('⚡ OX 퀴즈') },
    { key: 'dictation', label: T('⌨️ 받아쓰기'), retired: true }, // 없어진 모드 — 예전 기록 이름 표시용으로만 남기고 모드별 기록에는 안 보임
    { key: 'speak', label: T('🎙️ 말하기') },
    { key: 'match', label: T('🃏 짝 맞추기') },
    { key: 'scramble', label: T('🧩 문장 순서') },
    { key: 'rain', label: T('🌧️ 단어 비') },
    { key: 'ai', label: T('✨ AI 심화'), retired: true } // 4지선다 탭 안의 칩 — 모드별 기록은 4지선다에 합침(최근 기록 이름 표시용)
  ];

  // 통계 목록에서는 이름 앞 이모지를 떼고 글자만 (퀴즈 화면 버튼은 그대로)
  function plainLabel(s) {
    return String(s || '').replace(/^[^\p{L}\p{N}]+/u, '').trim() || String(s || '');
  }

  function getQuizModeLabel(mode) {
    for (var i = 0; i < QUIZ_MODE_META.length; i++) {
      if (QUIZ_MODE_META[i].key === mode) return QUIZ_MODE_META[i].label;
    }
    return mode || T('퀴즈');
  }

  function formatQuizShortDate(iso) {
    try {
      var d = new Date(iso);
      if (isNaN(d.getTime())) return '';
      var pad = function (n) { return n < 10 ? '0' + n : String(n); };
      return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    } catch (_) {
      return '';
    }
  }

  function renderQuizStatsCard(root, hostApi) {
    var data = hostApi.getData();
    var quizLog = Array.isArray(data.quizLog) ? data.quizLog : [];
    var vocab = data.vocab || [];
    var sents = data.sentences || [];
    var allItems = vocab.concat(sents);

    var todayKey = formatDayKey(new Date());
    var todaySets = 0;
    var todayQ = 0;
    var totalQ = 0;
    var scoreSum = 0;
    var activeDayMap = {};

    allItems.forEach(function (it) {
      if (!it.savedAt) return;
      var dt = new Date(it.savedAt);
      if (!isNaN(dt.getTime())) activeDayMap[formatDayKey(dt)] = true;
    });

    var modeMap = {};
    quizLog.forEach(function (q) {
      if (!q) return;
      var k = q.day ? String(q.day) : '';
      if (!k && q.at) {
        var dt = new Date(q.at);
        if (!isNaN(dt.getTime())) k = formatDayKey(dt);
      }
      if (k) activeDayMap[k] = true;
      var t = Math.max(0, Number(q.total) || 0);
      var sc = Math.max(0, Math.min(100, Number(q.score) || 0));
      totalQ += t;
      scoreSum += sc;
      if (k === todayKey) {
        todaySets++;
        todayQ += t;
      }
      var mk = q.mode || 'mc';
      if (mk === 'dict') mk = 'dictation'; // 모바일 받아쓰기는 'dict'로 기록됨
      if (mk === 'ai') mk = 'mc'; // ✨ AI 심화는 4지선다 탭 안의 칩이라 4지선다 기록에 합침
      if (!modeMap[mk]) modeMap[mk] = { count: 0, scoreSum: 0, bestSec: null, bestPts: 0 };
      modeMap[mk].count++;
      modeMap[mk].scoreSum += sc;
      if (mk === 'rain' && Number(q.points) > modeMap[mk].bestPts) modeMap[mk].bestPts = Number(q.points);
      if (mk === 'match' && typeof q.sec === 'number' && q.sec > 0) {
        if (modeMap[mk].bestSec === null || q.sec < modeMap[mk].bestSec) {
          modeMap[mk].bestSec = q.sec;
        }
      }
    });

    var weekSets = 0;
    var weekFrom = formatDayKey(new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate() - 6));
    quizLog.forEach(function (q) {
      var k = q && q.day ? String(q.day) : '';
      if (!k && q && q.at) { var qd = new Date(q.at); if (!isNaN(qd.getTime())) k = formatDayKey(qd); }
      if (k && k >= weekFrom) weekSets++;
    });

    var avgScore = quizLog.length > 0 ? Math.round(scoreSum / quizLog.length) : 0;

    var card = document.createElement('div');
    card.className = 'lab-card st-card st-quiz';
    card.appendChild(buildStatHead(T('퀴즈 성과')));
    card.appendChild(buildKpiStrip([
      { lbl: T('오늘'), val: T('{n}문제', { n: todayQ }), sub: T('{n}세트', { n: todaySets }) },
      { lbl: T('최근 7일'), val: T('{n}세트', { n: weekSets }) },
      { lbl: T('누적'), val: T('{n}세트', { n: quizLog.length }), sub: T('{n}문제', { n: totalQ }) },
      { lbl: T('평균 점수'), val: quizLog.length > 0 ? (avgScore + '%') : '-' }
    ]));

    if (quizLog.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = T('아직 푼 퀴즈가 없습니다. 퀴즈를 한 세트 풀면 여기에 기록이 쌓입니다.');
      card.appendChild(empty);
      root.appendChild(card);
      return;
    }

    var mTitle = document.createElement('div');
    mTitle.className = 'st-sub';
    mTitle.textContent = T('종류별 기록');
    card.appendChild(mTitle);

    var mGrid = document.createElement('div');
    mGrid.className = 'quiz-mode-stat-grid';
    QUIZ_MODE_META.forEach(function (meta) {
      var st = modeMap[meta.key];
      if (meta.retired || (meta.hideIfEmpty && !st)) return;
      var item = document.createElement('div');
      item.className = 'quiz-mode-stat-card';
      var lbl = document.createElement('div');
      lbl.className = 'quiz-mode-stat-name';
      lbl.textContent = plainLabel(meta.label);
      var val = document.createElement('div');
      val.className = 'quiz-mode-stat-val';
      if (!st) {
        val.textContent = T('0회');
      } else {
        var mAvg = Math.round(st.scoreSum / st.count);
        val.textContent = T('{n}회 · 평균 {avg}%', { n: st.count, avg: mAvg }) + (st.bestPts ? T(' (최고 {n}점)', { n: st.bestPts }) : '') +
          (st.bestSec !== null ? T(' (최고 {sec}초)', { sec: st.bestSec.toFixed(1) }) : '');
      }
      item.appendChild(lbl);
      item.appendChild(val);
      mGrid.appendChild(item);
    });
    card.appendChild(mGrid);

    var rTitle = document.createElement('div');
    rTitle.className = 'st-sub';
    rTitle.textContent = T('최근 기록');
    card.appendChild(rTitle);

    var rList = document.createElement('div');
    rList.className = 'quiz-log-list';
    quizLog.slice(0, 10).forEach(function (q) {
      var row = document.createElement('div');
      row.className = 'quiz-log-row';
      var left = document.createElement('div');
      left.className = 'quiz-log-left';
      var modeEl = document.createElement('span');
      modeEl.className = 'quiz-log-mode';
      modeEl.textContent = plainLabel(getQuizModeLabel(q.mode));
      var srcEl = document.createElement('span');
      srcEl.className = 'quiz-log-src';
      srcEl.textContent = q.source === 'sentences' ? T('표현 노트') : T('단어장');
      left.appendChild(modeEl);
      left.appendChild(srcEl);

      var right = document.createElement('div');
      right.className = 'quiz-log-right';
      var resEl = document.createElement('span');
      resEl.className = 'quiz-log-score';
      if (q.mode === 'match' && typeof q.sec === 'number' && q.sec > 0) {
        resEl.textContent = T('{sec}초 · {pct}%', { sec: q.sec.toFixed(1), pct: q.score || 0 });
      } else if (q.mode === 'speak') {
        resEl.textContent = T('평균 {pct}% ({ok}/{total})', { pct: q.score || 0, ok: q.correct || 0, total: q.total || 0 });
      } else {
        resEl.textContent = (q.correct || 0) + '/' + (q.total || 0) + ' · ' + (q.score || 0) + '%';
      }
      var dtEl = document.createElement('span');
      dtEl.className = 'quiz-log-date';
      dtEl.textContent = formatQuizShortDate(q.at);
      right.appendChild(resEl);
      right.appendChild(dtEl);

      row.appendChild(left);
      row.appendChild(right);
      rList.appendChild(row);
    });
    card.appendChild(rList);

    root.appendChild(card);
  }

  function renderAiReportCard(root, hostApi) {
    if (!hostApi || typeof hostApi.callGeminiApi !== 'function') return;
    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card';

    card.classList.add('st-card');
    var head = document.createElement('div');
    head.className = 'st-head';
    var title = document.createElement('div');
    title.className = 'st-title';
    title.textContent = T('AI 학습 리포트');
    head.appendChild(title);

    if (!hostApi.hasGeminiKey()) {
      card.appendChild(head);
      var noKey = document.createElement('div');
      noKey.className = 'lab-hint';
      noKey.style.marginTop = '10px';
      noKey.textContent = T('개인 Gemini API 키를 등록하면 저장한 단어·표현 노트를 바탕으로 내 관심사, 부족한 어휘, 맞춤 추천 단어를 분석해 드립니다.');
      var goSet = document.createElement('a');
      goSet.className = 'btn btn-sm btn-primary';
      goSet.style.marginTop = '10px';
      goSet.href = './settings.html#ai';
      goSet.textContent = T('⚙️ AI 키 설정하러 가기');
      card.appendChild(noKey);
      card.appendChild(goSet);
      root.appendChild(card);
      return;
    }

    var cached = loadJson(LS_AI_REPORT, null);
    var genBtn = document.createElement('button');
    genBtn.type = 'button';
    genBtn.className = 'btn btn-sm btn-primary';
    genBtn.disabled = labState.reportLoading;
    genBtn.textContent = labState.reportLoading ? T('✨ 분석 중...') : (cached ? T('🔄 새로 분석') : T('✨ AI 학습 분석'));
    genBtn.addEventListener('click', runAiAnalysis);
    head.appendChild(genBtn);
    card.appendChild(head);

    if (labState.reportError) {
      var errBox = document.createElement('div');
      errBox.className = 'lab-feedback is-err';
      errBox.textContent = labState.reportError;
      card.appendChild(errBox);
    }

    if (!cached) {
      if (!labState.reportLoading && !labState.reportError) {
        var hint = document.createElement('div');
        hint.className = 'lab-hint';
        hint.style.marginTop = '10px';
        hint.textContent = T('위 버튼을 누르면 지금까지 저장한 단어와 표현 노트를 Gemini가 분석합니다. (결과는 기기에 캐싱됩니다)');
        card.appendChild(hint);
      }
      root.appendChild(card);
      return;
    }

    if (cached.generatedAt) {
      var ts = document.createElement('div');
      ts.style.cssText = 'font-size:11.5px; color:var(--muted); margin-top:4px;';
      ts.textContent = T('마지막 분석: {at}', { at: cached.generatedAt });
      card.appendChild(ts);
    }

    [
      { label: T('🎯 내 관심사 · 어휘 성향'), text: cached.interestSummary },
      { label: T('🧩 부족한 어휘 · 집중 포인트'), text: cached.weaknessSummary },
      { label: T('💡 추천 학습 전략'), text: cached.studyTip }
    ].forEach(function (sec) {
      if (!sec.text) return;
      var box = document.createElement('div');
      box.className = 'lab-ai-box';
      var lbl = document.createElement('div');
      lbl.className = 'lab-ai-label';
      lbl.textContent = sec.label;
      var txt = document.createElement('div');
      txt.className = 'lab-ai-text';
      txt.textContent = sec.text;
      box.appendChild(lbl);
      box.appendChild(txt);
      card.appendChild(box);
    });

    var recs = Array.isArray(cached.recommendedWords) ? cached.recommendedWords : [];
    if (recs.length > 0) {
      var recHead = document.createElement('div');
      recHead.className = 'lab-ai-label';
      recHead.style.marginTop = '14px';
      recHead.textContent = T('📚 맞춤 보충 추천 단어 (1클릭 저장)');
      card.appendChild(recHead);

      var data = hostApi.getData();
      var existingSet = new Set((data.vocab || []).map(function (v) { return String(v.word || '').toLowerCase(); }));

      recs.forEach(function (rw) {
        if (!rw || !rw.word) return;
        var row = document.createElement('div');
        row.className = 'lab-rec-row';

        var info = document.createElement('div');
        info.className = 'lab-rec-info';
        var wLine = document.createElement('div');
        wLine.className = 'lab-rec-word';
        wLine.textContent = rw.word + (rw.reading ? ' [' + rw.reading + ']' : '') + ' — ' + (rw.korean || '');
        var rLine = document.createElement('div');
        rLine.className = 'lab-rec-reason';
        rLine.textContent = (rw.reason || '') + (rw.example ? T(' · 예: {ex}', { ex: rw.example }) : '');
        info.appendChild(wLine);
        info.appendChild(rLine);

        var btns = document.createElement('div');
        btns.className = 'lab-rec-btns';
        var spk = document.createElement('button');
        spk.type = 'button';
        spk.className = 'btn btn-sm';
        spk.textContent = '🔊';
        spk.title = T('발음 듣기');
        spk.addEventListener('click', function () { hostApi.speakText(rw.word, rw.lang || 'en'); });

        var saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        var already = existingSet.has(String(rw.word).toLowerCase());
        saveBtn.className = 'btn btn-sm ' + (already ? '' : 'btn-primary');
        saveBtn.textContent = already ? T('저장됨 ✓') : T('+ 저장');
        saveBtn.disabled = already;
        saveBtn.addEventListener('click', async function () {
          saveBtn.disabled = true;
          saveBtn.textContent = T('저장 중...');
          var ok = await hostApi.addRecommendedWord(rw);
          if (ok) {
            existingSet.add(String(rw.word).toLowerCase());
            saveBtn.className = 'btn btn-sm';
            saveBtn.textContent = T('저장됨 ✓');
          } else {
            saveBtn.disabled = false;
            saveBtn.textContent = T('+ 저장');
          }
        });

        btns.appendChild(spk);
        btns.appendChild(saveBtn);
        row.appendChild(info);
        row.appendChild(btns);
        card.appendChild(row);
      });
    }

    root.appendChild(card);
  }

  function computeMotivationMetrics(data) {
    var vocab = Array.isArray(data && data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data && data.sentences) ? data.sentences : [];
    var quizLog = Array.isArray(data && data.quizLog) ? data.quizLog : [];
    var allItems = vocab.concat(sents);
    var todayKey = formatDayKey(new Date());

    var activeDays = {};
    var todaySaves = 0;
    var showMap = {};
    allItems.forEach(function (it) {
      if (!it) return;
      var sh = it.showTitle || '';
      if (sh) {
        if (!showMap[sh]) showMap[sh] = { total: 0, done: 0 };
        showMap[sh].total++;
        if (it.mastered) showMap[sh].done++;
      }
      if (it.savedAt) {
        var dt = new Date(it.savedAt);
        if (!isNaN(dt.getTime())) {
          var k = formatDayKey(dt);
          activeDays[k] = true;
          if (k === todayKey) todaySaves++;
        }
      }
    });

    var conqueredShows = 0;
    Object.keys(showMap).forEach(function (k) {
      var s = showMap[k];
      var pct = s.total > 0 ? Math.round((s.done / s.total) * 100) : 0;
      if ((s.total >= 5 && pct >= 90) || (s.total >= 3 && pct === 100)) conqueredShows++;
    });

    var todayQuizSets = 0;
    var todayQuizQ = 0;
    var todaySpeak = 0;
    var hasPerfect = false;
    var hasSpeakDone = false;
    quizLog.forEach(function (q) {
      if (!q) return;
      var k = q.day ? String(q.day) : '';
      if (!k && q.at) {
        var dt = new Date(q.at);
        if (!isNaN(dt.getTime())) k = formatDayKey(dt);
      }
      if (k) activeDays[k] = true;
      if (Number(q.score) >= 100) hasPerfect = true;
      if (q.mode === 'speak') hasSpeakDone = true;
      if (k === todayKey) {
        todayQuizSets++;
        todayQuizQ += Math.max(1, Number(q.total) || 1);
        if (q.mode === 'speak') todaySpeak++;
      }
    });

    var streakDays = computeStreak(data).streak;

    return {
      totalSaved: allItems.length,
      todaySaves: todaySaves,
      todayQuizSets: todayQuizSets,
      todayQuizQ: todayQuizQ,
      todaySpeak: todaySpeak,
      streakDays: streakDays,
      hasPerfect: hasPerfect,
      hasSpeakDone: hasSpeakDone,
      conqueredShows: conqueredShows
    };
  }

  function renderDailyMissionsCard(root, hostApi) {
    var m = computeMotivationMetrics(hostApi.getData());
    var missions = [
      {
        label: T('단어 · 표현 3개 저장'),
        cur: Math.min(m.todaySaves, 3),
        goal: 3,
        done: m.todaySaves >= 3
      },
      {
        label: T('퀴즈 1세트 풀기'),
        cur: Math.min(m.todayQuizSets, 1),
        goal: 1,
        done: m.todayQuizSets >= 1
      },
      {
        label: T('말하기 퀴즈 또는 10문제 풀기'),
        cur: (m.todaySpeak > 0 || m.todayQuizQ >= 10) ? 1 : 0,
        goal: 1,
        done: m.todaySpeak > 0 || m.todayQuizQ >= 10
      }
    ];
    var doneCount = missions.filter(function (x) { return x.done; }).length;

    var card = document.createElement('div');
    card.className = 'lab-card st-card st-mission';

    var head = document.createElement('div');
    head.className = 'st-head';
    var title = document.createElement('div');
    title.className = 'st-title';
    title.textContent = T('오늘의 미션');
    var titleCnt = document.createElement('span');
    titleCnt.className = 'st-title-cnt';
    titleCnt.textContent = doneCount + ' / 3';
    title.appendChild(titleCnt);

    if (global.OttSubRanking && typeof global.OttSubRanking.shareStudyCard === 'function') {
      var shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn btn-ai btn-sm';
      shareBtn.textContent = T('📸 오공완 카드');
      shareBtn.addEventListener('click', async function () {
        shareBtn.disabled = true;
        shareBtn.textContent = T('생성 중...');
        try {
          var prof = (global.OttSubRanking && typeof global.OttSubRanking.getCachedProfile === 'function')
            ? global.OttSubRanking.getCachedProfile()
            : { avatar: '🐳', nickname: '' };
          if (hostApi && typeof hostApi.getProfile === 'function') {
            try {
              var pRes = await hostApi.getProfile();
              if (pRes && pRes.ok && pRes.profile) {
                if (pRes.profile.avatar) prof.avatar = pRes.profile.avatar;
                if (pRes.profile.nickname) prof.nickname = pRes.profile.nickname;
              }
            } catch (_) {}
          }
          var lvObj = computeWaveLevel(hostApi.getData());
          var res = await global.OttSubRanking.shareStudyCard({
            avatar: prof.avatar || '🐳',
            nickname: prof.nickname || T('OttSub 학습자'),
            levelLabel: lvObj.label,
            rankLabel: doneCount === 3 ? T('🎉 오늘의 학습 미션 3/3 올클리어!') : '',
            todaySaves: m.todaySaves,
            todayQuizQ: m.todayQuizQ,
            streakDays: m.streakDays
          });
          shareBtn.textContent = (res && res.ok)
            ? (res.mode === 'share' ? T('공유 완료 ✓') : T('복사·저장됨 ✓'))
            : T('📸 오공완 카드');
          setTimeout(function () { shareBtn.textContent = T('📸 오공완 카드'); }, 2200);
        } catch (_) {
          shareBtn.textContent = T('📸 오공완 카드');
        } finally {
          shareBtn.disabled = false;
        }
      });
      head.appendChild(title);
      head.appendChild(shareBtn);
    } else {
      head.appendChild(title);
    }
    card.appendChild(head);

    var pTrack = document.createElement('div');
    pTrack.className = 'mission-prog-track';
    var pFill = document.createElement('div');
    pFill.className = 'mission-prog-fill';
    pFill.style.width = Math.round((doneCount / 3) * 100) + '%';
    pTrack.appendChild(pFill);
    card.appendChild(pTrack);

    var list = document.createElement('div');
    list.className = 'mission-list';
    missions.forEach(function (ms) {
      var row = document.createElement('div');
      row.className = 'mission-row' + (ms.done ? ' is-done' : '');
      var left = document.createElement('span');
      left.className = 'mission-label';
      var check = document.createElement('span');
      check.className = 'mission-check';
      check.setAttribute('aria-hidden', 'true');
      left.appendChild(check);
      left.appendChild(document.createTextNode(ms.label));
      var right = document.createElement('span');
      right.className = 'mission-cnt';
      right.textContent = ms.cur + ' / ' + ms.goal;
      row.appendChild(left);
      row.appendChild(right);
      list.appendChild(row);
    });
    card.appendChild(list);

    if (doneCount === 3) {
      var banner = document.createElement('div');
      banner.className = 'mission-clear-banner';
      banner.textContent = T('오늘 미션을 모두 마쳤습니다. 오공완 카드로 기록을 남겨 보세요.');
      card.appendChild(banner);
    }

    root.appendChild(card);
  }

  // ===== 배지 컬렉션: 단계 배지 16종(브론즈→다이아) + 히든 배지 8종 = 24종 =====
  // 대표 배지 f: {ids: 최대 3개(트랙 id 또는 히든 id), t: 고른 ms} — 합칠 때 t가 큰 쪽
  // 상태는 localStorage LS_BADGES. 클라우드 동기화 몫(exportBadgeState)은 user_settings.ottsubBadges —
  //   e: 딴 배지 { id: 처음 딴 ms } (합집합·이른 시각), d: 공부한 날 목록(합집합),
  //   b: 최고 기록·누적 값(큰 값, match만 작은 값), c: 기기별 카드·약점 극복 수 { 기기: {cards, recover} } (기기마다 큰 값 → 모든 기기 합),
  //   m: 해 본 퀴즈 종류(합집합). 병합 함수 mergeBadgeSync는 PC supabase.js에도 같은 내용으로 있음 — 함께 고칠 것.
  // 기기 전용: seen(이미 센 퀴즈 기록 키), init(처음 계산은 알림 없이), dev(이 기기 이름)
  var LS_BADGES = 'ottsub_badges_v1';
  var BADGE_TIER_NAMES = [T('브론즈'), T('실버'), T('골드'), T('플래티넘'), T('다이아')];
  var BADGE_TRACKS = [
    { id: 'saved', ico: '📚', name: T('어휘 수집가'), goals: [10, 50, 200, 500, 1000], desc: T('단어·표현 {n}개 저장') },
    { id: 'streak', ico: '🌊', name: T('연속 물결'), goals: [3, 7, 14, 30, 60], desc: T('{n}일 연속 공부') },
    { id: 'days', ico: '🗓️', name: T('꾸준함'), goals: [10, 30, 100, 200], desc: T('공부한 날 모두 {n}일') },
    { id: 'quizq', ico: '✏️', name: T('문제 풀이'), goals: [100, 500, 2000, 5000], desc: T('퀴즈 {n}문제 풀기') },
    { id: 'perfect', ico: '💯', name: T('퍼펙트'), goals: [1, 10, 50], desc: T('5문제 이상 세트 만점 {n}번') },
    { id: 'speak', ico: '🎙️', name: T('말하기'), goals: [1, 10, 50], desc: T('말하기 퀴즈 {n}세트') },
    { id: 'rain', ico: '🌧️', name: T('단어 비'), goals: [100, 300, 600, 1000], desc: T('단어 비 한 판 {n}점') },
    { id: 'speed', ico: '⚡', name: T('OX 퀴즈'), goals: [10, 20, 30, 40], desc: T('OX 퀴즈 한 판에 {n}개 맞히기') },
    { id: 'match', ico: '🃏', name: T('짝 맞추기'), goals: [30, 20, 12], lower: true, desc: T('6쌍을 {n}초 안에') },
    { id: 'shows', ico: '🎬', name: T('작품 정복'), goals: [1, 3, 10], desc: T('작품 {n}개를 90% 외우기') },
    { id: 'langs', ico: '🌍', name: T('다국어'), goals: [2, 3, 5], desc: T('{n}개 언어 저장') },
    { id: 'cards', ico: '🗂️', name: T('카드 복습'), goals: [100, 1000, 5000], desc: T('카드 {n}장 복습') },
    { id: 'recover', ico: '🔥', name: T('약점 극복'), goals: [10, 50, 200], desc: T('틀렸던 것 {n}개 다시 맞히기') },
    { id: 'sents', ico: '💬', name: T('표현 수집가'), goals: [10, 50, 200, 500], desc: T('표현 노트 {n}개 저장') },
    { id: 'scramble', ico: '🧩', name: T('문장 퍼즐'), goals: [1, 10, 50], desc: T('문장 퍼즐 {n}세트') },
    { id: 'aiq', ico: '✨', name: T('AI 퀴즈'), goals: [1, 10, 30], desc: T('AI 퀴즈 {n}세트') }
  ];
  var BADGE_HIDDEN = [
    { id: 'h_owl', ico: '🦉', name: T('올빼미'), desc: T('밤 12시~새벽 4시에 공부'), hint: T('모두가 잠든 시간에…') },
    { id: 'h_dawn', ico: '🌅', name: T('아침형 인간'), desc: T('새벽 5~7시에 공부'), hint: T('해 뜰 무렵에…') },
    { id: 'h_combo', ico: '🎯', name: T('30콤보'), desc: T('단어 비에서 30콤보'), hint: T('단어 비에서 한 번도 안 놓치고…') },
    { id: 'h_weekend', ico: '🏖️', name: T('주말 전사'), desc: T('같은 주말 토·일 모두 공부'), hint: T('쉬는 날에도…') },
    { id: 'h_marathon', ico: '🏃', name: T('퀴즈 마라톤'), desc: T('하루에 퀴즈 10세트'), hint: T('하루에 아주 많이…') },
    { id: 'h_all', ico: '🎪', name: T('올라운더'), desc: T('퀴즈 6종 모두 해 보기'), hint: T('모든 종류를…') },
    { id: 'h_bigday', ico: '🎉', name: T('폭풍 저장'), desc: T('하루에 단어·표현 30개 저장'), hint: T('하루에 아주 많이 모으면…') },
    { id: 'h_comeback', ico: '🔄', name: T('돌아온 학습자'), desc: T('14일 넘게 쉬었다가 다시 공부'), hint: T('오랜만에 다시…') }
  ];
  var BADGE_ALL_MODES = ['mc', 'speed', 'speak', 'match', 'scramble', 'rain'];
  var badgeCheckTimer = null;

  function normalizeBadgeSync(x) {
    var o = x && typeof x === 'object' ? x : {};
    var out = { v: 1, e: {}, d: [], b: {}, c: {}, m: [] };
    var e = o.e && typeof o.e === 'object' ? o.e : {};
    Object.keys(e).sort().forEach(function (k) {
      var t = Number(e[k]);
      if (t > 0 && k.length <= 40) out.e[k] = t;
    });
    var ds = {};
    (Array.isArray(o.d) ? o.d : []).forEach(function (k) {
      if (typeof k === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(k)) ds[k] = 1;
    });
    out.d = Object.keys(ds).sort().slice(-1500);
    var b = o.b && typeof o.b === 'object' ? o.b : {};
    Object.keys(b).sort().forEach(function (k) {
      var n = Number(b[k]);
      if (isFinite(n) && n > 0 && k.length <= 20) out.b[k] = n;
    });
    var c = o.c && typeof o.c === 'object' ? o.c : {};
    Object.keys(c).sort().slice(0, 40).forEach(function (dev) {
      var r = c[dev];
      if (!r || typeof r !== 'object' || dev.length > 40) return;
      var rr = {};
      Object.keys(r).sort().forEach(function (k) {
        var n = Math.floor(Number(r[k]));
        if (isFinite(n) && n > 0 && k.length <= 20) rr[k] = n;
      });
      out.c[dev] = rr;
    });
    var ms = {};
    (Array.isArray(o.m) ? o.m : []).forEach(function (k) {
      if (typeof k === 'string' && k.length <= 20) ms[k] = 1;
    });
    out.m = Object.keys(ms).sort();
    // f: 대표 배지 {ids: 최대 3개, t: 고른 시각 ms} — 합칠 때는 나중에 고른 쪽
    if (o.f && typeof o.f === 'object' && Array.isArray(o.f.ids) && Number(o.f.t) > 0) {
      var fids = [];
      o.f.ids.forEach(function (k) {
        if (typeof k === 'string' && k && k.length <= 40 && fids.indexOf(k) === -1 && fids.length < 3) fids.push(k);
      });
      out.f = { ids: fids, t: Number(o.f.t) };
    }
    return out;
  }

  // 두 기기의 배지 상태 합치기 (순수 함수 — PC supabase.js mergeBadgeSync와 같은 규칙)
  function mergeBadgeSync(a, b) {
    var x = normalizeBadgeSync(a);
    var y = normalizeBadgeSync(b);
    var out = { v: 1, e: {}, d: x.d.concat(y.d), b: {}, c: {}, m: x.m.concat(y.m) };
    [x.e, y.e].forEach(function (e) {
      Object.keys(e).forEach(function (k) { out.e[k] = out.e[k] ? Math.min(out.e[k], e[k]) : e[k]; });
    });
    [x.b, y.b].forEach(function (bb) {
      Object.keys(bb).forEach(function (k) {
        if (!out.b[k]) out.b[k] = bb[k];
        else out.b[k] = k === 'match' ? Math.min(out.b[k], bb[k]) : Math.max(out.b[k], bb[k]);
      });
    });
    [x.c, y.c].forEach(function (cc) {
      Object.keys(cc).forEach(function (dev) {
        var r = out.c[dev] || (out.c[dev] = {});
        Object.keys(cc[dev]).forEach(function (k) { r[k] = Math.max(r[k] || 0, cc[dev][k]); });
      });
    });
    if (x.f || y.f) out.f = (!y.f || (x.f && x.f.t >= y.f.t)) ? x.f : y.f;
    return normalizeBadgeSync(out);
  }

  function loadBadgeState() {
    var raw = loadJson(LS_BADGES, null);
    var st = normalizeBadgeSync(raw);
    st.seen = raw && Array.isArray(raw.seen) ? raw.seen.filter(function (k) { return typeof k === 'string'; }).slice(0, 400) : [];
    st.init = raw && raw.init ? 1 : 0;
    st.dev = raw && typeof raw.dev === 'string' && raw.dev ? raw.dev : ('d' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6));
    return st;
  }

  function saveBadgeState(st) {
    var out = normalizeBadgeSync(st);
    out.seen = st.seen || [];
    out.init = st.init ? 1 : 0;
    out.dev = st.dev;
    saveJson(LS_BADGES, out);
  }

  function exportBadgeState() {
    return normalizeBadgeSync(loadBadgeState());
  }

  function badgeSig(x) {
    try { return JSON.stringify(normalizeBadgeSync(x)); } catch (_) { return ''; }
  }

  function bumpBadgeCounter(key) {
    var st = loadBadgeState();
    var r = st.c[st.dev] || (st.c[st.dev] = {});
    r[key] = (r[key] || 0) + 1;
    saveBadgeState(st);
    // 이미 화면에 퀴즈·통계를 연 적이 있으면 잠시 뒤 새 배지 확인 (자료 없이 첫 계산은 하지 않음)
    if (labState.badgeApi) {
      if (badgeCheckTimer) clearTimeout(badgeCheckTimer);
      badgeCheckTimer = setTimeout(function () {
        badgeCheckTimer = null;
        checkBadges(null);
      }, 900);
    }
  }

  // 단어 비 콤보·점수, 짝 맞추기 시간 같은 최고 기록 (퀴즈 기록에 안 남는 값)
  function noteBadgeBest(vals) {
    var st = loadBadgeState();
    Object.keys(vals || {}).forEach(function (k) {
      var n = Number(vals[k]);
      if (!isFinite(n) || n <= 0) return;
      if (k === 'match') st.b.match = st.b.match ? Math.min(st.b.match, n) : n;
      else st.b[k] = Math.max(st.b[k] || 0, n);
    });
    saveBadgeState(st);
  }

  // 호스트가 필터와 상관없는 전체 자료(getBadgeData)를 주면 그것을 씀 (PC 통계는 필터 적용 목록을 넘김)
  function getBadgeApiData(api) {
    if (!api || typeof api.getData !== 'function') return null;
    if (typeof api.getBadgeData === 'function') {
      try { return api.getBadgeData() || null; } catch (_) { return null; }
    }
    try { return api.getData() || null; } catch (_) { return null; }
  }

  function noteBadgeHour(b, ms) {
    var dt = new Date(ms);
    if (isNaN(dt.getTime())) return;
    var h = dt.getHours();
    if (h < 4) b.owl = 1;
    else if (h >= 5 && h < 7) b.dawn = 1;
  }

  function badgeLogKey(q) {
    return String(q.id || ((q.at || '') + '_' + (q.mode || ''))).slice(0, 60);
  }

  // 앱이 가진 자료(단어·표현·퀴즈 기록·카드)를 배지 상태에 반영. 자료가 있었으면 true
  function ingestBadgeData(st, data) {
    if (!data) return false;
    var vocab = Array.isArray(data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data.sentences) ? data.sentences : [];
    var quizLog = Array.isArray(data.quizLog) ? data.quizLog : [];
    var items = vocab.concat(sents);
    var b = st.b;
    var days = {};
    st.d.forEach(function (k) { days[k] = 1; });

    b.saved = Math.max(b.saved || 0, items.length);
    b.sents = Math.max(b.sents || 0, sents.length);
    var langs = {};
    var savesPerDay = {};
    items.forEach(function (it) {
      if (!it) return;
      var l = String(it.lang || '').toLowerCase().split(/[-_]/)[0];
      if (l && l !== 'other' && l !== 'und') langs[l] = 1;
      if (it.savedAt) {
        var dt = new Date(it.savedAt);
        if (!isNaN(dt.getTime())) {
          var sk = formatDayKey(dt);
          days[sk] = 1;
          savesPerDay[sk] = (savesPerDay[sk] || 0) + 1;
          if (savesPerDay[sk] >= 30) b.bigday = 1;
          noteBadgeHour(b, dt.getTime());
        }
      }
    });
    b.langs = Math.max(b.langs || 0, Object.keys(langs).length);
    b.shows = Math.max(b.shows || 0, computeMotivationMetrics(data).conqueredShows);

    var seen = {};
    (st.seen || []).forEach(function (k) { seen[k] = 1; });
    var nextSeen = [];
    var perDay = {};
    var modes = {};
    st.m.forEach(function (k) { modes[k] = 1; });
    var backfill2 = !b.bk2 && quizLog.length > 0;
    var bf = { scramble: 0, aiq: 0 };
    quizLog.forEach(function (q) {
      if (!q || typeof q !== 'object') return;
      var key = badgeLogKey(q);
      nextSeen.push(key);
      var mode = q.mode || 'mc';
      var isAi = mode === 'ai';
      if (isAi) mode = 'mc';
      var total = Math.max(0, Number(q.total) || 0);
      var score = Number(q.score) || 0;
      var k = q.day ? String(q.day) : '';
      var at = q.at ? new Date(q.at) : null;
      if (at && !isNaN(at.getTime())) {
        if (!k) k = formatDayKey(at);
        noteBadgeHour(b, at.getTime());
      }
      if (k) {
        days[k] = 1;
        perDay[k] = (perDay[k] || 0) + 1;
      }
      if (mode === 'rain' && Number(q.points) > 0) b.rain = Math.max(b.rain || 0, Number(q.points));
      if (mode === 'speed') b.speed = Math.max(b.speed || 0, Number(q.correct) || 0);
      if (mode === 'match' && total >= 6 && typeof q.sec === 'number' && q.sec > 0) {
        b.match = b.match ? Math.min(b.match, q.sec) : q.sec;
      }
      // 배지 추가(문장 퍼즐·AI 퀴즈) 전 기록은 처음 한 번 남은 퀴즈 기록 전체로 셈
      if (backfill2) {
        if (mode === 'scramble') bf.scramble++;
        if (isAi) bf.aiq++;
      }
      if (seen[key]) return;
      seen[key] = 1;
      modes[mode] = 1;
      b.quizq = (b.quizq || 0) + Math.max(1, total);
      if (mode === 'speak') b.speak = (b.speak || 0) + 1;
      if (!backfill2) {
        if (mode === 'scramble') b.scramble = (b.scramble || 0) + 1;
        if (isAi) b.aiq = (b.aiq || 0) + 1;
      }
      if (score >= 100 && total >= 5 && (mode === 'mc' || mode === 'scramble' || mode === 'speak')) {
        b.perfect = (b.perfect || 0) + 1;
      }
    });
    if (backfill2) {
      b.scramble = Math.max(b.scramble || 0, bf.scramble);
      b.aiq = Math.max(b.aiq || 0, bf.aiq);
      b.bk2 = 1;
    }
    st.seen = nextSeen.slice(0, 400);
    st.m = Object.keys(modes).sort();
    Object.keys(perDay).forEach(function (k) { if (perDay[k] >= 10) b.marathon = 1; });

    // 이 기기에 따로 저장된 최고 기록
    var rainBest = loadJson(LS_RAIN_BEST, {});
    Object.keys(rainBest || {}).forEach(function (k) { b.rain = Math.max(b.rain || 0, Number(rainBest[k]) || 0); });
    var speedBest = loadJson('ottsub_speed_best_v1', {});
    Object.keys(speedBest || {}).forEach(function (k) { b.speed = Math.max(b.speed || 0, Number(speedBest[k]) || 0); });
    var matchBest = loadJson(LS_MATCH_BEST, {});
    var poolSize = { vocab: vocab.length, sentences: sents.length };
    Object.keys(matchBest || {}).forEach(function (k) {
      var sec = Number(matchBest[k]);
      if (sec > 0 && (poolSize[k] || 0) >= 6) b.match = b.match ? Math.min(b.match, sec) : sec;
    });

    var cardDays = computeCardsByDay(data);
    var cardSum = 0;
    Object.keys(cardDays).forEach(function (k) {
      var n = Number(cardDays[k]) || 0;
      if (n > 0) { days[k] = 1; cardSum += n; }
    });
    // 이 기능 전에 한 카드 복습은 처음 한 번만 남은 기록으로 셈 (이후는 기기별 카운터)
    if (!st.init) b.cardSeed = Math.max(b.cardSeed || 0, cardSum);

    st.d = Object.keys(days).sort().slice(-1500);
    return items.length > 0 || quizLog.length > 0;
  }

  function parseDayKey(k) {
    var p = String(k).split('-');
    return new Date(Number(p[0]), Number(p[1]) - 1, Number(p[2]));
  }

  function computeBadgeValues(st) {
    var b = st.b;
    var cards = b.cardSeed || 0;
    var recover = 0;
    Object.keys(st.c).forEach(function (dev) {
      cards += st.c[dev].cards || 0;
      recover += st.c[dev].recover || 0;
    });
    var best = 0;
    var run = 0;
    var prev = null;
    var daySet = {};
    st.d.forEach(function (k) {
      daySet[k] = 1;
      var dt = parseDayKey(k);
      if (prev && Math.round((dt - prev) / 86400000) === 1) run++;
      else run = 1;
      if (run > best) best = run;
      prev = dt;
    });
    var weekend = st.d.some(function (k) {
      var dt = parseDayKey(k);
      if (dt.getDay() !== 6) return false;
      return Boolean(daySet[formatDayKey(new Date(dt.getFullYear(), dt.getMonth(), dt.getDate() + 1))]);
    });
    var modes = {};
    st.m.forEach(function (k) { modes[k] = 1; });
    // 공부한 날 사이가 15일 이상 벌어진 적 있음 = 14일 넘게 쉬고 돌아옴
    var comeback = false;
    for (var di = 1; di < st.d.length && !comeback; di++) {
      if (Math.round((parseDayKey(st.d[di]) - parseDayKey(st.d[di - 1])) / 86400000) > 14) comeback = true;
    }
    return {
      saved: b.saved || 0,
      streak: Math.max(best, computeStreakWithFreeze(daySet).streak), // 통계의 연속 학습(보호권으로 이어진 것 포함)과 같은 값 이상
      days: st.d.length,
      quizq: b.quizq || 0,
      perfect: b.perfect || 0,
      speak: b.speak || 0,
      rain: b.rain || 0,
      speed: b.speed || 0,
      match: b.match || 0,
      shows: b.shows || 0,
      langs: b.langs || 0,
      cards: cards,
      recover: recover,
      sents: b.sents || 0,
      scramble: b.scramble || 0,
      aiq: b.aiq || 0,
      h_bigday: Boolean(b.bigday),
      h_comeback: comeback,
      h_owl: Boolean(b.owl),
      h_dawn: Boolean(b.dawn),
      h_combo: (b.combo || 0) >= 30,
      h_weekend: weekend,
      h_marathon: Boolean(b.marathon),
      h_all: BADGE_ALL_MODES.every(function (k) { return modes[k]; })
    };
  }

  function badgeTierReached(track, v) {
    var n = 0;
    track.goals.forEach(function (g) {
      if (track.lower ? (v > 0 && v <= g) : v >= g) n++;
    });
    return n;
  }

  function badgeEarnedTier(st, track) {
    var n = 0;
    for (var i = 1; i <= track.goals.length; i++) if (st.e[track.id + ':' + i]) n = i;
    return n;
  }

  function badgeGoalText(track, i) {
    return track.desc.replace('{n}', track.goals[i].toLocaleString('ko-KR'));
  }

  // 새로 딴 배지를 e에 적고 목록을 돌려줌
  function evaluateBadges(st, vals) {
    var fresh = [];
    var now = Date.now();
    BADGE_TRACKS.forEach(function (t) {
      var reached = badgeTierReached(t, vals[t.id]);
      for (var i = 1; i <= reached; i++) {
        var id = t.id + ':' + i;
        if (st.e[id]) continue;
        st.e[id] = now;
        fresh.push({ ico: t.ico, name: t.name + ' · ' + BADGE_TIER_NAMES[i - 1], desc: badgeGoalText(t, i - 1), tier: i });
      }
    });
    BADGE_HIDDEN.forEach(function (h) {
      if (!vals[h.id] || st.e[h.id]) return;
      st.e[h.id] = now;
      fresh.push({ ico: h.ico, name: T('히든 배지 · {name}', { name: h.name }), desc: h.desc, tier: 0 });
    });
    return fresh;
  }

  // 배지 확인: 자료 반영 → 새 배지 알림. opts.noNotify면 동기화 알림 이벤트를 안 보냄(호스트가 곧바로 올릴 때)
  function checkBadges(hostApi, opts) {
    if (hostApi) labState.badgeApi = hostApi;
    var st = loadBadgeState();
    var before = badgeSig(st);
    var hadData = ingestBadgeData(st, getBadgeApiData(hostApi || labState.badgeApi));
    var vals = computeBadgeValues(st);
    var fresh = [];
    if (st.init || hadData) {
      var silent = !st.init || Boolean(opts && opts.silent);
      fresh = evaluateBadges(st, vals);
      st.init = 1;
      if (silent) fresh = [];
    }
    saveBadgeState(st);
    if (fresh.length) showBadgeToasts(fresh);
    if (!(opts && opts.noNotify) && badgeSig(st) !== before) {
      try { global.dispatchEvent(new global.CustomEvent('ottsub:badges-changed')); } catch (_) {}
    }
    return { state: st, values: vals, fresh: fresh };
  }

  // 클라우드(다른 기기) 배지 상태 합치기 — 알림 없이. changed: 합친 결과가 받은 것과 달라 다시 올려야 함
  function mergeBadgeState(remote, hostApi) {
    if (hostApi) labState.badgeApi = hostApi;
    var st = loadBadgeState();
    var hadData = ingestBadgeData(st, getBadgeApiData(hostApi || labState.badgeApi));
    var merged = mergeBadgeSync(st, remote);
    ['e', 'd', 'b', 'c', 'm'].forEach(function (k) { st[k] = merged[k]; });
    if (merged.f) st.f = merged.f;
    if (st.init || hadData) {
      evaluateBadges(st, computeBadgeValues(st));
      st.init = 1;
    }
    saveBadgeState(st);
    var out = normalizeBadgeSync(st);
    return { state: out, changed: badgeSig(out) !== badgeSig(remote) };
  }

  function showBadgeToasts(list) {
    var doc = global.document;
    if (!doc || !doc.body) return;
    var host = doc.getElementById('ottsub-badge-toasts');
    if (!host) {
      host = doc.createElement('div');
      host.id = 'ottsub-badge-toasts';
      host.className = 'bdg-toast-host';
      host.setAttribute('aria-live', 'polite');
      doc.body.appendChild(host);
    }
    var shown = list.slice(0, 3);
    if (list.length > 3) {
      shown.push({ ico: '🏅', name: T('배지 {n}개 더', { n: list.length - 3 }), desc: T('📊 학습 통계에서 모두 볼 수 있어요'), tier: 0 });
    }
    shown.forEach(function (b, i) {
      setTimeout(function () {
        var el = doc.createElement('div');
        el.className = 'bdg-toast bdg-tier-' + (b.tier || 'h');
        var ico = doc.createElement('span');
        ico.className = 'bdg-toast-ico';
        ico.textContent = b.ico;
        var txt = doc.createElement('div');
        txt.className = 'bdg-toast-txt';
        var top = doc.createElement('div');
        top.className = 'bdg-toast-top';
        top.textContent = T('새 배지!');
        if (b.tier >= 1 && b.tier <= 5) top.appendChild(tierEmblem(b.tier, true, 'bdg-toast-emblem'));
        var name = doc.createElement('div');
        name.className = 'bdg-toast-name';
        name.textContent = b.name;
        var desc = doc.createElement('div');
        desc.className = 'bdg-toast-desc';
        desc.textContent = b.desc;
        txt.appendChild(top);
        txt.appendChild(name);
        txt.appendChild(desc);
        el.appendChild(ico);
        el.appendChild(txt);
        el.addEventListener('click', function () { if (el.parentNode) el.parentNode.removeChild(el); });
        host.appendChild(el);
        if (i === 0) sfx('tick');
        setTimeout(function () { el.classList.add('is-out'); }, 3800);
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 4300);
      }, 900 + i * 450);
    });
  }

  // 대표 배지: 트랙은 id('saved' → 지금 딴 가장 높은 단계), 히든은 id('h_owl'). 딴 배지만 유효
  var BADGE_FEATURED_MAX = 3;

  function badgeInfoByKey(st, key) {
    for (var i = 0; i < BADGE_TRACKS.length; i++) {
      var t = BADGE_TRACKS[i];
      if (t.id !== key) continue;
      var tier = badgeEarnedTier(st, t);
      if (!tier) return null;
      var ts = st.e[t.id + ':' + tier] || 0;
      return { key: key, ico: t.ico, name: t.name, tierName: BADGE_TIER_NAMES[tier - 1], tier: tier, ts: ts };
    }
    for (var j = 0; j < BADGE_HIDDEN.length; j++) {
      var h = BADGE_HIDDEN[j];
      if (h.id !== key) continue;
      if (!st.e[h.id]) return null;
      return { key: key, ico: h.ico, name: h.name, tierName: T('히든'), tier: 0, ts: st.e[h.id] };
    }
    return null;
  }

  function chosenFeaturedKeys(st) {
    var ids = st.f && Array.isArray(st.f.ids) ? st.f.ids : [];
    return ids.filter(function (k) { return Boolean(badgeInfoByKey(st, k)); }).slice(0, BADGE_FEATURED_MAX);
  }

  // 고른 게 없으면 자동으로: 높은 단계(히든은 플래티넘급으로 침) → 최근 순 3개
  function featuredBadgeList(st) {
    var keys = chosenFeaturedKeys(st);
    if (keys.length) {
      return { auto: false, list: keys.map(function (k) { return badgeInfoByKey(st, k); }) };
    }
    var pool = [];
    BADGE_TRACKS.forEach(function (t) { var b = badgeInfoByKey(st, t.id); if (b) pool.push(b); });
    BADGE_HIDDEN.forEach(function (h) { var b = badgeInfoByKey(st, h.id); if (b) pool.push(b); });
    pool.sort(function (a, b) {
      var ra = a.tier || 4;
      var rb = b.tier || 4;
      return rb - ra || b.ts - a.ts;
    });
    return { auto: true, list: pool.slice(0, BADGE_FEATURED_MAX) };
  }

  function getFeaturedBadges() {
    try {
      return featuredBadgeList(loadBadgeState()).list.map(function (b) {
        return { key: b.key, ico: b.ico, name: b.name, tierName: b.tierName, tier: b.tier };
      });
    } catch (_) {
      return [];
    }
  }

  function setFeaturedBadges(ids) {
    var st = loadBadgeState();
    var clean = [];
    (Array.isArray(ids) ? ids : []).forEach(function (k) {
      if (clean.length < BADGE_FEATURED_MAX && clean.indexOf(k) === -1 && badgeInfoByKey(st, k)) clean.push(k);
    });
    st.f = { ids: clean, t: Date.now() };
    saveBadgeState(st);
    try { global.dispatchEvent(new global.CustomEvent('ottsub:badges-changed')); } catch (_) {}
    return clean;
  }

  // 단계 엠블럼 그림 (icons/tier_bronze…tier_diamond.png) — 못 딴 단계는 회색. 그림 모듈이 없으면 이모지
  var BADGE_TIER_FILES = ['tier_bronze', 'tier_silver', 'tier_gold', 'tier_platinum', 'tier_diamond'];
  var BADGE_TIER_EMOJI = ['🥉', '🥈', '🥇', '💠', '💎'];
  function tierEmblem(tier, earned, cls) {
    var I = global.OttSubIcons;
    var el;
    if (I && typeof I.url === 'function') {
      el = document.createElement('img');
      el.src = I.url(BADGE_TIER_FILES[tier - 1]);
      el.alt = BADGE_TIER_NAMES[tier - 1];
      el.draggable = false;
    } else {
      el = document.createElement('span');
      el.textContent = BADGE_TIER_EMOJI[tier - 1];
    }
    el.className = 'bdg-emblem' + (earned ? '' : ' is-off') + (cls ? ' ' + cls : '');
    el.setAttribute('data-no-ico', '');
    return el;
  }

  function formatBadgeDate(ms) {
    var d = new Date(ms);
    return isNaN(d.getTime()) ? '' : T('{m}월 {d}일', { m: d.getMonth() + 1, d: d.getDate() });
  }

  function badgeBar(cur, goal, lower) {
    var ratio = lower ? (cur > 0 ? goal / cur : 0) : (goal > 0 ? cur / goal : 0);
    var track = document.createElement('div');
    track.className = 'bdg-bar';
    var fill = document.createElement('div');
    fill.className = 'bdg-bar-fill';
    fill.style.width = Math.max(3, Math.min(100, Math.round(ratio * 100))) + '%';
    track.appendChild(fill);
    return track;
  }

  function badgeProgressText(t, v, goal) {
    if (t.lower) return v > 0 ? T('최고 {sec}초 → {goal}초', { sec: v.toFixed(1), goal: goal }) : T('아직 기록 없음');
    return Math.min(v, goal).toLocaleString('ko-KR') + ' / ' + goal.toLocaleString('ko-KR');
  }

  function renderBadgesCard(root, hostApi) {
    var res = checkBadges(hostApi);
    var st = res.state;
    var vals = res.values;
    var totalCount = BADGE_HIDDEN.length;
    BADGE_TRACKS.forEach(function (t) { totalCount += t.goals.length; });
    var earnedCount = 0;
    var recent = null;
    BADGE_TRACKS.forEach(function (t) {
      for (var i = 1; i <= t.goals.length; i++) {
        var ts = st.e[t.id + ':' + i];
        if (!ts) continue;
        earnedCount++;
        if (!recent || ts > recent.ts) recent = { ts: ts, ico: t.ico, name: t.name + ' · ' + BADGE_TIER_NAMES[i - 1] };
      }
    });
    BADGE_HIDDEN.forEach(function (h) {
      var ts = st.e[h.id];
      if (!ts) return;
      earnedCount++;
      if (!recent || ts > recent.ts) recent = { ts: ts, ico: h.ico, name: h.name };
    });

    var card = document.createElement('div');
    card.className = 'lab-card st-card bdg-card';

    var head = document.createElement('div');
    head.className = 'st-head';
    var title = document.createElement('div');
    title.className = 'st-title';
    title.textContent = T('배지');
    var cnt = document.createElement('span');
    cnt.className = 'bdg-count';
    cnt.textContent = earnedCount + ' / ' + totalCount;
    head.appendChild(title);
    head.appendChild(cnt);
    card.appendChild(head);

    if (recent) {
      var rec = document.createElement('div');
      rec.className = 'bdg-recent';
      rec.textContent = T('최근 {badge} · {date}', { badge: recent.ico + ' ' + recent.name, date: formatBadgeDate(recent.ts) });
      card.appendChild(rec);
    }

    // 대표 배지 3칸 — 오공완 카드에 찍힘. 전체 보기에서 배지를 눌러 고름
    var feat = document.createElement('div');
    feat.className = 'bdg-feat';
    function drawFeat() {
      clearEl(feat);
      var fl = featuredBadgeList(st);
      var lab = document.createElement('div');
      lab.className = 'bdg-feat-label';
      var labTxt = document.createElement('span');
      labTxt.textContent = T('⭐ 대표 배지');
      lab.appendChild(labTxt);
      var note = document.createElement('span');
      note.className = 'bdg-feat-note';
      note.textContent = fl.auto ? (fl.list.length ? T('자동 선택 · 오공완 카드에 표시') : T('배지를 따면 여기에 표시돼요')) : T('오공완 카드에 표시');
      lab.appendChild(note);
      feat.appendChild(lab);
      var slots = document.createElement('div');
      slots.className = 'bdg-feat-slots';
      for (var i = 0; i < BADGE_FEATURED_MAX; i++) {
        var b = fl.list[i];
        var slot = document.createElement('div');
        slot.className = 'bdg-feat-slot' + (b ? ' bdg-tier-' + (b.tier || 'h') : ' is-empty') + (fl.auto ? ' is-auto' : '');
        var si = document.createElement('span');
        si.className = 'bdg-feat-ico';
        si.textContent = b ? b.ico : '＋';
        var sn = document.createElement('span');
        sn.className = 'bdg-feat-name';
        sn.textContent = b ? b.name : T('빈 칸');
        var sl = document.createElement('span');
        sl.className = 'bdg-feat-lv';
        sl.textContent = b ? b.tierName : '';
        slot.appendChild(si);
        slot.appendChild(sn);
        if (b && b.tier) sl.insertBefore(tierEmblem(b.tier, true, 'bdg-feat-emblem'), sl.firstChild);
        if (b) slot.appendChild(sl);
        if (b && !fl.auto) {
          var x = document.createElement('button');
          x.type = 'button';
          x.className = 'bdg-feat-x';
          x.textContent = '×';
          x.title = T('대표에서 빼기');
          x.setAttribute('aria-label', T('{badge} 대표에서 빼기', { badge: b.name }));
          x.addEventListener('click', (function (key) { return function () { toggleFeatured(key); }; })(b.key));
          slot.appendChild(x);
        } else if (!b) {
          slot.classList.add('is-pick');
          slot.setAttribute('role', 'button');
          slot.tabIndex = 0;
          slot.title = T('배지 목록에서 ☆를 눌러 고르세요');
          slot.addEventListener('click', openPicker);
          slot.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } });
        }
        slots.appendChild(slot);
      }
      feat.appendChild(slots);
      featTip = document.createElement('div');
      featTip.className = 'bdg-feat-tip';
      featTip.textContent = T('딴 배지의 ☆를 누르면 대표 배지로 지정됩니다 (최대 3개, PC는 더블클릭도 됩니다)');
      feat.appendChild(featTip);
    }
    // 대표 배지 고르기: 딴 배지 칸 오른쪽 위 ☆(또는 더블클릭) — 목록은 펼친 채로 두고 바로 바뀜
    var featTip = null;
    var featTipTimer = null;
    var starBtns = [];
    function flashFeatTip(text) {
      if (!featTip) return;
      featTip.textContent = text;
      featTip.classList.add('is-warn');
      clearTimeout(featTipTimer);
      featTipTimer = setTimeout(function () { drawFeat(); }, 2600);
    }
    function syncStars() {
      var cur = chosenFeaturedKeys(st);
      starBtns.forEach(function (sb) {
        var on = cur.indexOf(sb.key) !== -1;
        sb.btn.textContent = on ? '★' : '☆';
        sb.btn.classList.toggle('is-on', on);
        sb.btn.setAttribute('aria-pressed', on ? 'true' : 'false');
        sb.btn.title = on ? T('대표에서 빼기') : T('대표 배지로 지정');
      });
    }
    function toggleFeatured(key) {
      var cur = chosenFeaturedKeys(st);
      var at = cur.indexOf(key);
      if (at !== -1) cur.splice(at, 1);
      else if (cur.length >= BADGE_FEATURED_MAX) {
        flashFeatTip(T('대표 배지는 3개까지예요. 먼저 하나를 빼 주세요.'));
        return;
      } else cur.push(key);
      st.f = { ids: setFeaturedBadges(cur), t: Date.now() };
      clearTimeout(featTipTimer);
      drawFeat();
      syncStars();
      sfx('tick');
    }
    function starButton(key, name) {
      var sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'bdg-star';
      sb.setAttribute('aria-label', T('{badge} 대표 배지로 지정', { badge: name }));
      sb.addEventListener('click', function (e) { e.stopPropagation(); toggleFeatured(key); });
      sb.addEventListener('dblclick', function (e) { e.stopPropagation(); });
      starBtns.push({ key: key, btn: sb });
      return sb;
    }
    function openPicker() {
      all.open = true;
      try { all.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); } catch (_) { /* ignore */ }
    }

    drawFeat();
    card.appendChild(feat);

    // 다음 목표: 가장 가까운 2개
    var nexts = [];
    BADGE_TRACKS.forEach(function (t) {
      var tier = Math.max(badgeEarnedTier(st, t), badgeTierReached(t, vals[t.id]));
      if (tier >= t.goals.length) return;
      var goal = t.goals[tier];
      var v = vals[t.id];
      var ratio = t.lower ? (v > 0 ? goal / v : 0) : v / goal;
      nexts.push({ t: t, tier: tier, goal: goal, v: v, ratio: ratio });
    });
    nexts.sort(function (a, b) { return b.ratio - a.ratio; });
    if (nexts.length) {
      var nextBox = document.createElement('div');
      nextBox.className = 'bdg-next';
      nexts.slice(0, 2).forEach(function (n) {
        var row = document.createElement('div');
        row.className = 'bdg-next-row';
        var ico = document.createElement('span');
        ico.className = 'bdg-next-ico bdg-tier-' + (n.tier + 1);
        ico.textContent = n.t.ico;
        var body = document.createElement('div');
        body.className = 'bdg-next-body';
        var line = document.createElement('div');
        line.className = 'bdg-next-line';
        var nm = document.createElement('span');
        nm.className = 'bdg-next-name';
        nm.textContent = n.t.name + ' ' + BADGE_TIER_NAMES[n.tier];
        var pr = document.createElement('span');
        pr.className = 'bdg-next-num';
        pr.textContent = badgeProgressText(n.t, n.v, n.goal);
        line.appendChild(nm);
        line.appendChild(pr);
        var desc = document.createElement('div');
        desc.className = 'bdg-next-desc';
        desc.textContent = badgeGoalText(n.t, n.tier);
        body.appendChild(line);
        body.appendChild(badgeBar(n.v, n.goal, n.t.lower));
        body.appendChild(desc);
        row.appendChild(ico);
        row.appendChild(body);
        nextBox.appendChild(row);
      });
      card.appendChild(nextBox);
    }

    // 전체 보기 (접힘) — 배지마다 단계 색, 누르면 아래에 자세히
    var all = document.createElement('details');
    all.className = 'bdg-all';
    var sum = document.createElement('summary');
    sum.textContent = T('전체 배지 보기');
    all.appendChild(sum);
    var grid = document.createElement('div');
    grid.className = 'bdg-grid';
    var detail = document.createElement('div');
    detail.className = 'bdg-detail';
    detail.textContent = T('배지를 누르면 조건을 볼 수 있어요.');
    var selected = null;

    function showDetail(btn, fill) {
      if (selected) selected.classList.remove('is-sel');
      selected = btn;
      btn.classList.add('is-sel');
      clearEl(detail);
      fill(detail);
    }

    BADGE_TRACKS.forEach(function (t) {
      var tier = badgeEarnedTier(st, t);
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bdg-tile ' + (tier ? 'bdg-tier-' + tier : 'is-locked');
      var ico = document.createElement('span');
      ico.className = 'bdg-tile-ico';
      ico.textContent = t.ico;
      var nm = document.createElement('span');
      nm.className = 'bdg-tile-name';
      nm.textContent = t.name;
      var lv = document.createElement('span');
      lv.className = 'bdg-tile-lv';
      lv.textContent = tier + '/' + t.goals.length;
      if (tier) btn.appendChild(tierEmblem(tier, true, 'bdg-tile-emblem'));
      btn.appendChild(ico);
      btn.appendChild(nm);
      btn.appendChild(lv);
      var tileWrap = document.createElement('div');
      tileWrap.className = 'bdg-tile-wrap';
      tileWrap.appendChild(btn);
      if (tier) {
        tileWrap.appendChild(starButton(t.id, t.name));
        btn.addEventListener('dblclick', function () { toggleFeatured(t.id); });
      }
      btn.addEventListener('click', function () {
        showDetail(btn, function (box) {
          var h = document.createElement('div');
          h.className = 'bdg-detail-title';
          h.textContent = t.ico + ' ' + t.name + (tier ? ' · ' + BADGE_TIER_NAMES[tier - 1] : '');
          box.appendChild(h);
          t.goals.forEach(function (g, i) {
            var ts = st.e[t.id + ':' + (i + 1)];
            var row = document.createElement('div');
            row.className = 'bdg-detail-row' + (ts ? ' is-done' : '');
            var a = document.createElement('span');
            a.className = 'bdg-detail-lbl';
            a.appendChild(tierEmblem(i + 1, Boolean(ts)));
            a.appendChild(document.createTextNode(BADGE_TIER_NAMES[i] + ' — ' + badgeGoalText(t, i)));
            var b2 = document.createElement('span');
            b2.className = 'bdg-detail-when';
            b2.textContent = ts ? formatBadgeDate(ts) : badgeProgressText(t, vals[t.id], g);
            row.appendChild(a);
            row.appendChild(b2);
            box.appendChild(row);
          });
        });
      });
      grid.appendChild(tileWrap);
    });

    BADGE_HIDDEN.forEach(function (hb) {
      var ts = st.e[hb.id];
      var btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bdg-tile ' + (ts ? 'bdg-tier-h' : 'is-locked is-secret');
      var ico = document.createElement('span');
      ico.className = 'bdg-tile-ico';
      ico.textContent = ts ? hb.ico : '❔';
      var nm = document.createElement('span');
      nm.className = 'bdg-tile-name';
      nm.textContent = ts ? hb.name : '???';
      var lv = document.createElement('span');
      lv.className = 'bdg-tile-lv';
      lv.textContent = T('히든 배지');
      btn.appendChild(ico);
      btn.appendChild(nm);
      btn.appendChild(lv);
      var hWrap = document.createElement('div');
      hWrap.className = 'bdg-tile-wrap';
      hWrap.appendChild(btn);
      if (ts) {
        hWrap.appendChild(starButton(hb.id, hb.name));
        btn.addEventListener('dblclick', function () { toggleFeatured(hb.id); });
      }
      btn.addEventListener('click', function () {
        showDetail(btn, function (box) {
          var h = document.createElement('div');
          h.className = 'bdg-detail-title';
          h.textContent = ts ? T('{badge} · 히든 배지', { badge: hb.ico + ' ' + hb.name }) : T('❔ 히든 배지');
          var p = document.createElement('div');
          p.className = 'bdg-detail-row' + (ts ? ' is-done' : '');
          p.textContent = ts ? ('✅ ' + hb.desc + ' · ' + formatBadgeDate(ts)) : T('힌트: {hint}', { hint: hb.hint });
          box.appendChild(h);
          box.appendChild(p);
        });
      });
      grid.appendChild(hWrap);
    });
    syncStars();

    all.appendChild(grid);
    all.appendChild(detail);
    // 배지 묶음이 따로 있으니 펼친 채로, 대표 배지 바로 아래에 (다음 목표는 그 뒤)
    all.open = true;
    if (nextBox) card.insertBefore(all, nextBox);
    else card.appendChild(all);
    root.appendChild(card);
  }

  // 통계 묶음: 한 번에 한 묶음만 보여 줌 (위쪽 칩 줄). 호스트가 뒤에 붙이는 카드(작품별 진행률)는 'library'
  // 'activity'(학습 활동)는 PC에서는 개요에 함께, 휴대폰에서는 따로 ('기록')
  var STATS_CATS = [
    ['summary', '', T('개요')],
    ['quiz', '', T('퀴즈')],
    ['library', '', T('단어장')],
    ['badge', '', T('배지')],
    ['ai', '', T('AI 리포트')]
  ];
  var LS_STATS_CAT = 'ottsub_stats_cat_v1';

  // 좁은 화면(휴대폰)은 한 화면에 들어오도록 더 잘게 나눔: 요약 카드를 요약·기록·언어·작품 세 보기로 (study.css 같은 조건)
  var STATS_CATS_MOBILE = [
    ['summary', '', T('개요')],
    ['activity', '', T('기록')],
    ['quiz', '', T('퀴즈')],
    ['library', '', T('단어장')],
    ['badge', '', T('배지')],
    ['ai', '', 'AI']
  ];
  var STATS_MOBILE_QUERY = '(max-width: 680px), (pointer: coarse) and (max-height: 500px)';

  function isStatsMobile() {
    return Boolean(global.matchMedia && global.matchMedia(STATS_MOBILE_QUERY).matches);
  }

  function statsCardMatches(cardCat, cat) {
    if (cardCat === cat) return true;
    return !isStatsMobile() && cat === 'summary' && cardCat === 'activity';
  }

  function tagStatsCards(containerEl, from, cat) {
    for (var i = from; i < containerEl.children.length; i++) {
      var c = containerEl.children[i];
      if (c.classList.contains('stats-cat-bar')) continue;
      if (!c.hasAttribute('data-stats-cat')) c.setAttribute('data-stats-cat', cat);
    }
  }

  function applyStatsCategory(containerEl, bar, cat) {
    containerEl.classList.add('is-cat-filtered');
    containerEl.setAttribute('data-stats-view', cat);
    Array.prototype.slice.call(containerEl.children).forEach(function (c) {
      var cc = c.getAttribute('data-stats-cat');
      if (!cc) return;
      c.classList.toggle('is-cat-hidden', !statsCardMatches(cc, cat));
    });
    Array.prototype.slice.call(bar.querySelectorAll('.stats-cat-chip')).forEach(function (b) {
      var on = b.getAttribute('data-cat') === cat;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
  }

  function buildStatsCategoryBar(containerEl, bar) {
    tagStatsCards(containerEl, 0, 'library');
    var present = {};
    Array.prototype.slice.call(containerEl.children).forEach(function (c) {
      var cc = c.getAttribute('data-stats-cat');
      if (cc) present[cc] = true;
    });
    clearEl(bar);
    var cats = isStatsMobile()
      ? STATS_CATS_MOBILE.filter(function (c) { return present[c[0]]; })
      : STATS_CATS.filter(function (c) { return present[c[0]]; });
    var saved = '';
    try { saved = localStorage.getItem(LS_STATS_CAT) || ''; } catch (e) { /* ignore */ }
    var cur = cats.some(function (c) { return c[0] === saved; }) ? saved : 'summary';
    cats.forEach(function (c) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'stats-cat-chip';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-cat', c[0]);
      b.textContent = c[2]; // 묶음 이름만 (칩마다 이모지를 붙이면 지저분해 보여서 — AGENTS.md §6)
      b.addEventListener('click', function () {
        try { localStorage.setItem(LS_STATS_CAT, c[0]); } catch (e) { /* ignore */ }
        applyStatsCategory(containerEl, bar, c[0]);
      });
      bar.appendChild(b);
    });
    applyStatsCategory(containerEl, bar, cur);
  }

  function renderStatsInto(containerEl, hostApi) {
    if (!containerEl || !hostApi) return;
    labState.statsHost = containerEl;
    labState.statsApi = hostApi;
    clearEl(containerEl);
    var bar = document.createElement('div');
    bar.className = 'stats-cat-bar';
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', T('통계 묶음'));
    containerEl.appendChild(bar);
    var n = containerEl.children.length;
    renderStatsOverviewCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'summary'); n = containerEl.children.length;
    renderDailyMissionsCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'summary'); n = containerEl.children.length;
    renderActivityCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'activity'); n = containerEl.children.length;
    renderQuizStatsCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'quiz'); n = containerEl.children.length;
    renderLibraryCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'library'); n = containerEl.children.length;
    renderBadgesCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'badge'); n = containerEl.children.length;
    renderAiReportCard(containerEl, hostApi); tagStatsCards(containerEl, n, 'ai');
    buildStatsCategoryBar(containerEl, bar);
    // 호스트가 바로 뒤에 붙이는 작품별 진행률 카드까지 묶음에 넣기
    setTimeout(function () {
      if (bar.parentNode === containerEl) buildStatsCategoryBar(containerEl, bar);
    }, 0);
  }

  // ===== 4. Speaking (STT) Quiz Mode =====
  function renderSpeakQuizView(autoPlay) {
    var containerEl = labState.speakHost;
    var hostApi = labState.speakApi;
    if (!containerEl || !hostApi) return;
    if (global.OttSubStt && typeof global.OttSubStt.stopActive === 'function') {
      global.OttSubStt.stopActive();
    }
    clearEl(containerEl);

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card speak-quiz';

    var deck = labState.speakDeck || [];
    var isSent = labState.speakSource === 'sentences';
    if (deck.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = T('말하기 퀴즈를 시작할 항목(원문+뜻)이 부족합니다.');
      card.appendChild(empty);
      containerEl.appendChild(card);
      return;
    }

    if (labState.speakIdx >= deck.length) {
      var attempted = 0;
      var sumScore = 0;
      var perfectCnt = 0;
      var spRows = deck.map(function (it, idx) {
        var sc = labState.speakScores[idx];
        var hasSc = typeof sc === 'number';
        if (hasSc) {
          attempted++;
          sumScore += sc;
          if (sc >= 85) perfectCnt++;
        }
        return {
          status: !hasSc ? 'skip' : (sc >= 60 ? 'ok' : 'err'),
          badge: hasSc ? (sc + '%') : T('미시도'),
          main: isSent ? it.sentence : it.word,
          sub: isSent ? it.translation : it.korean,
          item: it,
          kind: labState.speakSource
        };
      });
      var avgScore = attempted > 0 ? Math.round(sumScore / attempted) : 0;
      var sDoneBox = document.createElement('div');
      sDoneBox.className = 'lab-done-box';
      sDoneBox.style.marginTop = '0';
      var sDoneTitle = document.createElement('div');
      sDoneTitle.className = 'lab-done-title';
      sDoneTitle.textContent = T('🎉 말하기 세트 완료!');
      var sDoneSub = document.createElement('div');
      sDoneSub.className = 'lab-done-sub';
      sDoneSub.textContent = T('시도 {tried}/{total}문제 · 평균 일치도 {avg}% · 우수(85%↑) {good}개', { tried: attempted, total: deck.length, avg: avgScore, good: perfectCnt });
      var sRetryBtn = document.createElement('button');
      sRetryBtn.type = 'button';
      sRetryBtn.className = 'btn btn-primary';
      sRetryBtn.style.marginTop = '12px';
      sRetryBtn.textContent = T('🔄 새 문제');
      sRetryBtn.addEventListener('click', function () {
        renderSpeakQuizInto(containerEl, hostApi, labState.speakSource);
      });
      var spRing = document.createElement('div');
      spRing.className = 'ss-score-summary ' + (avgScore >= 85 ? 'is-great' : (avgScore >= 60 ? 'is-ok' : 'is-low'));
      spRing.appendChild(buildRing(avgScore, { size: 112, stroke: 10, big: avgScore + '%', small: T('평균 일치도'), cls: 'is-score' }));
      var spSide = document.createElement('div');
      spSide.className = 'ss-score-side';
      var spMsg = document.createElement('div');
      spMsg.className = 'ss-score-msg';
      spMsg.textContent = attempted === 0 ? T('🎙️ 아직 말해 보지 않았어요') : (avgScore >= 85 ? T('🏆 발음이 아주 좋아요!') : (avgScore >= 60 ? T('👍 꽤 잘 읽었어요!') : T('💪 천천히 다시 읽어 봐요')));
      var spChips = document.createElement('div');
      spChips.className = 'ss-score-chips';
      [['ss-chip', T('🎯 시도 {tried}/{total}', { tried: attempted, total: deck.length })], ['ss-chip is-ok', T('⭐ 우수 {n}', { n: perfectCnt })]].forEach(function (c) {
        var ch = document.createElement('span');
        ch.className = c[0];
        ch.textContent = c[1];
        spChips.appendChild(ch);
      });
      spSide.appendChild(spMsg);
      spSide.appendChild(spChips);
      spRing.appendChild(spSide);
      sDoneBox.appendChild(spRing);
      sDoneBox.appendChild(sDoneTitle);
      sDoneBox.appendChild(sDoneSub);
      renderResultList(sDoneBox, spRows, hostApi);
      sDoneBox.appendChild(sRetryBtn);
      card.appendChild(sDoneBox);
      containerEl.appendChild(card);
      flushSpeakLog(true);
      return;
    }
    var item = deck[labState.speakIdx];
    var hasExample = !isSent && Boolean(item.sentenceZh && String(item.sentenceZh).trim());
    var useEx = hasExample && labState.speakUseExample;
    var targetText = useEx ? String(item.sentenceZh).trim() : (isSent ? item.sentence : item.word);
    var meaningText = useEx
      ? ((item.sentenceKo && String(item.sentenceKo).trim()) ? String(item.sentenceKo).trim() : T('{text} (예문)', { text: item.korean || '' }))
      : (isSent ? item.translation : item.korean);

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var prog = document.createElement('span');
    prog.className = 'speak-prog';
    prog.textContent = T('🎙️ 말하기 {i} / {total}', { i: labState.speakIdx + 1, total: deck.length }) + (item.showTitle ? ' · ' + item.showTitle : '');
    var maskBtn = document.createElement('button');
    maskBtn.type = 'button';
    maskBtn.className = 'btn btn-sm';
    maskBtn.textContent = labState.speakHideOrig ? T('👁️ 원문 보기') : T('🙈 원문 가리기');
    maskBtn.addEventListener('click', function () {
      labState.speakHideOrig = !labState.speakHideOrig;
      renderSpeakQuizView(false);
    });
    head.appendChild(prog);
    head.appendChild(maskBtn);
    card.appendChild(head);
    card.appendChild(buildProgressBar(labState.speakIdx, deck.length));

    var qPrompt = document.createElement('div');
    qPrompt.className = 'quiz-q speak-meaning';
    qPrompt.textContent = meaningText || T('(뜻 미입력)');
    card.appendChild(qPrompt);

    if (!labState.speakHideOrig) {
      var origBox = document.createElement('div');
      origBox.className = 'speak-orig';
      var origMain = document.createElement('div');
      origMain.className = 'speak-orig-main';
      origMain.textContent = targetText;
      origBox.appendChild(origMain);
      if (item.pinyin && !useEx) {
        var pyEl = document.createElement('div');
        pyEl.className = 'speak-orig-pin';
        pyEl.textContent = item.pinyin;
        origBox.appendChild(pyEl);
      }
      card.appendChild(origBox);
    }

    var subRow = document.createElement('div');
    subRow.className = 'quiz-sub';
    var listenBtn = document.createElement('button');
    listenBtn.type = 'button';
    listenBtn.className = 'btn btn-primary';
    listenBtn.textContent = T('🔊 원어 발음 듣기');
    listenBtn.addEventListener('click', function () {
      hostApi.speakText(targetText, item.lang);
    });
    subRow.appendChild(listenBtn);
    if (hasExample) {
      var exBtn = document.createElement('button');
      exBtn.type = 'button';
      exBtn.className = 'btn btn-sm';
      exBtn.textContent = useEx ? T('🔤 단어로 돌아가기') : T('📖 예문으로 말하기');
      exBtn.addEventListener('click', function () {
        labState.speakUseExample = !labState.speakUseExample;
        renderSpeakQuizView(true);
      });
      subRow.appendChild(exBtn);
    }
    card.appendChild(subRow);

    var prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn btn-sm';
    prevBtn.textContent = T('← 이전');
    prevBtn.disabled = labState.speakIdx === 0;
    prevBtn.addEventListener('click', function () {
      if (labState.speakIdx > 0) {
        labState.speakIdx--;
        labState.speakUseExample = false;
        renderSpeakQuizView(true);
      }
    });
    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn btn-sm btn-primary';
    nextBtn.textContent = labState.speakIdx === deck.length - 1 ? T('완료하기 ✓') : T('다음 문제 →');
    nextBtn.addEventListener('click', function () {
      labState.speakIdx++;
      labState.speakUseExample = false;
      renderSpeakQuizView(labState.speakIdx < deck.length);
    });

    if (global.OttSubStt && typeof global.OttSubStt.createPanel === 'function') {
      var curSpeakIdx = labState.speakIdx;
      card.appendChild(global.OttSubStt.createPanel({
        targetText: targetText,
        lang: item.lang,
        prevBtn: prevBtn,
        nextBtn: nextBtn,
        onScored: function (ev) {
          if (!ev || typeof ev.score !== 'number') return;
          if (ev.score < 60) { recordWrongItem(labState.speakSource, item, true); sfx('wrong'); }
          else if (ev.score >= 85) { recordWrongItem(labState.speakSource, item, false); sfx('correct'); }
          var prev = labState.speakScores[curSpeakIdx];
          if (typeof prev !== 'number' || ev.score > prev) {
            labState.speakScores[curSpeakIdx] = ev.score;
          }
        }
      }));
    } else {
      var fallbackNav = document.createElement('div');
      fallbackNav.className = 'lab-actions-row';
      fallbackNav.style.marginTop = '12px';
      fallbackNav.appendChild(prevBtn);
      fallbackNav.appendChild(nextBtn);
      card.appendChild(fallbackNav);
    }

    containerEl.appendChild(card);

    if (autoPlay && soundPref('speakAutoPlay')) {
      hostApi.speakText(targetText, item.lang);
    }
  }

  function renderSpeakQuizInto(containerEl, hostApi, sourceKind) {
    stop();
    labState.speakHost = containerEl;
    labState.speakApi = hostApi;
    labState.speakSource = sourceKind === 'sentences' ? 'sentences' : 'vocab';
    var pool = getFilteredPool(hostApi, labState.speakSource);
    labState.speakDeck = pickWeighted(labState.speakSource, pool, 10);
    labState.speakIdx = 0;
    labState.speakScores = {};
    labState.speakLoggedIdx = {};
    labState.speakUseExample = false;
    renderSpeakQuizView(true);
  }

  // ===== 4. 🌧️ 단어 비 (Quiz tab) =====
  // 위에서 한국어 뜻이 떨어지고, 바다에 닿기 전에 아래 원어 4개 중 맞는 것을 고른다(키보드 1~4).
  // 틀리거나 놓치면 목숨 -1 (3개), 맞힐수록 빨라짐. 자주 틀린 단어가 더 자주 떨어짐(pickWeighted).
  var LS_RAIN_BEST = 'ottsub_rain_best_v1';
  var RAIN_LIVES = 3;
  var RAIN_START_MS = 7500;
  var RAIN_MIN_MS = 2600;
  var LS_RAIN_HIDE_PINYIN = 'ottsub_rain_hide_pinyin'; // 단어 비 보기에서 병음 가리기 (기기별)
  var rainCleanup = null;

  function stopRain() {
    if (!rainCleanup) return;
    var fn = rainCleanup;
    rainCleanup = null;
    try { fn(); } catch (_) {}
  }

  function rainFallMs(correctCount) {
    return Math.max(RAIN_MIN_MS, Math.round(RAIN_START_MS * Math.pow(0.95, correctCount)));
  }

  function renderRainInto(containerEl, hostApi, sourceKind) {
    stop();
    clearEl(containerEl);
    var src = sourceKind === 'sentences' ? 'sentences' : 'vocab';
    var mainOf = function (it) { return String((src === 'sentences' ? it.sentence : it.word) || ''); };
    var meanOf = function (it) { return String((src === 'sentences' ? it.translation : it.korean) || ''); };

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card rain-card';

    var top = document.createElement('div');
    top.className = 'lab-head-row';
    var titleEl = document.createElement('span');
    titleEl.style.cssText = 'font-size:13.5px; font-weight:800; color:var(--text);';
    titleEl.textContent = src === 'sentences' ? T('🌧️ 표현 비') : T('🌧️ 단어 비');
    var metaRight = document.createElement('div');
    metaRight.className = 'lab-meta-row';
    var livesPill = document.createElement('span');
    livesPill.className = 'rain-lives';
    var scorePill = document.createElement('span');
    scorePill.className = 'lab-timer-pill';
    var comboPill = document.createElement('span');
    comboPill.className = 'lab-combo-pill';
    var bestMap = loadJson(LS_RAIN_BEST, {});
    var bestPts = Number(bestMap[src]) || 0;
    var bestPill = document.createElement('span');
    bestPill.className = 'lab-best-pill';
    bestPill.textContent = bestPts ? T('최고 {n}점', { n: bestPts }) : T('첫 도전');
    metaRight.appendChild(livesPill);
    metaRight.appendChild(scorePill);
    metaRight.appendChild(comboPill);
    metaRight.appendChild(bestPill);
    top.appendChild(titleEl);
    top.appendChild(metaRight);
    card.appendChild(top);

    var pool = getFilteredPool(hostApi, src);
    if (pool.length < 4) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.style.marginTop = '10px';
      empty.textContent = T('단어 비를 하려면 뜻이 있는 항목이 4개 이상 필요합니다.');
      card.appendChild(empty);
      containerEl.appendChild(card);
      return;
    }

    var canUseKeyboard = false;
    try {
      canUseKeyboard = Boolean(global.matchMedia && global.matchMedia('(hover: hover) and (pointer: fine)').matches);
    } catch (_) { canUseKeyboard = false; }

    var hint = document.createElement('div');
    hint.className = 'lab-hint';
    hint.textContent = (src === 'sentences' ? T('떨어지는 뜻이 바다에 닿기 전에 맞는 표현을 고르세요.') : T('떨어지는 뜻이 바다에 닿기 전에 맞는 단어를 고르세요.')) +
      (canUseKeyboard ? T(' 키보드 1~4로도 고를 수 있어요.') : '') + T(' 틀리거나 놓치면 💧 하나가 줄어요.');
    card.appendChild(hint);

    // 글씨 크기는 퀴즈 공용 글씨 크기(Pages --quiz-scale · PC --vocab-scale)를 따른다 — CSS에서 --rain-scale로 연결
    var tools = document.createElement('div');
    tools.className = 'rain-tools';
    // 병음 가리기 (보기에 병음이 있는 항목이 있을 때만, 기기에 기억)
    var hasPinyin = pool.some(function (x) { return x.pinyin && String(x.pinyin).trim() !== mainOf(x).trim(); });
    if (hasPinyin) {
      var hidePy = Boolean(loadJson(LS_RAIN_HIDE_PINYIN, false));
      var pyBtn = document.createElement('button');
      pyBtn.type = 'button';
      pyBtn.className = 'btn btn-sm rain-py-btn';
      var applyHidePy = function () {
        card.classList.toggle('is-hide-pinyin', hidePy);
        pyBtn.classList.toggle('is-active', hidePy);
        pyBtn.textContent = hidePy ? T('👁️ 병음 보이기') : T('🙈 병음 가리기');
      };
      pyBtn.addEventListener('click', function () {
        hidePy = !hidePy;
        saveJson(LS_RAIN_HIDE_PINYIN, hidePy);
        applyHidePy();
        pyBtn.blur();
      });
      applyHidePy();
      tools.appendChild(pyBtn);
    }
    if (tools.firstChild) card.appendChild(tools);

    var field = document.createElement('div');
    field.className = 'rain-field';
    var sea = document.createElement('div');
    sea.className = 'rain-sea';
    field.appendChild(sea);
    var levelTag = document.createElement('div');
    levelTag.className = 'rain-level';
    field.appendChild(levelTag);

    var startWrap = document.createElement('div');
    startWrap.className = 'rain-start';
    var startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn btn-primary rain-start-btn';
    var startLabel = document.createElement('span');
    startLabel.textContent = T('▶ 시작하기');
    startBtn.appendChild(startLabel);
    if (canUseKeyboard) {
      var keyHint = document.createElement('span');
      keyHint.className = 'rain-start-key';
      keyHint.textContent = '(Space)';
      startBtn.appendChild(keyHint);
    }
    startWrap.appendChild(startBtn);
    field.appendChild(startWrap);
    card.appendChild(field);

    var optsEl = document.createElement('div');
    optsEl.className = 'rain-opts';
    card.appendChild(optsEl);
    var resultHost = document.createElement('div');
    card.appendChild(resultHost);
    containerEl.appendChild(card);

    var g = {
      started: false, over: false, locked: true,
      lives: RAIN_LIVES, points: 0, combo: 0, maxCombo: 0, answered: 0, correct: 0,
      queue: [], cur: null, opts: [], optBtns: [], drop: null,
      fallMs: RAIN_START_MS, elapsed: 0, lastTs: 0, rafId: 0, timers: [],
      seen: [] // { it, wrong }
    };

    function later(fn, ms) { g.timers.push(setTimeout(fn, ms)); }

    function renderHud() {
      var hearts = '';
      for (var i = 0; i < RAIN_LIVES; i++) hearts += i < g.lives ? '💧' : '·';
      livesPill.textContent = hearts;
      livesPill.title = T('남은 기회 {n}개', { n: g.lives });
      scorePill.textContent = T('{n}점', { n: g.points });
      comboPill.textContent = T('콤보 {n}', { n: g.combo });
      levelTag.textContent = 'Lv ' + (Math.floor(g.correct / 5) + 1);
    }

    function seenRec(it) {
      for (var i = 0; i < g.seen.length; i++) if (g.seen[i].it === it) return g.seen[i];
      var rec = { it: it, wrong: false };
      g.seen.push(rec);
      return rec;
    }

    function nextItem() {
      if (!g.queue.length) {
        g.queue = pickWeighted(src, pool, pool.length);
        // 바로 전 항목이 연달아 나오지 않게
        if (g.cur && g.queue.length > 1 && g.queue[0] === g.cur) g.queue.push(g.queue.shift());
      }
      return g.queue.shift();
    }

    function buildOptions(cur) {
      var curMain = mainOf(cur);
      var curMean = meanOf(cur);
      var others = pool.filter(function (x) {
        return x !== cur && mainOf(x) !== curMain && meanOf(x) !== curMean;
      });
      var same = shuffleArr(others.filter(function (x) { return x.lang === cur.lang; }));
      var rest = shuffleArr(others.filter(function (x) { return x.lang !== cur.lang; }));
      return shuffleArr([cur].concat(same.concat(rest).slice(0, 3)));
    }

    function renderOptions() {
      clearEl(optsEl);
      g.optBtns = g.opts.map(function (it, idx) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'rain-opt';
        var num = document.createElement('span');
        num.className = 'rain-opt-num';
        num.textContent = String(idx + 1);
        var txt = document.createElement('span');
        txt.className = 'rain-opt-text';
        var mainSpan = document.createElement('span');
        mainSpan.className = 'rain-opt-main';
        mainSpan.textContent = mainOf(it);
        txt.appendChild(mainSpan);
        if (it.pinyin && String(it.pinyin).trim() !== mainOf(it).trim()) {
          var py = document.createElement('span');
          py.className = 'rain-opt-sub';
          py.textContent = it.pinyin;
          txt.appendChild(py);
        }
        b.appendChild(num);
        b.appendChild(txt);
        b.addEventListener('click', function () { answer(idx); });
        optsEl.appendChild(b);
        return b;
      });
    }

    function spawn() {
      if (g.over) return;
      if (g.drop && g.drop.parentNode) g.drop.parentNode.removeChild(g.drop);
      g.cur = nextItem();
      seenRec(g.cur);
      g.opts = buildOptions(g.cur);
      renderOptions();
      var drop = document.createElement('div');
      drop.className = 'rain-drop';
      drop.textContent = meanOf(g.cur);
      drop.style.left = '4%';
      field.appendChild(drop);
      // 방울의 실제 폭을 재서, 화면 왼쪽 끝~오른쪽 끝 어디서든 (삐져나가지 않는 범위 안에서) 무작위로 떨어지게
      var fieldW = field.clientWidth || 1;
      var minPct = 3;
      var maxPct = Math.max(minPct, (1 - drop.offsetWidth / fieldW) * 100 - 3);
      var lastLeft = g.lastLeftPct;
      var leftPct = minPct + Math.random() * (maxPct - minPct);
      // 바로 앞 방울과 너무 같은 자리(±12%p)에서 떨어지면 한 번 더 뽑아 쏠림을 줄임
      if (typeof lastLeft === 'number' && maxPct - minPct > 24 && Math.abs(leftPct - lastLeft) < 12) {
        leftPct = minPct + Math.random() * (maxPct - minPct);
      }
      g.lastLeftPct = leftPct;
      drop.style.left = leftPct.toFixed(2) + '%';
      g.drop = drop;
      g.fallMs = rainFallMs(g.correct);
      g.elapsed = 0;
      g.lastTs = 0;
      g.locked = false;
    }

    function dropTravel() {
      if (!g.drop) return 0;
      return Math.max(0, field.clientHeight - g.drop.offsetHeight - sea.offsetHeight + 6);
    }

    function frame(ts) {
      g.rafId = 0;
      if (g.over) return;
      if (!card.isConnected) { stopRain(); return; }
      // 탭을 숨기거나 화면에서 안 보이면 잠시 멈춤
      var visible = !document.hidden && Boolean(card.offsetParent);
      if (visible && !g.locked && g.drop) {
        if (g.lastTs) g.elapsed += Math.min(100, ts - g.lastTs);
        var p = Math.min(1, g.elapsed / g.fallMs);
        g.drop.style.transform = 'translateY(' + Math.round(p * dropTravel()) + 'px)';
        if (p >= 1) miss();
      }
      g.lastTs = visible ? ts : 0;
      g.rafId = global.requestAnimationFrame(frame);
    }

    function revealAnswer(pickedIdx) {
      g.optBtns.forEach(function (b, i) {
        b.disabled = true;
        if (g.opts[i] === g.cur) b.classList.add('is-ok');
        else if (i === pickedIdx) b.classList.add('is-err');
      });
    }

    function loseLife(pickedIdx, isMiss) {
      g.locked = true;
      g.answered++;
      g.combo = 0;
      g.lives--;
      seenRec(g.cur).wrong = true;
      sfx('wrong');
      revealAnswer(pickedIdx);
      if (g.drop) g.drop.classList.add(isMiss ? 'is-miss' : 'is-wrong');
      renderHud();
      later(function () {
        if (g.lives <= 0) finish();
        else spawn();
      }, 1100);
    }

    function miss() {
      if (g.locked) return;
      loseLife(-1, true);
    }

    function answer(idx) {
      if (!g.started || g.locked || g.over || idx < 0 || idx >= g.opts.length) return;
      if (g.opts[idx] !== g.cur) { loseLife(idx, false); return; }
      g.locked = true;
      g.answered++;
      g.correct++;
      g.combo++;
      if (g.combo > g.maxCombo) g.maxCombo = g.combo;
      var p = Math.min(1, g.elapsed / g.fallMs);
      // 기본 10점 + 콤보 보너스(최대 +20) + 빨리 맞힐수록 최대 +10
      g.points += 10 + Math.min(g.combo - 1, 10) * 2 + Math.round((1 - p) * 10);
      sfx('correct');
      revealAnswer(idx);
      if (g.drop) g.drop.classList.add('is-hit');
      renderHud();
      later(spawn, 420);
    }

    function finish() {
      if (g.over) return;
      g.over = true;
      stopRain();
      if (g.drop && g.drop.parentNode) g.drop.parentNode.removeChild(g.drop);
      clearEl(optsEl);
      var isNewBest = g.points > bestPts;
      if (isNewBest) {
        bestMap[src] = g.points;
        saveJson(LS_RAIN_BEST, bestMap);
        bestPill.textContent = T('최고 {n}점', { n: g.points });
      }
      var done = document.createElement('div');
      done.className = 'lab-done-box';
      var title = document.createElement('div');
      title.className = 'lab-done-title';
      title.textContent = isNewBest ? T('🏆 신기록! {n}점', { n: g.points }) : T('🌊 비가 그쳤어요 · {n}점', { n: g.points });
      var sub = document.createElement('div');
      sub.className = 'lab-done-sub';
      sub.textContent = T('{answered}개 중 {ok}개 맞힘 · 최대 콤보 {combo} · Lv {lv}까지', { answered: g.answered, ok: g.correct, combo: g.maxCombo, lv: Math.floor(g.correct / 5) + 1 });
      done.appendChild(title);
      done.appendChild(sub);
      // 놓친 것 먼저, 같은 항목은 한 번만
      var rows = g.seen.slice().sort(function (a, b) { return (b.wrong ? 1 : 0) - (a.wrong ? 1 : 0); }).map(function (r) {
        return {
          status: r.wrong ? 'err' : 'ok',
          badge: r.wrong ? '✕' : '✓',
          main: mainOf(r.it),
          sub: meanOf(r.it),
          item: r.it,
          kind: src
        };
      });
      renderResultList(done, rows, hostApi);
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-primary';
      retryBtn.style.marginTop = '12px';
      retryBtn.textContent = T('🔄 새 문제');
      retryBtn.addEventListener('click', function () { renderRainInto(containerEl, hostApi, src); });
      done.appendChild(retryBtn);
      resultHost.appendChild(done);
      g.seen.forEach(function (r) { recordWrongItem(src, r.it, r.wrong); });
      noteBadgeBest({ combo: g.maxCombo });
      emitQuizLog(hostApi, {
        mode: 'rain',
        source: src,
        total: g.answered,
        correct: g.correct,
        score: g.answered > 0 ? Math.round((g.correct / g.answered) * 100) : 0,
        points: g.points
      });
    }

    function isTypingTarget(t) {
      var tag = t && t.tagName ? String(t.tagName).toLowerCase() : '';
      return tag === 'input' || tag === 'textarea' || tag === 'select' || Boolean(t && t.isContentEditable);
    }

    function onKey(e) {
      if (!card.isConnected) { stopRain(); return; }
      if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || isTypingTarget(e.target)) return;
      if (!card.offsetParent) return;
      if (!g.started) {
        if (e.code === 'Space' || e.key === ' ') { e.preventDefault(); startGame(); }
        return;
      }
      var n = /^(Digit|Numpad)([1-4])$/.exec(e.code || '');
      var idx = n ? Number(n[2]) - 1 : (/^[1-4]$/.test(e.key) ? Number(e.key) - 1 : -1);
      if (idx >= 0) { e.preventDefault(); answer(idx); }
    }

    function startGame() {
      if (g.started) return;
      g.started = true;
      if (startWrap.parentNode) startWrap.parentNode.removeChild(startWrap);
      spawn();
      if (!g.rafId) g.rafId = global.requestAnimationFrame(frame);
      // 보기 버튼(아래 문제)까지 화면에 들어오도록 스르륵 내려가기 — 첫 보기가 그려진 뒤 한 번, 레이아웃이 자리 잡은 뒤 한 번 더
      later(function () { revealBelow(card); }, 70);
    }

    rainCleanup = function () {
      if (g.rafId) global.cancelAnimationFrame(g.rafId);
      g.rafId = 0;
      g.timers.forEach(function (t) { clearTimeout(t); });
      g.timers = [];
      document.removeEventListener('keydown', onKey);
    };

    startBtn.addEventListener('click', startGame);
    document.addEventListener('keydown', onKey);
    renderHud();
  }

  global.OttSubLab = {
    renderMatchInto: renderMatchInto,
    renderRainInto: renderRainInto,
    renderScrambleInto: renderScrambleInto,
    getScrambleType: getScrambleType,
    setScrambleType: setScrambleType,
    renderSpeakQuizInto: renderSpeakQuizInto,
    renderStatsInto: renderStatsInto,
    buildScoreSummary: buildScoreSummary,
    buildProgressBar: buildProgressBar,
    buildRing: buildRing,
    computeWaveLevel: computeWaveLevel,
    computeStreak: computeStreak,
    recordWrongItem: recordWrongItem,
    isWrongItem: isWrongItem,
    getItemScore: getItemScore,
    pickWeighted: pickWeighted,
    setScoreOwner: setScoreOwner,
    getDirtyScoreRows: getDirtyScoreRows,
    markScoresSynced: markScoresSynced,
    mergeRemoteScores: mergeRemoteScores,
    forgetItemScore: forgetItemScore,
    recordCardReview: recordCardReview,
    checkBadges: checkBadges,
    exportBadgeState: exportBadgeState,
    mergeBadgeState: mergeBadgeState,
    mergeBadgeSync: mergeBadgeSync,
    getFeaturedBadges: getFeaturedBadges,
    setFeaturedBadges: setFeaturedBadges,
    stop: stop
  };
})(window);
