(function (global) {
  'use strict';

  var LS_MATCH_BEST = 'ottsub_lab_match_best_v1';
  var LS_MATCH_HIDE_PINYIN = 'ottsub_lab_match_hide_pinyin';
  var LS_AI_REPORT = 'ottsub_lab_ai_report_v1';
  var LS_WRONG_ITEMS = 'ottsub_wrong_items_v1'; // 예전 틀림 횟수 (점수로 옮겨 감)
  var LS_QUIZ_SCORE = 'ottsub_quiz_score_v1';   // 항목별 퀴즈 점수 { key: [점수, 마지막 출제 ms] }
  var LS_QUIZ_SCORE_DIRTY = 'ottsub_quiz_score_dirty_v1'; // 아직 서버에 안 올린 점수 키
  var LS_QUIZ_SCORE_UID = 'ottsub_quiz_score_uid';       // 이 기기 점수의 주인(로그인 사용자)
  var LS_CARD_DAYS = 'ottsub_card_days_v1';           // 날짜별 카드 복습 수 { "YYYY-MM-DD": n } (최근 60일, 학습 물결용)

  var LANG_NAMES = {
    zh: '중국어', 'zh-Hans': '중국어(간체)', 'zh-Hant': '중국어(번체)',
    en: '영어', ja: '일본어', ko: '한국어', es: '스페인어', fr: '프랑스어',
    de: '독일어', pt: '포르투갈어', it: '이탈리아어', ru: '러시아어',
    vi: '베트남어', th: '태국어', id: '인도네시아어', ar: '아랍어', other: '기타'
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
    scrambleLogged: false,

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
    speakLogged: false,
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
        mBtn.className = 'status-toggle-btn' + (r.item.mastered ? ' is-done' : '');
        mBtn.textContent = r.item.mastered ? '외움 ✓' : '외움';
        mBtn.addEventListener('click', function () {
          hostApi.toggleMastered(r.kind || 'vocab', r.item);
          mBtn.className = 'status-toggle-btn' + (r.item.mastered ? ' is-done' : '');
          mBtn.textContent = r.item.mastered ? '외움 ✓' : '외움';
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

  function stop() {
    stopRain();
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
    titleEl.textContent = labState.matchSource === 'sentences' ? '💬 표현 노트 짝 맞추기' : '📖 단어장 짝 맞추기';

    var metaRight = document.createElement('div');
    metaRight.className = 'lab-meta-row';
    var timerSpan = document.createElement('span');
    timerSpan.className = 'lab-timer-pill';
    timerSpan.textContent = '0.0초';
    var comboSpan = document.createElement('span');
    comboSpan.className = 'lab-combo-pill';
    comboSpan.textContent = '콤보 0';
    var bestMap = loadJson(LS_MATCH_BEST, {});
    var bestSec = bestMap[labState.matchSource];
    var bestSpan = document.createElement('span');
    bestSpan.className = 'lab-best-pill';
    bestSpan.textContent = bestSec ? ('최고 ' + bestSec.toFixed(1) + '초') : '첫 도전';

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
      empty.textContent = '짝 맞추기를 시작하려면 최소 3개 이상의 저장된 항목이 필요합니다.';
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
    hint.textContent = '왼쪽 단어를 먼저 훑어보고, 시작하면 오른쪽 뜻이 나타납니다. 빠르게 짝지어 보세요!';
    card.appendChild(hint);

    // Start button floats in the vertical middle of the (still hidden) meaning column, so the left words stay readable.
    var startRow = document.createElement('div');
    startRow.style.cssText = 'position:absolute; top:0; bottom:0; right:0; left:calc(50% + 4px); display:flex; align-items:center; justify-content:center; pointer-events:none; z-index:2;';
    var startBtn = document.createElement('button');
    startBtn.type = 'button';
    startBtn.className = 'btn btn-primary';
    startBtn.style.cssText = 'pointer-events:auto; display:inline-flex; flex-direction:column; align-items:center; justify-content:center; gap:2px; min-width:132px; max-width:92%; padding:12px 18px; font-size:15px; font-weight:800; line-height:1.2; border-radius:12px; box-shadow:0 6px 18px rgba(15,23,42,0.22);';
    var startLabel = document.createElement('span');
    startLabel.textContent = '▶ 시작하기';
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
      pyToggleBtn.textContent = hidePinyin ? '👁️ 병음 보이기' : '🙈 병음 가리기';
      pyToggleBtn.addEventListener('click', function () {
        hidePinyin = !hidePinyin;
        saveJson(LS_MATCH_HIDE_PINYIN, hidePinyin);
        pyToggleBtn.classList.toggle('is-active', hidePinyin);
        pyToggleBtn.textContent = hidePinyin ? '👁️ 병음 보이기' : '🙈 병음 가리기';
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
        labState.matchElapsedEl.textContent = sec.toFixed(1) + '초';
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
        comboSpan.textContent = '콤보 ' + labState.matchCombo;
        if (labState.matchMatched < labState.matchTotal) sfx('tick');

        if (labState.matchMatched >= labState.matchTotal) {
          stop();
          var elapsed = Math.max(0.1, (Date.now() - (labState.matchStartMs || Date.now())) / 1000);
          timerSpan.textContent = elapsed.toFixed(1) + '초';
          var isNewBest = !bestSec || elapsed < bestSec;
          if (isNewBest) {
            bestMap[labState.matchSource] = elapsed;
            saveJson(LS_MATCH_BEST, bestMap);
            bestSpan.textContent = '최고 ' + elapsed.toFixed(1) + '초';
          }
          clearEl(resultHost);
          var done = document.createElement('div');
          done.className = 'lab-done-box';
          var title = document.createElement('div');
          title.className = 'lab-done-title';
          title.textContent = (isNewBest ? '🏆 신기록 달성! ' : '🎉 클리어! ') + elapsed.toFixed(1) + '초';
          var sub = document.createElement('div');
          sub.className = 'lab-done-sub';
          sub.textContent = '총 ' + labState.matchTotal + '쌍 완료 · 실수 ' + labState.matchMistakes + '회';
          var retryBtn = document.createElement('button');
          retryBtn.type = 'button';
          retryBtn.className = 'btn btn-primary';
          retryBtn.style.marginTop = '12px';
          retryBtn.textContent = '🔄 새 문제';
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
        comboSpan.textContent = '콤보 0';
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
      b.setAttribute('aria-label', '시작하면 뜻이 공개됩니다');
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
      hint.textContent = '왼쪽 원어와 오른쪽 한국어 뜻을 빠르게 짝지어 보세요!';
      ensureTimerStarted();
    }

    startBtn.addEventListener('click', startGame);
    document.addEventListener('keydown', onStartKey);

    var boardWrap = document.createElement('div');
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
    if (idx >= labState.scramblePool.length) {
      labState.scrambleIdx = labState.scramblePool.length;
      return;
    }
    labState.scrambleIdx = Math.max(0, idx);
    var item = labState.scramblePool[labState.scrambleIdx];
    var chips = splitSentenceToChips(item.text, item.lang);
    labState.scrambleTokens = shuffleArr(chips.map(function (c, i) { return { id: i, text: c }; }));
    labState.scramblePicked = [];
    labState.scrambleChecked = false;
    labState.scrambleCorrect = false;
  }

  function renderScrambleView() {
    var containerEl = labState.scrambleHost;
    var hostApi = labState.scrambleApi;
    if (!containerEl || !hostApi) return;
    clearEl(containerEl);

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card';

    if (labState.scramblePool.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = '문장 순서 맞추기를 하려면 2어절 이상의 표현 노트나 예문이 있는 단어를 저장해 주세요.';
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
      var doneTitle = document.createElement('div');
      doneTitle.className = 'lab-done-title';
      doneTitle.textContent = '🎉 문장 순서 세트 완료! (' + okSc + ' / ' + totalSc + ' · ' + scPct + '%)';
      var doneSub = document.createElement('div');
      doneSub.className = 'lab-done-sub';
      doneSub.textContent = '이번 세트 결과 요약';
      var retryBtn = document.createElement('button');
      retryBtn.type = 'button';
      retryBtn.className = 'btn btn-primary';
      retryBtn.style.marginTop = '12px';
      retryBtn.textContent = '🔄 새 문제';
      retryBtn.addEventListener('click', function () {
        renderScrambleInto(containerEl, hostApi, true);
      });
      doneBox.appendChild(doneTitle);
      doneBox.appendChild(doneSub);
      renderResultList(doneBox, scRows, hostApi);
      doneBox.appendChild(retryBtn);
      card.appendChild(doneBox);
      containerEl.appendChild(card);
      if (!labState.scrambleLogged) {
        labState.scrambleLogged = true;
        emitQuizLog(hostApi, {
          mode: 'scramble',
          source: 'sentences',
          total: totalSc,
          correct: okSc,
          score: scPct
        });
      }
      return;
    }

    var item = labState.scramblePool[labState.scrambleIdx];
    var expectedClean = splitSentenceToChips(item.text, item.lang).join('');

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var prog = document.createElement('span');
    prog.style.cssText = 'font-size:13px; font-weight:700; color:var(--muted);';
    prog.textContent = '문장 ' + (labState.scrambleIdx + 1) + ' / ' + labState.scramblePool.length + (item.show ? ' · ' + item.show : '');
    var hintBtn = document.createElement('button');
    hintBtn.type = 'button';
    hintBtn.className = 'btn btn-sm';
    hintBtn.textContent = '🔊 발음 힌트';
    hintBtn.addEventListener('click', function () {
      hostApi.speakText(item.text, item.lang);
    });
    head.appendChild(prog);
    head.appendChild(hintBtn);
    card.appendChild(head);

    var promptBox = document.createElement('div');
    promptBox.className = 'lab-scramble-prompt';
    promptBox.textContent = item.ko;
    card.appendChild(promptBox);

    var ansBox = document.createElement('div');
    ansBox.className = 'lab-answer-zone' + (labState.scrambleChecked ? (labState.scrambleCorrect ? ' is-correct' : ' is-wrong') : '');
    if (labState.scramblePicked.length === 0) {
      var ph = document.createElement('span');
      ph.className = 'lab-answer-ph';
      ph.textContent = '아래 조각을 순서대로 탭하여 문장을 완성하세요';
      ansBox.appendChild(ph);
    } else {
      labState.scramblePicked.forEach(function (tok, pos) {
        var chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'lab-chip is-picked';
        chip.textContent = tok.text;
        chip.disabled = labState.scrambleChecked && labState.scrambleCorrect;
        chip.addEventListener('click', function () {
          if (labState.scrambleChecked && labState.scrambleCorrect) return;
          labState.scramblePicked.splice(pos, 1);
          labState.scrambleChecked = false;
          renderScrambleView();
        });
        ansBox.appendChild(chip);
      });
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
      chip.disabled = used || (labState.scrambleChecked && labState.scrambleCorrect);
      chip.addEventListener('click', function () {
        labState.scramblePicked.push(tok);
        labState.scrambleChecked = false;
        renderScrambleView();
      });
      poolBox.appendChild(chip);
    });
    card.appendChild(poolBox);

    var actions = document.createElement('div');
    actions.className = 'lab-actions-row';

    var resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'btn btn-sm';
    resetBtn.textContent = '↺ 비우기';
    resetBtn.addEventListener('click', function () {
      labState.scramblePicked = [];
      labState.scrambleChecked = false;
      renderScrambleView();
    });
    actions.appendChild(resetBtn);

    var checkBtn = document.createElement('button');
    checkBtn.type = 'button';
    checkBtn.className = 'btn btn-sm btn-primary';
    checkBtn.textContent = '정답 확인';
    checkBtn.disabled = labState.scramblePicked.length < labState.scrambleTokens.length;
    checkBtn.addEventListener('click', function () {
      var userStr = labState.scramblePicked.map(function (p) { return p.text; }).join('');
      labState.scrambleChecked = true;
      labState.scrambleCorrect = userStr === expectedClean;
      labState.scrambleResults[labState.scrambleIdx] = labState.scrambleCorrect;
      recordWrongItem(item.kind, item.item, !labState.scrambleCorrect);
      sfx(labState.scrambleCorrect ? 'correct' : 'wrong');
      if (labState.scrambleCorrect && soundPref('scrambleReadAnswer')) hostApi.speakText(item.text, item.lang);
      renderScrambleView();
    });
    actions.appendChild(checkBtn);

    var nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn btn-sm';
    nextBtn.textContent = labState.scrambleIdx === labState.scramblePool.length - 1 ? '완료하기 ✓' : '다음 문장 →';
    nextBtn.addEventListener('click', function () {
      loadScrambleItem(labState.scrambleIdx + 1);
      renderScrambleView();
    });
    actions.appendChild(nextBtn);
    card.appendChild(actions);

    if (labState.scrambleChecked) {
      var fb = document.createElement('div');
      fb.className = 'lab-feedback ' + (labState.scrambleCorrect ? 'is-ok' : 'is-err');
      fb.textContent = labState.scrambleCorrect
        ? '정답입니다! 🎉  ' + item.text
        : '조금 달라요! 정답: ' + item.text;
      card.appendChild(fb);
    }

    containerEl.appendChild(card);
  }

  function renderScrambleInto(containerEl, hostApi, forceReset) {
    stop();
    labState.scrambleHost = containerEl;
    labState.scrambleApi = hostApi;
    if (forceReset || labState.scramblePool.length === 0) {
      labState.scrambleResults = {};
      labState.scrambleLogged = false;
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
    var streak = 0;
    var usedFreezes = 0;
    for (var off = 0; off < 90; off++) {
      var sd = new Date(today.getFullYear(), today.getMonth(), today.getDate() - off);
      var k = formatDayKey(sd);
      if (activeDayMap[k]) {
        streak++;
      } else if (off === 0) {
        continue;
      } else if (freezesLeft > 0) {
        freezesLeft--;
        usedFreezes++;
        streak++;
      } else {
        break;
      }
    }
    return { streak: streak, freezes: freezesLeft, usedFreezes: usedFreezes };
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
    var title = '💧 물방울';
    if (level >= 100) title = '🌟 수평선 너머';
    else if (level >= 50) title = '✨ 끝없는 바다';
    else if (level >= 30) title = '🧭 대양';
    else if (level >= 20) title = '🌌 심해';
    else if (level >= 15) title = '🌀 깊은바다';
    else if (level >= 10) title = '🌊 파도';
    else if (level >= 5) title = '🫧 잔물결';
    return {
      xp: xp,
      level: level,
      title: title,
      label: 'Lv.' + level + ' ' + title,
      nextLvXp: nextLvXp,
      progressPct: progressPct
    };
  }

  function renderStatsOverviewCard(root, hostApi) {
    var data = hostApi.getData();
    var vocab = data.vocab || [];
    var sents = data.sentences || [];
    var allItems = vocab.concat(sents);
    var totalAll = allItems.length;
    var masteredAll = allItems.filter(function (x) { return x.mastered; }).length;
    var pct = totalAll > 0 ? Math.round((masteredAll / totalAll) * 100) : 0;

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card';

    var h = document.createElement('div');
    h.className = 'lab-section-title';
    h.textContent = '📊 학습 통계 한눈에 보기';
    card.appendChild(h);

    var wv = computeWaveLevel(data);
    var wBox = document.createElement('div');
    wBox.className = 'wave-level-box';
    var wHead = document.createElement('div');
    wHead.className = 'wave-level-head';
    var wPill = document.createElement('span');
    wPill.className = 'wave-level-pill';
    wPill.textContent = wv.label;
    var wXp = document.createElement('span');
    wXp.className = 'wave-level-xp';
    wXp.textContent = wv.xp + ' / ' + wv.nextLvXp + ' XP';
    wHead.appendChild(wPill);
    wHead.appendChild(wXp);
    var wTrack = document.createElement('div');
    wTrack.className = 'mission-prog-track';
    wTrack.style.margin = '6px 0 0';
    var wFill = document.createElement('div');
    wFill.className = 'mission-prog-fill';
    wFill.style.width = wv.progressPct + '%';
    wTrack.appendChild(wFill);
    wBox.appendChild(wHead);
    wBox.appendChild(wTrack);
    card.appendChild(wBox);

    // 4-tile KPI grid
    var kpiGrid = document.createElement('div');
    kpiGrid.className = 'stats-kpi-grid';
    [
      { val: totalAll + '개', lbl: '전체 저장' },
      { val: pct + '%', lbl: '암기율 (' + masteredAll + ')' },
      { val: vocab.length + '개', lbl: '단어장' },
      { val: sents.length + '개', lbl: '표현 노트' }
    ].forEach(function (k) {
      var box = document.createElement('div');
      box.className = 'stats-kpi';
      var vEl = document.createElement('div');
      vEl.className = 'stats-kpi-val';
      vEl.textContent = k.val;
      var lEl = document.createElement('div');
      lEl.className = 'stats-kpi-lbl';
      lEl.textContent = k.lbl;
      box.appendChild(vEl);
      box.appendChild(lEl);
      kpiGrid.appendChild(box);
    });
    card.appendChild(kpiGrid);

    // 28-day activity wave (saves + quiz activity)
    var quizLog = Array.isArray(data.quizLog) ? data.quizLog : [];
    var saveByDay = {};
    allItems.forEach(function (it) {
      if (!it.savedAt) return;
      var dt = new Date(it.savedAt);
      if (isNaN(dt.getTime())) return;
      var key = formatDayKey(dt);
      saveByDay[key] = (saveByDay[key] || 0) + 1;
    });
    var quizSetsByDay = {};
    var quizQByDay = {};
    quizLog.forEach(function (q) {
      var k = q && q.day ? String(q.day) : '';
      if (!k && q && q.at) {
        var qd = new Date(q.at);
        if (!isNaN(qd.getTime())) k = formatDayKey(qd);
      }
      if (!k) return;
      quizSetsByDay[k] = (quizSetsByDay[k] || 0) + 1;
      quizQByDay[k] = (quizQByDay[k] || 0) + Math.max(1, Number(q.total) || 1);
    });

    var today = new Date();
    var activeDayMap = {};
    Object.keys(saveByDay).forEach(function (k) { if (saveByDay[k] > 0) activeDayMap[k] = true; });
    Object.keys(quizSetsByDay).forEach(function (k) { if (quizSetsByDay[k] > 0) activeDayMap[k] = true; });
    var cardDaysForStreak = computeCardsByDay(data);
    Object.keys(cardDaysForStreak).forEach(function (k) { if (cardDaysForStreak[k] > 0) activeDayMap[k] = true; });
    var stFreeze = computeStreakWithFreeze(activeDayMap);
    var streakDays = stFreeze.streak;

    // 물결 짙기 = 그날 저장한 단어·표현 + 푼 퀴즈 문제 + 복습한 카드 수 (6단계)
    var HM_STEPS = [1, 5, 15, 30, 50, 100];
    var HM_NAMES = ['활동 없음', '잔물결', '물결', '너울', '큰 물결', '파도', '큰 파도'];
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

    var hmTitle = document.createElement('div');
    hmTitle.className = 'stats-sub-title stats-hm-title';
    var hmTitleText = document.createElement('span');
    hmTitleText.textContent = '🌊 최근 28일 학습 물결';
    hmTitle.appendChild(hmTitleText);
    var hmHelpBtn = document.createElement('button');
    hmHelpBtn.type = 'button';
    hmHelpBtn.className = 'stats-help-btn';
    hmHelpBtn.textContent = '?';
    hmHelpBtn.setAttribute('aria-label', '학습 물결 설명');
    hmHelpBtn.setAttribute('aria-expanded', 'false');
    hmTitle.appendChild(hmHelpBtn);
    card.appendChild(hmTitle);

    // 설명 상자 (? 누르면 펼침 — 휴대폰은 마우스 올리기가 없어서 누르기로)
    var hmHelp = document.createElement('div');
    hmHelp.className = 'stats-hm-help is-hidden';
    var hmHelpP = document.createElement('div');
    hmHelpP.className = 'stats-hm-help-text';
    hmHelpP.textContent = '하루 동안 저장한 단어·표현, 푼 퀴즈 문제, 복습한 카드 수를 모두 더한 만큼 칸이 짙어집니다. 칸을 누르면(PC는 마우스를 올려도) 그날 기록이 보입니다.';
    hmHelp.appendChild(hmHelpP);
    var hmScale = document.createElement('div');
    hmScale.className = 'stats-hm-scale';
    var helpTitleLines = [];
    for (var li = 0; li <= HM_STEPS.length; li++) {
      var stepEl = document.createElement('span');
      stepEl.className = 'stats-hm-step';
      var sw = document.createElement('span');
      sw.className = 'hm-cell hm-swatch is-lvl-' + li;
      var tx = document.createElement('span');
      tx.textContent = HM_NAMES[li] + ' ' + hmRangeLabel(li);
      stepEl.appendChild(sw);
      stepEl.appendChild(tx);
      hmScale.appendChild(stepEl);
      helpTitleLines.push(HM_NAMES[li] + ': ' + hmRangeLabel(li));
    }
    hmHelp.appendChild(hmScale);
    card.appendChild(hmHelp);
    hmHelpBtn.title = '하루 저장 + 퀴즈 문제 + 카드 복습 수만큼 짙어집니다\n' + helpTitleLines.join(' · ');
    hmHelpBtn.addEventListener('click', function () {
      var open = hmHelp.classList.toggle('is-hidden') === false;
      hmHelpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      hmHelpBtn.classList.toggle('is-open', open);
    });

    var cardsByDay = computeCardsByDay(data);
    // 칸을 누르면 그날 기록을 아래 한 줄로 (휴대폰은 마우스 올리기 툴팁이 없어서)
    var hmDay = document.createElement('div');
    hmDay.className = 'stats-hm-day is-hidden';
    var hmGrid = document.createElement('div');
    hmGrid.className = 'stats-heatmap';
    var activeDays = 0;
    for (var offset = 27; offset >= 0; offset--) {
      var d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      var k = formatDayKey(d);
      var sCnt = saveByDay[k] || 0;
      var qSets = quizSetsByDay[k] || 0;
      var qCnt = quizQByDay[k] || 0;
      var cCnt = cardsByDay[k] || 0;
      var totalAct = sCnt + qCnt + cCnt;
      if (totalAct > 0) activeDays++;
      var lvl = hmLevel(totalAct);
      var cell = document.createElement('div');
      cell.className = 'hm-cell is-lvl-' + lvl + (offset === 0 ? ' is-today' : '');
      cell.title = (offset === 0 ? '오늘 ' : '') + (totalAct > 0
        ? (k + ': ' + HM_NAMES[lvl] + ' · 저장 ' + sCnt + ' + 퀴즈 ' + qCnt + '문제(' + qSets + '세트) + 카드 ' + cCnt + '장 = ' + totalAct)
        : (k + ': 활동 없음'));
      cell.addEventListener('click', (function (txt, el) {
        return function () {
          hmDay.textContent = txt;
          hmDay.classList.remove('is-hidden');
          Array.prototype.forEach.call(hmGrid.children, function (c) { c.classList.toggle('is-picked', c === el); });
        };
      })(cell.title, cell));
      hmGrid.appendChild(cell);
    }
    card.appendChild(hmGrid);
    card.appendChild(hmDay);

    var hmFoot = document.createElement('div');
    hmFoot.className = 'stats-hm-foot';
    hmFoot.textContent = '최근 4주 중 ' + activeDays + '일 학습 물결 · 연속 🌊 ' + streakDays + '일 (🧊 보호권 ' + stFreeze.freezes + '개)';
    card.appendChild(hmFoot);

    // Language breakdown pills
    var langMap = {};
    allItems.forEach(function (it) {
      var lk = it.lang || 'other';
      langMap[lk] = (langMap[lk] || 0) + 1;
    });
    var langEntries = Object.keys(langMap).map(function (k) {
      return { key: k, count: langMap[k] };
    }).sort(function (a, b) { return b.count - a.count; });

    if (langEntries.length > 0) {
      var langTitle = document.createElement('div');
      langTitle.className = 'stats-sub-title';
      langTitle.textContent = '언어별 분포';
      card.appendChild(langTitle);

      var langRow = document.createElement('div');
      langRow.className = 'stats-lang-row';
      langEntries.forEach(function (le) {
        var pill = document.createElement('span');
        pill.className = 'stats-lang-pill';
        pill.textContent = (LANG_NAMES[le.key] || le.key) + ' ' + le.count;
        langRow.appendChild(pill);
      });
      card.appendChild(langRow);
    }

    // Top 5 shows mastery bars
    var showMap = {};
    allItems.forEach(function (it) {
      var key = it.showTitle || '작품 미지정';
      if (!showMap[key]) showMap[key] = { total: 0, done: 0 };
      showMap[key].total++;
      if (it.mastered) showMap[key].done++;
    });

    var topShows = Object.keys(showMap).map(function (k) {
      return { name: k, total: showMap[k].total, done: showMap[k].done };
    }).sort(function (a, b) { return b.total - a.total; }).slice(0, 5);

    if (topShows.length > 0) {
      var showTitle = document.createElement('div');
      showTitle.className = 'stats-sub-title';
      showTitle.textContent = '작품별 암기율 TOP 5';
      card.appendChild(showTitle);

      var bars = document.createElement('div');
      bars.className = 'lab-show-bars';
      topShows.forEach(function (sh) {
        var row = document.createElement('div');
        row.className = 'lab-show-row';
        var labelRow = document.createElement('div');
        labelRow.className = 'lab-show-labels';
        var leftName = document.createElement('span');
        leftName.style.cssText = 'display:inline-flex; align-items:center; gap:6px; min-width:0; flex-wrap:wrap;';
        var nEl = document.createElement('span');
        nEl.textContent = sh.name;
        leftName.appendChild(nEl);
        var spct = Math.round((sh.done / sh.total) * 100);
        var isConquered = (sh.total >= 5 && spct >= 90) || (sh.total >= 3 && spct === 100);
        if (isConquered) {
          var cq = document.createElement('span');
          cq.className = 'show-conquest-badge';
          cq.textContent = '🏆 정복 완료';
          leftName.appendChild(cq);
        }
        var cEl = document.createElement('span');
        cEl.textContent = sh.done + '/' + sh.total + ' (' + spct + '%)';
        labelRow.appendChild(leftName);
        labelRow.appendChild(cEl);

        var track = document.createElement('div');
        track.className = 'lab-bar-track';
        var fill = document.createElement('div');
        fill.className = 'lab-bar-fill' + (isConquered ? ' is-conquered' : '');
        fill.style.width = spct + '%';
        track.appendChild(fill);

        row.appendChild(labelRow);
        row.appendChild(track);
        bars.appendChild(row);
      });
      card.appendChild(bars);
    }

    root.appendChild(card);
  }

  async function runAiAnalysis() {
    if (labState.reportLoading || !labState.statsApi) return;
    var data = labState.statsApi.getData();
    var vocab = data.vocab || [];
    var sents = data.sentences || [];
    if (vocab.length + sents.length < 5) {
      labState.reportError = '단어나 표현 노트를 5개 이상 저장하면 AI 학습 리포트를 생성할 수 있습니다.';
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
      if (!parsed || typeof parsed !== 'object') throw new Error('AI 응답 JSON 형식을 해석하지 못했습니다.');
      parsed.generatedAt = new Date().toLocaleString('ko-KR');
      saveJson(LS_AI_REPORT, parsed);
    } catch (err) {
      labState.reportError = (err && err.message) || 'AI 리포트 생성 실패';
    } finally {
      labState.reportLoading = false;
      renderStatsInto(labState.statsHost, labState.statsApi);
    }
  }

  var QUIZ_MODE_META = [
    { key: 'mc', label: '📝 4지선다' },
    { key: 'speed', label: '⚡ 스피드' },
    { key: 'dictation', label: '⌨️ 받아쓰기', retired: true }, // 없어진 모드 — 예전 기록 이름 표시용으로만 남기고 모드별 기록에는 안 보임
    { key: 'speak', label: '🎙️ 말하기' },
    { key: 'match', label: '🃏 짝 맞추기' },
    { key: 'scramble', label: '🧩 문장 순서' },
    { key: 'rain', label: '🌧️ 단어 비' },
    { key: 'ai', label: '✨ AI 심화' }
  ];

  function getQuizModeLabel(mode) {
    for (var i = 0; i < QUIZ_MODE_META.length; i++) {
      if (QUIZ_MODE_META[i].key === mode) return QUIZ_MODE_META[i].label;
    }
    return mode || '퀴즈';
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

    var today = new Date();
    var streakDays = 0;
    for (var off = 0; off < 90; off++) {
      var sd = new Date(today.getFullYear(), today.getMonth(), today.getDate() - off);
      if (activeDayMap[formatDayKey(sd)]) streakDays++;
      else if (off > 0) break;
    }

    var avgScore = quizLog.length > 0 ? Math.round(scoreSum / quizLog.length) : 0;

    var card = document.createElement('div');
    card.className = 'lab-card is-speak-card';

    var h = document.createElement('div');
    h.className = 'lab-section-title';
    h.textContent = '🎯 퀴즈 학습 성과';
    card.appendChild(h);

    var kpiGrid = document.createElement('div');
    kpiGrid.className = 'stats-kpi-grid';
    [
      { val: todayQ + '문제', lbl: '오늘 (' + todaySets + '세트)' },
      { val: quizLog.length + '세트', lbl: '누적 ' + totalQ + '문제' },
      { val: quizLog.length > 0 ? (avgScore + '%') : '-', lbl: '평균 점수' },
      { val: '🌊 ' + streakDays + '일', lbl: '연속 물결' }
    ].forEach(function (k) {
      var box = document.createElement('div');
      box.className = 'stats-kpi';
      var vEl = document.createElement('div');
      vEl.className = 'stats-kpi-val';
      vEl.textContent = k.val;
      var lEl = document.createElement('div');
      lEl.className = 'stats-kpi-lbl';
      lEl.textContent = k.lbl;
      box.appendChild(vEl);
      box.appendChild(lEl);
      kpiGrid.appendChild(box);
    });
    card.appendChild(kpiGrid);

    if (quizLog.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = '아직 완료한 퀴즈 기록이 없습니다. ✏️ 퀴즈 탭에서 첫 세트를 완료하면 학습 물결이 채워집니다!';
      card.appendChild(empty);
      root.appendChild(card);
      return;
    }

    var mTitle = document.createElement('div');
    mTitle.className = 'stats-sub-title';
    mTitle.textContent = '모드별 풀이 기록';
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
      lbl.textContent = meta.label;
      var val = document.createElement('div');
      val.className = 'quiz-mode-stat-val';
      if (!st) {
        val.textContent = '0회';
      } else {
        var mAvg = Math.round(st.scoreSum / st.count);
        val.textContent = st.count + '회 · 평균 ' + mAvg + '%' + (st.bestPts ? (' (최고 ' + st.bestPts + '점)') : '') +
          (st.bestSec !== null ? (' (최고 ' + st.bestSec.toFixed(1) + '초)') : '');
      }
      item.appendChild(lbl);
      item.appendChild(val);
      mGrid.appendChild(item);
    });
    card.appendChild(mGrid);

    var rTitle = document.createElement('div');
    rTitle.className = 'stats-sub-title';
    rTitle.textContent = '최근 퀴즈 기록 (최대 10건)';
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
      modeEl.textContent = getQuizModeLabel(q.mode);
      var srcEl = document.createElement('span');
      srcEl.className = 'quiz-log-src';
      srcEl.textContent = q.source === 'sentences' ? '표현 노트' : '단어장';
      left.appendChild(modeEl);
      left.appendChild(srcEl);

      var right = document.createElement('div');
      right.className = 'quiz-log-right';
      var resEl = document.createElement('span');
      resEl.className = 'quiz-log-score';
      if (q.mode === 'match' && typeof q.sec === 'number' && q.sec > 0) {
        resEl.textContent = q.sec.toFixed(1) + '초 · ' + (q.score || 0) + '%';
      } else if (q.mode === 'speak') {
        resEl.textContent = '평균 ' + (q.score || 0) + '% (' + (q.correct || 0) + '/' + (q.total || 0) + ')';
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

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var title = document.createElement('div');
    title.className = 'lab-section-title';
    title.style.marginBottom = '0';
    title.textContent = '✨ AI 학습 성향 · 약점 리포트';
    head.appendChild(title);

    if (!hostApi.hasGeminiKey()) {
      card.appendChild(head);
      var noKey = document.createElement('div');
      noKey.className = 'lab-hint';
      noKey.style.marginTop = '10px';
      noKey.textContent = '개인 Gemini API 키를 등록하면 저장한 단어·표현 노트를 바탕으로 내 관심사, 부족한 어휘, 맞춤 추천 단어를 분석해 드립니다.';
      var goSet = document.createElement('a');
      goSet.className = 'btn btn-sm btn-primary';
      goSet.style.marginTop = '10px';
      goSet.href = './settings.html#ai';
      goSet.textContent = '⚙️ AI 키 설정하러 가기';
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
    genBtn.textContent = labState.reportLoading ? '✨ 분석 중...' : (cached ? '🔄 새로 분석' : '✨ AI 학습 분석');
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
        hint.textContent = '위 버튼을 누르면 지금까지 저장한 단어와 표현 노트를 Gemini가 분석합니다. (결과는 기기에 캐싱됩니다)';
        card.appendChild(hint);
      }
      root.appendChild(card);
      return;
    }

    if (cached.generatedAt) {
      var ts = document.createElement('div');
      ts.style.cssText = 'font-size:11.5px; color:var(--muted); margin-top:4px;';
      ts.textContent = '마지막 분석: ' + cached.generatedAt;
      card.appendChild(ts);
    }

    [
      { label: '🎯 내 관심사 · 어휘 성향', text: cached.interestSummary },
      { label: '🧩 부족한 어휘 · 집중 포인트', text: cached.weaknessSummary },
      { label: '💡 추천 학습 전략', text: cached.studyTip }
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
      recHead.textContent = '📚 맞춤 보충 추천 단어 (1클릭 저장)';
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
        rLine.textContent = (rw.reason || '') + (rw.example ? ' · 예: ' + rw.example : '');
        info.appendChild(wLine);
        info.appendChild(rLine);

        var btns = document.createElement('div');
        btns.className = 'lab-rec-btns';
        var spk = document.createElement('button');
        spk.type = 'button';
        spk.className = 'btn btn-sm';
        spk.textContent = '🔊';
        spk.title = '발음 듣기';
        spk.addEventListener('click', function () { hostApi.speakText(rw.word, rw.lang || 'en'); });

        var saveBtn = document.createElement('button');
        saveBtn.type = 'button';
        var already = existingSet.has(String(rw.word).toLowerCase());
        saveBtn.className = 'btn btn-sm ' + (already ? '' : 'btn-primary');
        saveBtn.textContent = already ? '저장됨 ✓' : '+ 저장';
        saveBtn.disabled = already;
        saveBtn.addEventListener('click', async function () {
          saveBtn.disabled = true;
          saveBtn.textContent = '저장 중...';
          var ok = await hostApi.addRecommendedWord(rw);
          if (ok) {
            existingSet.add(String(rw.word).toLowerCase());
            saveBtn.className = 'btn btn-sm';
            saveBtn.textContent = '저장됨 ✓';
          } else {
            saveBtn.disabled = false;
            saveBtn.textContent = '+ 저장';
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

    var today = new Date();
    var streakDays = 0;
    for (var off = 0; off < 90; off++) {
      var sd = new Date(today.getFullYear(), today.getMonth(), today.getDate() - off);
      if (activeDays[formatDayKey(sd)]) streakDays++;
      else if (off > 0) break;
    }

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
        label: '📖 오늘 단어·표현 3개 저장',
        cur: Math.min(m.todaySaves, 3),
        goal: 3,
        done: m.todaySaves >= 3
      },
      {
        label: '✏️ 오늘 퀴즈 1세트 완료',
        cur: Math.min(m.todayQuizSets, 1),
        goal: 1,
        done: m.todayQuizSets >= 1
      },
      {
        label: '🎙️ 말하기 도전 또는 오늘 10문제 풀기',
        cur: (m.todaySpeak > 0 || m.todayQuizQ >= 10) ? 1 : 0,
        goal: 1,
        done: m.todaySpeak > 0 || m.todayQuizQ >= 10
      }
    ];
    var doneCount = missions.filter(function (x) { return x.done; }).length;

    var card = document.createElement('div');
    card.className = 'lab-card';

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var title = document.createElement('div');
    title.className = 'lab-section-title';
    title.style.marginBottom = '0';
    title.textContent = '🎯 오늘의 학습 미션 (' + doneCount + '/3)';

    if (global.OttSubRanking && typeof global.OttSubRanking.shareStudyCard === 'function') {
      var shareBtn = document.createElement('button');
      shareBtn.type = 'button';
      shareBtn.className = 'btn btn-ai btn-sm';
      shareBtn.textContent = '📸 오공완 카드';
      shareBtn.addEventListener('click', async function () {
        shareBtn.disabled = true;
        shareBtn.textContent = '생성 중...';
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
            nickname: prof.nickname || 'OttSub 학습자',
            levelLabel: lvObj.label,
            rankLabel: doneCount === 3 ? '🎉 오늘의 학습 미션 3/3 올클리어!' : '',
            todaySaves: m.todaySaves,
            todayQuizQ: m.todayQuizQ,
            streakDays: m.streakDays
          });
          shareBtn.textContent = (res && res.ok)
            ? (res.mode === 'share' ? '공유 완료 ✓' : '복사·저장됨 ✓')
            : '📸 오공완 카드';
          setTimeout(function () { shareBtn.textContent = '📸 오공완 카드'; }, 2200);
        } catch (_) {
          shareBtn.textContent = '📸 오공완 카드';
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
      left.textContent = (ms.done ? '✅ ' : '⬜ ') + ms.label;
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
      banner.textContent = '🎉 오늘의 미션 올클리어! 오공완 카드를 공유해 보세요.';
      card.appendChild(banner);
    }

    root.appendChild(card);
  }

  function renderBadgesCard(root, hostApi) {
    var m = computeMotivationMetrics(hostApi.getData());
    var badges = [
      { ico: '🌱', name: '첫 걸음', desc: '단어·표현 1개 저장', unlocked: m.totalSaved >= 1 },
      { ico: '📚', name: '어휘 수집가', desc: '단어·표현 50개 저장', unlocked: m.totalSaved >= 50 },
      { ico: '👑', name: '어휘 마스터', desc: '단어·표현 200개 저장', unlocked: m.totalSaved >= 200 },
      { ico: '🌊', name: '3일 물결', desc: '연속 3일 학습 달성', unlocked: m.streakDays >= 3 },
      { ico: '🏄', name: '7일 물결', desc: '연속 7일 학습 달성', unlocked: m.streakDays >= 7 },
      { ico: '💯', name: '퍼펙트', desc: '퀴즈 세트 100% 달성', unlocked: m.hasPerfect },
      { ico: '🎙️', name: '말하기 도전자', desc: '말하기 퀴즈 1세트 완료', unlocked: m.hasSpeakDone },
      { ico: '🎬', name: '작품 정복자', desc: '작품 암기율 90% 달성', unlocked: m.conqueredShows >= 1 }
    ];
    var earned = badges.filter(function (b) { return b.unlocked; }).length;

    var card = document.createElement('div');
    card.className = 'lab-card';

    var h = document.createElement('div');
    h.className = 'lab-section-title';
    h.textContent = '🏅 학습 배지 컬렉션 (' + earned + ' / ' + badges.length + ')';
    card.appendChild(h);

    var grid = document.createElement('div');
    grid.className = 'badge-grid';
    badges.forEach(function (b) {
      var tile = document.createElement('div');
      tile.className = 'badge-tile' + (b.unlocked ? ' is-earned' : ' is-locked');
      var ico = document.createElement('div');
      ico.className = 'badge-ico';
      ico.textContent = b.ico;
      var name = document.createElement('div');
      name.className = 'badge-name';
      name.textContent = b.name;
      var desc = document.createElement('div');
      desc.className = 'badge-desc';
      desc.textContent = b.desc;
      tile.appendChild(ico);
      tile.appendChild(name);
      tile.appendChild(desc);
      grid.appendChild(tile);
    });
    card.appendChild(grid);

    root.appendChild(card);
  }

  function renderStatsInto(containerEl, hostApi) {
    if (!containerEl || !hostApi) return;
    labState.statsHost = containerEl;
    labState.statsApi = hostApi;
    clearEl(containerEl);
    renderDailyMissionsCard(containerEl, hostApi);
    renderStatsOverviewCard(containerEl, hostApi);
    renderQuizStatsCard(containerEl, hostApi);
    renderBadgesCard(containerEl, hostApi);
    renderAiReportCard(containerEl, hostApi);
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
    card.className = 'lab-card is-speak-card';

    var deck = labState.speakDeck || [];
    var isSent = labState.speakSource === 'sentences';
    if (deck.length === 0) {
      var empty = document.createElement('div');
      empty.className = 'empty-box';
      empty.textContent = '말하기 퀴즈를 시작할 항목(원문+뜻)이 부족합니다.';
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
          badge: hasSc ? (sc + '%') : '미시도',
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
      sDoneTitle.textContent = '🎉 말하기 세트 완료!';
      var sDoneSub = document.createElement('div');
      sDoneSub.className = 'lab-done-sub';
      sDoneSub.textContent = '시도 ' + attempted + '/' + deck.length + '문제 · 평균 일치도 ' + avgScore + '% · 우수(85%↑) ' + perfectCnt + '개';
      var sRetryBtn = document.createElement('button');
      sRetryBtn.type = 'button';
      sRetryBtn.className = 'btn btn-primary';
      sRetryBtn.style.marginTop = '12px';
      sRetryBtn.textContent = '🔄 새 문제';
      sRetryBtn.addEventListener('click', function () {
        renderSpeakQuizInto(containerEl, hostApi, labState.speakSource);
      });
      sDoneBox.appendChild(sDoneTitle);
      sDoneBox.appendChild(sDoneSub);
      renderResultList(sDoneBox, spRows, hostApi);
      sDoneBox.appendChild(sRetryBtn);
      card.appendChild(sDoneBox);
      containerEl.appendChild(card);
      if (!labState.speakLogged) {
        labState.speakLogged = true;
        emitQuizLog(hostApi, {
          mode: 'speak',
          source: labState.speakSource,
          total: deck.length,
          correct: attempted,
          score: avgScore
        });
      }
      return;
    }
    var item = deck[labState.speakIdx];
    var hasExample = !isSent && Boolean(item.sentenceZh && String(item.sentenceZh).trim());
    var useEx = hasExample && labState.speakUseExample;
    var targetText = useEx ? String(item.sentenceZh).trim() : (isSent ? item.sentence : item.word);
    var meaningText = useEx
      ? ((item.sentenceKo && String(item.sentenceKo).trim()) ? String(item.sentenceKo).trim() : ((item.korean || '') + ' (예문)'))
      : (isSent ? item.translation : item.korean);

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var prog = document.createElement('span');
    prog.style.cssText = 'font-size:13px; font-weight:700; color:var(--muted);';
    prog.textContent = '말하기 ' + (labState.speakIdx + 1) + ' / ' + deck.length + (item.showTitle ? ' · ' + item.showTitle : '');
    var maskBtn = document.createElement('button');
    maskBtn.type = 'button';
    maskBtn.className = 'btn btn-sm';
    maskBtn.textContent = labState.speakHideOrig ? '👁️ 원문 보기' : '🙈 원문 가리기';
    maskBtn.addEventListener('click', function () {
      labState.speakHideOrig = !labState.speakHideOrig;
      renderSpeakQuizView(false);
    });
    head.appendChild(prog);
    head.appendChild(maskBtn);
    card.appendChild(head);

    var qPrompt = document.createElement('div');
    qPrompt.className = 'quiz-q';
    qPrompt.style.marginTop = '12px';
    qPrompt.textContent = meaningText || '(뜻 미입력)';
    card.appendChild(qPrompt);

    if (!labState.speakHideOrig) {
      var origBox = document.createElement('div');
      origBox.style.cssText = 'margin:-4px 0 10px; text-align:center;';
      var origMain = document.createElement('div');
      origMain.style.cssText = 'font-size:19px; font-weight:800; line-height:1.4; word-break:break-word; color:var(--text);';
      origMain.textContent = targetText;
      origBox.appendChild(origMain);
      if (item.pinyin && !useEx) {
        var pyEl = document.createElement('div');
        pyEl.style.cssText = 'font-size:13px; font-weight:600; color:var(--cobalt); margin-top:2px;';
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
    listenBtn.textContent = '🔊 원어 발음 듣기';
    listenBtn.addEventListener('click', function () {
      hostApi.speakText(targetText, item.lang);
    });
    subRow.appendChild(listenBtn);
    if (hasExample) {
      var exBtn = document.createElement('button');
      exBtn.type = 'button';
      exBtn.className = 'btn btn-sm';
      exBtn.textContent = useEx ? '🔤 단어로 돌아가기' : '📖 예문으로 말하기';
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
    prevBtn.textContent = '← 이전';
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
    nextBtn.textContent = labState.speakIdx === deck.length - 1 ? '완료하기 ✓' : '다음 문제 →';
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
    labState.speakLogged = false;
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
  var LS_RAIN_SCALE = 'ottsub_rain_scale_v1'; // 단어 비 글씨 배율 (기기별, 0.8 ~ 1.8)
  var LS_RAIN_HIDE_PINYIN = 'ottsub_rain_hide_pinyin'; // 단어 비 보기에서 병음 가리기 (기기별)
  var RAIN_SCALE_MIN = 0.8;
  var RAIN_SCALE_MAX = 1.8;
  var rainCleanup = null;

  function loadRainScale() {
    var v = Number(loadJson(LS_RAIN_SCALE, 1));
    if (!isFinite(v)) v = 1;
    return Math.max(RAIN_SCALE_MIN, Math.min(RAIN_SCALE_MAX, Math.round(v * 10) / 10));
  }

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
    titleEl.textContent = src === 'sentences' ? '🌧️ 표현 비' : '🌧️ 단어 비';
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
    bestPill.textContent = bestPts ? ('최고 ' + bestPts + '점') : '첫 도전';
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
      empty.textContent = '단어 비를 하려면 뜻이 있는 항목이 4개 이상 필요합니다.';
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
    hint.textContent = '떨어지는 뜻이 바다에 닿기 전에 맞는 ' + (src === 'sentences' ? '표현' : '단어') + '를 고르세요.' +
      (canUseKeyboard ? ' 키보드 1~4로도 고를 수 있어요.' : '') + ' 틀리거나 놓치면 💧 하나가 줄어요.';
    card.appendChild(hint);

    // 글씨 크기 (시작 전·게임 중 모두 바꿀 수 있고 기기에 기억됨)
    var rainScale = loadRainScale();
    var tools = document.createElement('div');
    tools.className = 'rain-tools';
    var toolsLbl = document.createElement('span');
    toolsLbl.textContent = '글씨 크기';
    var decBtn = document.createElement('button');
    decBtn.type = 'button';
    decBtn.className = 'btn btn-sm';
    decBtn.textContent = '가-';
    decBtn.title = '글씨 작게';
    var scaleVal = document.createElement('span');
    scaleVal.className = 'rain-tools-val';
    var incBtn = document.createElement('button');
    incBtn.type = 'button';
    incBtn.className = 'btn btn-sm';
    incBtn.textContent = '가+';
    incBtn.title = '글씨 크게';
    function applyRainScale(next, save) {
      rainScale = Math.max(RAIN_SCALE_MIN, Math.min(RAIN_SCALE_MAX, Math.round(next * 10) / 10));
      card.style.setProperty('--rain-scale', String(rainScale));
      scaleVal.textContent = Math.round(rainScale * 100) + '%';
      decBtn.disabled = rainScale <= RAIN_SCALE_MIN;
      incBtn.disabled = rainScale >= RAIN_SCALE_MAX;
      if (save) saveJson(LS_RAIN_SCALE, rainScale);
    }
    // 누른 뒤 포커스를 풀어 Space(시작)·숫자 키가 버튼에 먹히지 않게
    decBtn.addEventListener('click', function () { applyRainScale(rainScale - 0.1, true); decBtn.blur(); });
    incBtn.addEventListener('click', function () { applyRainScale(rainScale + 0.1, true); incBtn.blur(); });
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
        pyBtn.textContent = hidePy ? '👁️ 병음 보이기' : '🙈 병음 가리기';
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
    tools.appendChild(toolsLbl);
    tools.appendChild(decBtn);
    tools.appendChild(scaleVal);
    tools.appendChild(incBtn);
    card.appendChild(tools);
    applyRainScale(rainScale, false);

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
    startLabel.textContent = '▶ 시작하기';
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
      livesPill.title = '남은 기회 ' + g.lives + '개';
      scorePill.textContent = g.points + '점';
      comboPill.textContent = '콤보 ' + g.combo;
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
      drop.style.left = (4 + Math.random() * 30) + '%';
      field.appendChild(drop);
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
        bestPill.textContent = '최고 ' + g.points + '점';
      }
      var done = document.createElement('div');
      done.className = 'lab-done-box';
      var title = document.createElement('div');
      title.className = 'lab-done-title';
      title.textContent = (isNewBest ? '🏆 신기록! ' : '🌊 비가 그쳤어요 · ') + g.points + '점';
      var sub = document.createElement('div');
      sub.className = 'lab-done-sub';
      sub.textContent = g.answered + '개 중 ' + g.correct + '개 맞힘 · 최대 콤보 ' + g.maxCombo +
        ' · Lv ' + (Math.floor(g.correct / 5) + 1) + '까지';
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
      retryBtn.textContent = '🔄 새 문제';
      retryBtn.addEventListener('click', function () { renderRainInto(containerEl, hostApi, src); });
      done.appendChild(retryBtn);
      resultHost.appendChild(done);
      g.seen.forEach(function (r) { recordWrongItem(src, r.it, r.wrong); });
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
    renderSpeakQuizInto: renderSpeakQuizInto,
    renderStatsInto: renderStatsInto,
    computeWaveLevel: computeWaveLevel,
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
    stop: stop
  };
})(window);
