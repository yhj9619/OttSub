/*
 * OttSub Gemini 채팅 공용 규칙 (PC 확장 ↔ Pages 공용 — 두 저장소에 같은 파일로 유지)
 * globalThis.OttSubChatCore — 저장소 접근 · 네트워크 없는 순수 함수만.
 *  - 확장: background.js가 importScripts로 불러 chrome.storage의 단어장으로 호출
 *  - Pages: assets/js/study-chat.js가 페이지 데이터(state.vocab 등)로 호출하고 Gemini는 직접 부름
 * 대화 규칙(연습 · 수준 · 단어장 맥락)을 고칠 때는 이 파일만 고치면 두 곳이 같이 바뀐다.
 */
(function (root) {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var errT = function (s) { var I = globalThis.OttSubI18n; return I && I.err ? I.err(s) : s; }; // background 등에서 온 한국어 원문 오류 글 번역
  var N_ = function (s) { return s; };

  var POOL_MAX = 40;
  var MAX_TURNS = 16;
  var WAIT_LIMIT_MS = 60000; // 채팅 한 번에 기다리는 최대 시간 (다시 받기 포함)
  var MAX_CHARS = 4000;
  var VOCAB_MAX_WORDS = 1000;
  var VOCAB_MAX_SENTS = 40;
  var VOCAB_MAX_CHARS = 42000;
  var POOL_SCOPES = ['all', 'weak', 'recent', 'learning'];
  var LANG_NAMES = { zh: 'Chinese (Mandarin)', ja: 'Japanese', en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', ar: 'Arabic', ms: 'Indonesian/Malay', vi: 'Vietnamese', th: 'Thai', ru: 'Russian', it: 'Italian', ko: 'Korean' };
  var LEVEL_GUIDE = {
    A1: 'beginner — only very common words and very short simple sentences (mostly present tense); give the Korean meaning for every foreign line and explain everything in Korean.',
    A2: 'elementary — short, simple everyday sentences; give the Korean meaning for each foreign line; explain grammar simply in Korean.',
    B1: 'intermediate — natural everyday conversation with common past/future forms and connectors; give the Korean meaning only for harder lines.',
    B2: 'upper-intermediate — natural native speed with common idioms and drama expressions; Korean only for difficult expressions.',
    C1: 'advanced — fully natural speech including slang, nuance and cultural references; minimal Korean, explain only subtle nuances.',
    C2: 'near-native — talk as with a native speaker; focus on nuance, register and very idiomatic expressions.'
  };

  function langBase(v) {
    var b = String(v || '').toLowerCase().split(/[-_]/)[0];
    if (b === 'in' || b === 'id' || b === 'zsm') return 'ms';
    if (b === 'cmn' || b === 'yue') return 'zh';
    return b;
  }

  function vocabText(v) {
    if (Array.isArray(v)) return v.map(function (x) { return String(x || '').trim(); }).filter(Boolean).join(', ');
    return String(v || '').trim();
  }

  function cleanPool(pool) {
    if (!Array.isArray(pool)) return [];
    var s = function (v, n) { return String(v == null ? '' : v).replace(/\s*\n\s*/g, ' ').trim().slice(0, n); };
    return pool
      .filter(function (x) { return x && typeof x === 'object' && s(x.word, 200); })
      .slice(0, POOL_MAX)
      .map(function (x) {
        return {
          kind: x.kind === 'sentences' ? 'sentences' : 'vocab',
          id: s(x.id, 64),
          word: s(x.word, x.kind === 'sentences' ? 200 : 60),
          pinyin: s(x.pinyin, 80),
          ko: s(x.ko, 120),
          show: s(x.show, 60)
        };
      });
  }

  // 'quiz'는 예전 🎯 퀴즈 대화(질의 내역에서 이어 열 때)용 — 지금 탭은 ✍️ 작문 'write'
  function practiceMode(msg) {
    return msg && (msg.mode === 'talk' || msg.mode === 'write' || msg.mode === 'quiz') ? msg.mode : '';
  }

  // 📒 내 단어장 참고: 저장한 단어 · 문장 중 이 질문에 쓸 만한 것을 점수로 골라 시스템 지시에 붙일 글을 만든다.
  // 질문에 나온 단어 100 · 뜻 40 · 같은 작품 30 · 자주 틀림 25 · 같은 언어 10 (다른 언어는 제외)
  function vocabContext(vocab, sents, msg, lastUserText) {
    vocab = Array.isArray(vocab) ? vocab : [];
    sents = Array.isArray(sents) ? sents : [];
    if (!vocab.length && !sents.length) return { text: '', words: 0, sentences: 0 };
    var ctx = msg && msg.context && typeof msg.context === 'object' ? msg.context : {};
    var q = String(lastUserText || '').toLowerCase();
    var show = String(ctx.show || '').toLowerCase();
    var lang = langBase(ctx.lang);
    var weak = new Set((Array.isArray(msg && msg.weakIds) ? msg.weakIds : []).map(String));
    var mode = practiceMode(msg);
    // 연습 모드인데 언어를 모르면 외우는 중인 단어가 가장 많은 언어 하나로 — 여러 언어가 섞이지 않게
    if (mode && !lang) {
      var cnt = new Map();
      vocab.concat(sents).forEach(function (it) {
        var l = langBase(it && it.lang);
        if (l && !it.mastered) cnt.set(l, (cnt.get(l) || 0) + 1);
      });
      lang = Array.from(cnt.entries()).sort(function (x, y) { return y[1] - x[1]; }).map(function (x) { return x[0]; })[0] || '';
    }
    var focus = msg && (msg.focus === 'weak' || msg.focus === 'show') ? msg.focus : '';
    var inFocus = function (it) {
      if (focus === 'weak') return it.id != null && weak.has(String(it.id));
      if (focus === 'show') {
        var st = String(it.showTitle || '').toLowerCase().trim();
        return Boolean(show && st && (show.indexOf(st) >= 0 || st.indexOf(show) >= 0));
      }
      return true;
    };
    var focusHits = focus ? vocab.concat(sents).filter(inFocus).length : 0;
    var useFocus = focus && focusHits > 0;
    var now = Date.now();
    var oneLine = function (v) { return String(v == null ? '' : v).replace(/\s*\n\s*/g, ' ').replace(/\|/g, '/').trim(); };
    var score = function (item, main, meaningText) {
      var sc = 0;
      var m = String(main || '').toLowerCase().trim();
      var inQ = Boolean(m && q.indexOf(m) >= 0);
      if (inQ) sc += 100;
      String(meaningText || '').split(/[,;/·]/).map(function (x) { return x.replace(/\([^)]*\)/g, '').trim(); }).forEach(function (k) {
        if (k.length >= 2 && q.indexOf(k.toLowerCase()) >= 0) sc += 40;
      });
      var st = String(item.showTitle || '').toLowerCase().trim();
      if (show && st && (show.indexOf(st) >= 0 || st.indexOf(show) >= 0)) sc += 30;
      if (item.id != null && weak.has(String(item.id))) sc += 25;
      var il = langBase(item.lang);
      if (lang && il && il !== lang && !inQ) return -1;
      if (useFocus && !inFocus(item) && !inQ) return -1;
      if (lang && il === lang) sc += 10;
      if (!item.mastered) sc += 5;
      var t = Date.parse(item.savedAt);
      if (isFinite(t)) {
        var days = (now - t) / 86400000;
        if (days < 7) sc += 12;
        else if (days < 30) sc += 6;
      }
      return sc;
    };
    var pick = function (list, getMain, getMeaning, max) {
      return list
        .map(function (item, i) { return { item: item, i: i, sc: score(item, getMain(item), getMeaning(item)) }; })
        .filter(function (x) { return x.sc >= 0 && getMain(x.item); })
        .sort(function (a, b) { return (b.sc - a.sc) || ((Date.parse(b.item.savedAt) || 0) - (Date.parse(a.item.savedAt) || 0)) || (a.i - b.i); })
        .slice(0, max)
        .map(function (x) { return x.item; });
    };
    var pw = pick(vocab, function (it) { return it.word; }, function (it) { return vocabText(it.korean); }, VOCAB_MAX_WORDS);
    var ps = pick(sents, function (it) { return it.sentence; }, function (it) { return it.translation; }, VOCAB_MAX_SENTS);
    var lines = [];
    var chars = 0;
    var words = 0;
    var sentences = 0;
    var push = function (line) {
      if (chars + line.length + 1 > VOCAB_MAX_CHARS) return false;
      lines.push(line);
      chars += line.length + 1;
      return true;
    };
    var i;
    if (pw.length) {
      push('단어|발음|뜻|작품');
      for (i = 0; i < pw.length; i++) {
        var it = pw[i];
        if (!push([oneLine(it.word), oneLine(it.pinyin), oneLine(vocabText(it.korean)).slice(0, 60), oneLine(it.showTitle).slice(0, 40)].join('|'))) break;
        words++;
      }
    }
    if (ps.length && chars < VOCAB_MAX_CHARS - 200) {
      push('문장|해석|작품');
      for (i = 0; i < ps.length; i++) {
        var s = ps[i];
        if (!push([oneLine(s.sentence).slice(0, 160), oneLine(s.translation).slice(0, 120), oneLine(s.showTitle).slice(0, 40)].join('|'))) break;
        sentences++;
      }
    }
    if (!words && !sentences) return { text: '', words: 0, sentences: 0, lang: lang, focusMissing: Boolean(focus && !useFocus) };
    var text =
      '\nThe learner\'s own saved vocabulary (words and sentences they are studying, most relevant first):\n' +
      lines.join('\n') + '\n' +
      'Use this list as background: prefer these words in examples, practice dialogues and quizzes, connect new words to ones the learner already saved, ' +
      'and mention when a word in the question is already in their list. Do not dump or list the whole vocabulary unless asked.\n';
    return { text: text, words: words, sentences: sentences, lang: lang, focusMissing: Boolean(focus && !useFocus) };
  }

  // 🗣 · ✍️ 연습 시작 카드: 작품 · 언어 · 범위로 걸러 연습 단어 N개를 고른다 (다시 섞기마다 다르게)
  // 자주 틀린 단어 → 외우는 중 → 나머지 순으로 더 잘 뽑히고, 같은 무리 안에서는 무작위.
  function practicePool(vocabList, sentList, msg) {
    var vocab = (Array.isArray(vocabList) ? vocabList : []).filter(function (it) { return it && String(it.word || '').trim(); });
    var sents = (Array.isArray(sentList) ? sentList : []).filter(function (it) { return it && String(it.sentence || '').trim(); });
    var all = vocab.map(function (item) { return { kind: 'vocab', item: item }; })
      .concat(sents.map(function (item) { return { kind: 'sentences', item: item }; }));
    var scope = POOL_SCOPES.indexOf(msg && msg.scope) >= 0 ? msg.scope : 'all';
    var count = Math.max(5, Math.min(30, Number(msg && msg.count) || 20));
    var weak = new Set((Array.isArray(msg && msg.weakIds) ? msg.weakIds : []).map(String));
    var showWant = String((msg && msg.show) || '').trim().toLowerCase();
    var showOf = function (it) { return String(it.showTitle || '').trim(); };
    var showMatch = function (it) {
      if (!showWant) return true;
      var st = showOf(it).toLowerCase();
      return Boolean(st && (st === showWant || showWant.indexOf(st) >= 0 || st.indexOf(showWant) >= 0));
    };
    var showCount = new Map();
    all.forEach(function (x) {
      var t = showOf(x.item);
      if (t) showCount.set(t, (showCount.get(t) || 0) + 1);
    });
    var shows = Array.from(showCount.entries()).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 80);
    var inShow = all.filter(function (x) { return showMatch(x.item); });
    var langCount = new Map();
    inShow.forEach(function (x) {
      var l = langBase(x.item.lang);
      if (l) langCount.set(l, (langCount.get(l) || 0) + (x.item.mastered ? 0.2 : 1));
    });
    var langs = Array.from(langCount.entries()).sort(function (a, b) { return b[1] - a[1]; }).map(function (e) {
      return [e[0], inShow.filter(function (x) { return langBase(x.item.lang) === e[0]; }).length];
    });
    var lang = langBase(msg && msg.lang);
    if (!lang || !langCount.has(lang)) lang = langs.length ? langs[0][0] : '';
    var now = Date.now();
    var inScope = function (x) {
      var it = x.item;
      if (scope === 'weak') return it.id != null && weak.has(String(it.id));
      if (scope === 'learning') return !it.mastered;
      if (scope === 'recent') {
        var t = Date.parse(it.savedAt);
        return isFinite(t) && now - t < 7 * 86400000;
      }
      return true;
    };
    var eligible = inShow.filter(function (x) { return (!lang || langBase(x.item.lang) === lang || !x.item.lang) && inScope(x); });
    var rank = function (x) { return (x.item.id != null && weak.has(String(x.item.id)) ? 2 : 0) + (x.item.mastered ? 0 : 1) + Math.random() * 1.6; };
    var pickFrom = function (list) {
      return list.map(function (x) { return { x: x, r: rank(x) }; }).sort(function (a, b) { return b.r - a.r; }).map(function (o) { return o.x; });
    };
    var chosen = pickFrom(eligible.filter(function (x) { return x.kind === 'vocab'; })).slice(0, count);
    if (chosen.length < count) chosen = chosen.concat(pickFrom(eligible.filter(function (x) { return x.kind === 'sentences'; })).slice(0, count - chosen.length));
    var items = cleanPool(chosen.map(function (c) {
      var item = c.item;
      return {
        kind: c.kind,
        id: item.id,
        word: c.kind === 'vocab' ? item.word : item.sentence,
        pinyin: c.kind === 'vocab' ? item.pinyin : '',
        ko: c.kind === 'vocab' ? vocabText(item.korean) : item.translation,
        show: item.showTitle
      };
    }));
    return { ok: true, total: all.length, eligible: eligible.length, lang: lang, langs: langs, shows: shows, items: items };
  }

  // 연습 대화: 시작할 때 정한 연습 단어만 맥락으로 보냄
  function poolContext(pool, lang) {
    var list = cleanPool(pool);
    if (!list.length) return null;
    var oneLine = function (v) { return String(v || '').replace(/\|/g, '/'); };
    var w = list.filter(function (x) { return x.kind === 'vocab'; });
    var s = list.filter(function (x) { return x.kind === 'sentences'; });
    var lines = [];
    if (w.length) {
      lines.push('단어|발음|뜻|작품');
      w.forEach(function (x) { lines.push([x.word, x.pinyin, x.ko, x.show].map(oneLine).join('|')); });
    }
    if (s.length) {
      lines.push('문장|해석|작품');
      s.forEach(function (x) { lines.push([x.word, x.ko, x.show].map(oneLine).join('|')); });
    }
    return {
      text: '\nPRACTICE WORDS — the fixed set of ' + list.length + ' items the learner chose for this session (from their own saved vocabulary):\n' + lines.join('\n') + '\n',
      words: w.length,
      sentences: s.length,
      lang: langBase(lang),
      focusMissing: false,
      pool: list.length
    };
  }

  // 👤 내 프로필의 언어 수준(settings.learnerLevels — 자격증 급수 + 대략의 CEFR)에 맞춰 말하게 함
  function levelNote(levels, lang) {
    var list = (Array.isArray(levels) ? levels : []).filter(function (x) { return x && x.lang && LEVEL_GUIDE[x.cefr]; });
    if (!list.length) return '';
    var fmt = function (x) { return (LANG_NAMES[x.lang] || x.lang) + ': ' + String(x.exam || '').slice(0, 30) + ' ' + String(x.level || '').slice(0, 30) + ' (about CEFR ' + x.cefr + ')'; };
    var hit = lang ? list.filter(function (x) { return x.lang === lang; })[0] : null;
    if (!hit && !lang && list.length === 1) hit = list[0];
    if (hit) return '\nLearner level — ' + fmt(hit) + '. Adapt your language to this level: ' + LEVEL_GUIDE[hit.cefr] + '\n';
    if (lang) return '';
    return '\nLearner levels (adapt to the language being discussed): ' + list.map(fmt).join('; ') + '.\n' +
      Object.keys(LEVEL_GUIDE).filter(function (k) { return list.some(function (x) { return x.cefr === k; }); }).map(function (k) { return 'CEFR ' + k + ': ' + LEVEL_GUIDE[k]; }).join('\n') + '\n';
  }

  // '내 언어'가 한국어가 아닌 학습자: 프로필의 연습 언어 P 수준(한국어면 보통 TOPIK)에 맞춰 난이도와 설명 양을 조절(설명 언어 L)
  function learnerLevelNote(levels, L, P) {
    P = P || 'ko';
    var hit = (Array.isArray(levels) ? levels : []).filter(function (x) { return x && langBase(x.lang) === P && LEVEL_GUIDE[x.cefr]; })[0];
    if (!hit) return '';
    var PN = LANG_NAMES[P] || P;
    var ko = P === 'ko';
    var guide = {
      A1: 'beginner — only very common words and very short, simple ' + PN + ' sentences' + (ko ? ' in polite 해요 style' : '') + '; give the ' + L + ' meaning for every ' + PN + ' line and explain everything in ' + L + '.',
      A2: 'elementary — short, simple everyday ' + PN + ' sentences; give the ' + L + ' meaning for each ' + PN + ' line; explain grammar simply in ' + L + '.',
      B1: 'intermediate — everyday ' + PN + ' with common grammar' + (ko ? ' and endings' : '') + '; give ' + L + ' meanings for harder lines and new words.',
      B2: 'upper-intermediate — natural ' + PN + ' including common idioms and casual speech; translate only the hard parts into ' + L + '.',
      C1: 'advanced — natural, rich ' + PN + ' including slang, ' + (ko ? 'honorific nuance' : 'register') + ' and idioms; use ' + L + ' only for subtle points.',
      C2: 'near-native — speak like a native ' + PN + ' speaker; keep ' + L + ' to a minimum.'
    }[hit.cefr];
    return '\nLearner ' + PN + ' level — ' + String(hit.exam || '').slice(0, 30) + ' ' + String(hit.level || '').slice(0, 30) + ' (about CEFR ' + hit.cefr + '). Adapt your ' + PN + ' to this level: ' + guide + '\n';
  }

  // AI 퀴즈 출제용: 프로필의 언어 수준(learnerLevels)에 맞춰 빈칸 문장 · 오답 · 설명의 난이도를 조절.
  // langs = 문제에 나오는 언어 코드들(한국어 학습자는 ['ko']). 수준을 적어 둔 언어가 없으면 '' (예전처럼 출제)
  var QUIZ_LEVEL_GUIDE = {
    A1: 'beginner — very short sentences (about 8 words or fewer) built only from the most common everyday words; wrong options clearly differ in meaning but keep the same word class; very simple explanation.',
    A2: 'elementary — short everyday sentences with basic grammar and common words; wrong options are plausible but can be ruled out by basic meaning; simple explanation.',
    B1: 'intermediate — natural everyday sentences with common grammar and connectors; wrong options are near-synonyms or related words that differ in basic usage.',
    B2: 'upper-intermediate — natural native-like sentences, common idioms allowed; wrong options are close synonyms that differ in nuance or collocation.',
    C1: 'advanced — rich, idiomatic sentences as natives write them; wrong options differ only in subtle nuance, register or collocation.',
    C2: 'near-native — fully native sentences; wrong options test very fine distinctions of nuance, register and idiom.'
  };
  function quizLevelNote(levels, langs) {
    var list = (Array.isArray(levels) ? levels : []).filter(function (x) { return x && x.lang && QUIZ_LEVEL_GUIDE[x.cefr]; });
    if (!list.length) return '';
    var want = [];
    (Array.isArray(langs) ? langs : []).forEach(function (l) { var b = langBase(l); if (b && want.indexOf(b) < 0) want.push(b); });
    var hits = [];
    want.forEach(function (b) {
      var hit = list.filter(function (x) { return langBase(x.lang) === b; })[0];
      if (hit) hits.push(hit);
    });
    if (!hits.length) return '';
    return '\nLearner level (from the learner profile) — set the difficulty of each question by the language it is in:\n' +
      hits.map(function (x) {
        return '- ' + (LANG_NAMES[langBase(x.lang)] || x.lang) + ': ' + String(x.exam || '').slice(0, 30) + ' ' + String(x.level || '').slice(0, 30) +
          ' (about CEFR ' + x.cefr + ') — ' + QUIZ_LEVEL_GUIDE[x.cefr];
      }).join('\n') +
      '\nThe saved target word stays the correct answer even if it is above this level; only the sentence around it, the wrong options and the explanation follow the level.\n';
  }

  // 외국어 문장 한가운데서 한국어로 넘어가지 않게 (예: 你先不用急，待会(조금 뒤) 제가 업무를… — 2026-12-16 실제 사례)
  var FOREIGN_LINE_RULE =
    '- FOREIGN-LANGUAGE SENTENCES: whenever you write an example, a model answer, a corrected sentence or a role-play line in the foreign language, ' +
    'write the WHOLE sentence in that language from the first word to the last. Never switch to Korean in the middle of a foreign sentence, ' +
    'and never put a reading or Korean gloss inside it. Put the reading (pinyin/kana) and the Korean translation AFTER the complete sentence, on the next line in parentheses. ' +
    'Explain single words on their own line after that. Format:\n' +
    '  <complete sentence in the foreign language, key words in **bold**>\n' +
    '  (<reading if useful> — <Korean translation>)\n' +
    '  - **<word>** (<reading>): <Korean meaning>\n';

  // 답에서 외국어로 시작한 문장이 중간에 한국어로 바뀐 줄 (zh · ja만 — 글자로 확실히 구분되는 언어, 언어를 모르면 한자 · 가나로 봄)
  // 괄호 · 따옴표 안(읽기 · 번역 · 인용)은 빼고 보고, '你喜欢…吗？라고'처럼 한국어 조사가 바로 붙은 인용은 문제로 보지 않음.
  function mixedForeignLines(text, lang) {
    var L = langBase(lang);
    var script = L === 'zh' ? '[\\u3400-\\u9fff]' : (L === 'ja' || !L) ? '[\\u3040-\\u30ff\\u3400-\\u9fff]' : '';
    if (!script) return [];
    var one = new RegExp(script);
    var all = new RegExp(script, 'g');
    var out = [];
    String(text || '').split('\n').forEach(function (raw) {
      var line = raw.replace(/\*\*/g, '').replace(/^\s*(?:[-*•]|\d+[.)]|Q\d+[.:)]?|\d+\/\d+)\s*/, '');
      var bare = line.replace(/\([^)]*\)|（[^）]*）|「[^」]*」|『[^』]*』|"[^"]*"|“[^”]*”|‘[^’]*’|'[^']*'/g, ' ');
      var first = bare.search(/[^\s\d.,!?:;~…—\-]/);
      if (first < 0 || !one.test(bare.charAt(first))) return;
      var h = bare.search(/[\uac00-\ud7a3]/);
      if (h < 0) return;
      var prefix = bare.slice(first, h);
      if ((prefix.match(all) || []).length >= 4 && /\s$/.test(prefix)) out.push(raw.trim());
    });
    return out;
  }

  // 섞인 줄이 있을 때 한 번만 다시 부탁하는 시스템 지시 덧붙임
  function repairNote(lines) {
    return '\nIMPORTANT — REWRITE: your previous draft switched to Korean in the middle of a foreign-language sentence: "' +
      String((lines && lines[0]) || '').slice(0, 200) + '". Write the reply again following the FOREIGN-LANGUAGE SENTENCES rule: ' +
      'every foreign sentence complete in the foreign language, reading and Korean translation only on the next line in parentheses.\n';
  }

  // ── 🗣 회화 · ✍️ 작문은 답을 칸(JSON)으로 받음: 한국어 칸과 외국어 문장 칸을 나눠, 외국어 칸에 한글이 섞이면 코드가 알아챔 ──
  // (글로 받으면 flash-lite가 '외국어 문장 … 한국어'를 한 줄에 섞는 일이 잦음 — 2026-12-16 실제 사례)
  var PRACTICE_SCHEMA = {
    type: 'OBJECT',
    properties: {
      korean: { type: 'STRING', description: 'Korean text before the practice-language lines: scene setup, feedback, corrections explained, task instructions.' },
      lines: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            text: { type: 'STRING', description: 'ONE complete sentence written entirely in the practice language. No Korean characters.' },
            reading: { type: 'STRING', description: 'Pinyin with tone marks for Chinese, kana for Japanese, otherwise empty.' },
            ko: { type: 'STRING', description: 'Korean translation of the sentence.' }
          },
          required: ['text', 'ko'],
          propertyOrdering: ['text', 'reading', 'ko']
        }
      },
      words: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            reading: { type: 'STRING' },
            ko: { type: 'STRING' }
          },
          required: ['word', 'ko'],
          propertyOrdering: ['word', 'reading', 'ko']
        }
      },
      after: { type: 'STRING', description: 'Korean text after the lines: the next task or question for the learner. Empty if nothing.' }
    },
    required: ['korean', 'lines'],
    propertyOrdering: ['korean', 'lines', 'words', 'after']
  };

  // 칸 설명은 모드별로 — 회화에 '다음 과제 · 번역할 문장' 칸을 주면 회화가 작문처럼 됨 (2026-12-16 실제 사례: '…라는 의미로 대답해 보세요')
  var JSON_HEAD = '\nOUTPUT FORMAT (this overrides every formatting rule above): reply with ONE JSON object and nothing else.\n';
  var JSON_LINE_ITEM = 'Each item: "text" = ONE complete sentence entirely in the practice language, from the first word to the last, with practice words in **bold** and NOT ONE Korean character; "reading" = pinyin with tone marks for Chinese, kana for Japanese, otherwise ""; "ko" = the Korean translation.\n';
  var JSON_WORDS = '- "words": optional key words: "word" (practice language only), "reading", "ko" (Korean meaning).\n';
  function practiceJsonRule(mode) {
    if (mode === 'talk') {
      return JSON_HEAD +
        '- "korean": short Korean BEFORE your lines — on the first turn the one-sentence scene setup; after a learner reply, 1-2 lines of feedback. No task instructions. Korean only — you may quote a single foreign WORD in **bold**, but never a foreign sentence.\n' +
        '- "lines": the practice-language sentences in order — first the more natural version of the learner\'s sentence if it needs one, then your character\'s lines. The LAST line must be your character\'s question or invitation that the learner can answer freely. ' + JSON_LINE_ITEM +
        JSON_WORDS +
        '- "after": for A1-B1 (or if the learner seems stuck): ONE short optional hint in Korean with a sentence starter in the practice language (e.g. "힌트: 我觉得……로 시작해 보세요"); otherwise "". Never the whole answer, never a sentence to translate, never a task.\n';
    }
    return JSON_HEAD +
      '- "korean": what you say to the learner in Korean BEFORE the practice-language lines (praise, feedback, mistakes explained). Korean only — you may quote a single foreign WORD in **bold**, but never a foreign sentence.\n' +
      '- "lines": every sentence in the practice language, in order (corrected sentences, more natural alternatives, examples). ' + JSON_LINE_ITEM +
      JSON_WORDS +
      '- "after": Korean text AFTER the lines — the next task for the learner (a Korean sentence to translate goes here), or "".\n';
  }

  var HANGUL_RE = /[\uac00-\ud7a3\u3131-\u318e]/;

  // 모델 답(글) → 객체. 코드 울타리 · 앞뒤 군말이 붙어 와도 { … }만 읽음, 못 읽으면 null
  function parseJsonLoose(text) {
    var s = String(text || '').replace(/^\s*```(?:json)?\s*/i, '').replace(/\s*```\s*$/, '').trim();
    try { return JSON.parse(s); } catch (_) {}
    var a = s.indexOf('{');
    var b = s.lastIndexOf('}');
    if (a !== -1 && b > a) {
      try { return JSON.parse(s.slice(a, b + 1)); } catch (_) {}
    }
    return null;
  }

  function oneLineStr(v) { return String(v == null ? '' : v).replace(/\s*\n\s*/g, ' ').trim(); }

  // 한글이 시작되는 곳에서 외국어 문장을 자름 (끝의 여는 괄호 · 따옴표 · 짝 없는 ** 정리, 잘렸으면 …)
  function cutAtHangul(t) {
    var h = t.search(HANGUL_RE);
    if (h < 0) return t;
    var s = t.slice(0, h).replace(/[\s(（\[「『"“'‘:：,，、\-—–]+$/, '').replace(/\*\*$/, '').trim();
    if ((s.match(/\*\*/g) || []).length % 2) s += '**';
    if (s && !/[.!?。！？…~～]$/.test(s.replace(/\*\*$/, ''))) s += '…';
    return s;
  }

  // 한국어 칸(korean · after) 검사: 외국어로 시작해 한국어로 바뀐 줄 + 한국어 줄 한가운데 박힌 긴 외국어 문장(zh · ja, 한자 · 가나 10자 이상)
  //   '**虚情假意**' 같은 단어 하나 · 괄호 · 따옴표 안 인용은 문제로 보지 않음
  function koreanFieldProblems(text, lang) {
    var L = langBase(lang);
    var script = L === 'zh' ? '\\u3400-\\u9fff' : (L === 'ja' || !L) ? '\\u3040-\\u30ff\\u3400-\\u9fff' : '';
    if (!script) return [];
    var out = mixedForeignLines(text, lang);
    var run = new RegExp('[' + script + '][' + script + '，。！？、,.!?…~\\s]*', 'g');
    var one = new RegExp('[' + script + ']', 'g');
    String(text || '').split('\n').forEach(function (raw) {
      if (out.indexOf(raw.trim()) !== -1 || !HANGUL_RE.test(raw)) return;
      var bare = raw.replace(/\*\*/g, '').replace(/\([^)]*\)|（[^）]*）|「[^」]*」|『[^』]*』|"[^"]*"|“[^”]*”|‘[^’]*’|'[^']*'/g, ' ');
      var m = bare.match(run) || [];
      if (m.some(function (r) { return (r.match(one) || []).length >= 10; })) out.push(raw.trim());
    });
    return out;
  }

  // JSON 답 → 화면에 보일 글 { text, broken } (broken: 외국어 칸에 한글이 섞였던 문장 · 한국어 칸에 외국어 문장이 섞인 줄), 칸이 하나도 없으면 null
  function formatPracticeReply(obj, lang) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    var korean = String(obj.korean == null ? '' : obj.korean).trim();
    var after = String(obj.after == null ? '' : obj.after).trim();
    var lines = Array.isArray(obj.lines) ? obj.lines : [];
    var words = Array.isArray(obj.words) ? obj.words : [];
    var broken = [];
    var lineOut = [];
    lines.forEach(function (l) {
      if (!l || typeof l !== 'object') return;
      var t = oneLineStr(l.text);
      var reading = oneLineStr(l.reading);
      var ko = oneLineStr(l.ko);
      if (!t) return;
      if (HANGUL_RE.test(t)) {
        broken.push(t);
        t = cutAtHangul(t);
        if (!t.replace(/[\s*.…!?。！？,，]/g, '')) t = '';
      }
      if (HANGUL_RE.test(reading) || reading.replace(/\*\*/g, '') === t.replace(/\*\*/g, '')) reading = '';
      var sub = [reading, ko].filter(Boolean).join(' — ');
      if (!t) {
        if (ko) lineOut.push(ko);
        return;
      }
      lineOut.push(t + (sub ? '\n(' + sub + ')' : ''));
    });
    var wordOut = [];
    words.forEach(function (w) {
      if (!w || typeof w !== 'object') return;
      var word = oneLineStr(w.word).replace(/\*\*/g, '');
      var ko = oneLineStr(w.ko);
      var reading = oneLineStr(w.reading);
      if (!word || HANGUL_RE.test(word) || !ko) return;
      if (HANGUL_RE.test(reading) || reading === word) reading = '';
      wordOut.push('- **' + word + '**' + (reading ? ' (' + reading + ')' : '') + ': ' + ko);
    });
    if (!korean && !lineOut.length && !after) return null;
    // 한국어 칸에 외국어 문장이 섞였으면 다시 받기 대상 (자르지는 않음 — 한국어 문장이 망가지므로)
    broken = broken.concat(koreanFieldProblems(korean, lang), koreanFieldProblems(after, lang));
    var parts = [];
    if (korean) parts.push(korean);
    if (lineOut.length) parts.push(lineOut.join('\n\n')); // 문장 + (읽기 — 번역) 묶음마다 한 줄 띄움
    if (wordOut.length) parts.push(wordOut.join('\n'));
    if (after) parts.push(after);
    return { text: parts.join('\n\n'), broken: broken };
  }

  function practiceRepairNote(broken) {
    return '\nIMPORTANT — REWRITE: in your previous draft Korean and the practice language were mixed in one place: "' +
      String((broken && broken[0]) || '').slice(0, 200) + '". Every "text" must be a complete sentence entirely in the practice language; ' +
      'put Korean only in "ko", "korean" or "after", and never put a foreign sentence inside "korean" or "after" — foreign sentences go only in "lines".\n';
  }

  // 한 번의 채팅 답 받기 (확장 background · Pages 공통 흐름). call(o) → Promise<{ ok, text, truncated, model, error, rateLimit }>
  //   o = { system, schema?, totalMs } — 대화 기록 · 온도는 부르는 쪽이 req에서 붙임
  //   회화 · 작문: JSON으로 받아 조립 → 외국어 칸에 한글이 섞였으면 남은 시간 안에서 한 번만 다시 → 그래도 섞인 곳은 한글 앞에서 자름
  //   JSON을 못 쓰면(400 · 못 읽음) 글로 다시 받음. 묻기: 글로 받아 섞인 줄이 있으면 한 번만 다시.
  function askChecked(req, call, nowFn) {
    var now = typeof nowFn === 'function' ? nowFn : function () { return Date.now(); };
    var start = now();
    var left = function () { return WAIT_LIMIT_MS - (now() - start); };
    var done = function (r, text) {
      return { ok: true, text: String(text || '').trim(), truncated: Boolean(r.truncated), model: r.model };
    };
    function asText() {
      return Promise.resolve(call({ system: req.system, totalMs: left() })).then(function (r) {
        if (!r || !r.ok) return r;
        var mixed = mixedForeignLines(r.text, req.lang);
        if (!mixed.length || left() <= 15000) return done(r, r.text);
        return Promise.resolve(call({ system: req.system + repairNote(mixed), totalMs: left() })).then(function (again) {
          if (again && again.ok && mixedForeignLines(again.text, req.lang).length < mixed.length) return done(again, again.text);
          return done(r, r.text);
        });
      });
    }
    if (!req.json) return asText();
    var fmt = typeof req.json.format === 'function' ? req.json.format : function (o) { return formatPracticeReply(o, req.lang); };
    var repair = typeof req.json.repair === 'function' ? req.json.repair : practiceRepairNote;
    return Promise.resolve(call({ system: req.json.system, schema: req.json.schema, totalMs: left() })).then(function (r) {
      if (!r || !r.ok) {
        if (r && /^HTTP 400\b/.test(String(r.error || '')) && left() > 15000) return asText();
        return r;
      }
      var f = fmt(parseJsonLoose(r.text));
      if (!f) {
        if (left() > 15000) return asText();
        if (!/^\s*[{`]/.test(String(r.text || ''))) return done(r, r.text);
        return { ok: false, error: r.truncated ? '응답이 길어 중간에 잘렸습니다.' : '응답 JSON 파싱 실패' }; // 원문 그대로 — explainError가 이 글로 종류를 가림
      }
      if (!f.broken.length || left() <= 15000) return done(r, f.text);
      return Promise.resolve(call({ system: req.json.system + repair(f.broken), schema: req.json.schema, totalMs: left() })).then(function (again) {
        var g = again && again.ok ? fmt(parseJsonLoose(again.text)) : null;
        if (g && g.broken.length < f.broken.length) return done(again, g.text);
        return done(r, f.text);
      });
    });
  }

  // 🗣 회화 · ✍️ 작문 (· 예전 🎯 퀴즈): 한 턴씩 주고받는 연습 규칙
  function practiceRules(mode, lang, focusMissing, poolSize) {
    if (!mode) return '';
    var name = LANG_NAMES[lang] || lang || 'the language of the saved words';
    var head = '\nPRACTICE MODE. Practice language: ' + name + '. ' +
      (poolSize
        ? 'Use ONLY the PRACTICE WORDS above as the target vocabulary (other words only as simple glue). Over the session, try to use every practice word at least once.\n'
        : 'Use the learner\'s saved vocabulary above as the material.\n') +
      (focusMissing ? 'The requested word group was empty, so use their other saved words and say so briefly in Korean at the start.\n' : '');
    var finish = '- If the learner says they want to finish (끝내기 / 끝낼게 / 정리해 줘), stop the practice and give a short Korean summary: practice words used, the learner\'s mistakes with corrected versions, and the words to review again.\n';
    if (mode === 'talk') {
      return head +
        '- This is a CONVERSATION, not a writing task. In one Korean sentence set up a simple everyday scene where the learner takes part as themselves or an easy role (customer, coworker, friend, classmate, neighbour) — e.g. ordering food, weekend plans, a day at the office. Use the show only if it gives such an easy natural scene; never give the learner a specialist role (director, athlete, doctor…). Then speak as your character.\n' +
        '- LEVEL FIT (most important; if no learner level is given, assume B1): every word in your lines other than the practice words must be at or below the learner\'s level (Chinese: within that HSK level; Japanese: within that JLPT level). ' +
        'Line length — A1: up to about 8 Chinese characters (about 6 words in other languages); A2: about 12 (9 words); B1: about 18 (13 words); B2: about 25 (18 words); C1+: natural.\n' +
        '- Each of your turns: ONE or TWO short lines as your character. Use at most ONE practice word per line (wrap it in **bold**); never stack several hard words in one sentence. If a practice word is above the learner\'s level, put it in a very short, easy sentence. Add the Korean meaning as that level needs (always for A1-B1).\n' +
        '- End every turn with ONE easy question from your character that the learner can answer in one short sentence with words at their level. For A1-B1 ask only concrete questions about the learner or the scene: a choice (A还是B？ / A or B?), yes/no, or a simple what/where/when/who/how many. ' +
        'No abstract, hypothetical or opinion-on-policy questions, and no "why" that needs a long explanation. For B2+ open questions are fine but keep them answerable. Then stop and wait.\n' +
        '- NEVER tell the learner what to say, never give a Korean sentence for them to translate, never assign a word they must use. The learner decides what to say (a short sentence starter as a hint is fine for A1-B1).\n' +
        '- The practice words are mainly for YOUR lines: over the session, use every practice word at least once in your own lines, one at a time. You may lightly mention that a word could be useful, but only as an optional hint.\n' +
        '- When the learner replies: give 1-2 lines of Korean feedback (one thing done well, or the one most important correction with a more natural version that stays at their level), then answer in character and continue the scene. Keep every turn under 7 lines.\n' +
        '- If the learner replies in Korean, show briefly how to say it in the practice language, then continue in character.\n' + finish;
    }
    if (mode === 'write') {
      return head +
        '- Writing / speaking practice (the learner may type or use speech-to-text, so ignore missing punctuation and obvious speech-recognition slips, but mention them briefly if they change the meaning).\n' +
        '- Each task: ONE practice word (wrap it in **bold**, with its Korean meaning). Give ONE short task in Korean, rotating types: make your own sentence with the word; translate a short Korean sentence (that needs the word) into the practice language; answer a short question in the practice language using the word; rewrite a sentence more naturally. Fit the length and grammar to the learner level above. Number the tasks (1/N).\n' +
        '- Never give a model answer before the learner tries. Then stop and wait.\n' +
        '- When the learner answers: in Korean, say what is good, point out each mistake (grammar, word choice, word order, unnatural phrasing) with the corrected sentence, and give 1-2 more natural alternatives in the practice language (Chinese with pinyin, Japanese with kana reading when useful). Keep it under 8 lines, then give the next task in the same message.\n' +
        '- If the learner answers in Korean or asks for help, show how to say it, then ask them to try writing it themselves.\n' + finish;
    }
    var total = poolSize ? Math.min(poolSize, 30) : 10;
    return head +
      '- Vocabulary quiz, ONE question per turn, ' + (poolSize ? 'one question for each practice word in random order (' + total + ' questions)' : '10 questions') + ', rotating types: meaning choice with 4 options (1-4), fill in the blank in a short natural sentence, Korean → practice language. Fit the example sentences and distractors to the learner level above.\n' +
      '- Never reveal the answer in the same turn as the question. Number the questions (Q1, Q2, ...).\n' +
      '- After the learner answers: say ⭕ 정답 or ❌ 오답, give the correct answer with a one-line tip in Korean, then ask the next question in the same message.\n' +
      '- After Q' + total + ', give the score and list the words to review again, then ask if they want another round.\n' + finish;
  }

  // 대화 기록 → Gemini contents (user/model 번갈아, 최근 16턴, 마지막은 user)
  function toContents(messages) {
    var contents = [];
    (Array.isArray(messages) ? messages : []).slice(-MAX_TURNS).forEach(function (m) {
      var text = String((m && m.text) || '').trim().slice(0, MAX_CHARS);
      if (!text) return;
      var role = m.role === 'model' ? 'model' : 'user';
      var last = contents[contents.length - 1];
      if (last && last.role === role) last.parts[0].text += '\n\n' + text;
      else contents.push({ role: role, parts: [{ text: text }] });
    });
    while (contents.length && contents[0].role !== 'user') contents.shift();
    return contents;
  }

  // ── '내 언어'가 한국어가 아닌 학습자: 연습 언어 P = 배우는 언어(자막 · 연습 단어의 언어, 모르면 한국어), 설명 언어 = msg.explainLang(English · Japanese · …) ──
  // 한국어 사용자 흐름(위 규칙 · JSON 칸 · 한글 섞임 검사)은 건드리지 않고 따로 만든다. 묻기는 글로, 회화 · 작문은 학습자용 칸(JSON)으로 받음.
  // P가 한국어면 예전과 같은 지시(해요체 · 조사 · 어미), 일본어는 です・ます · 조사, 그 밖은 일반 문법 지시.
  function learnerReading(P) {
    if (P === 'zh') return 'pinyin with tone marks';
    if (P === 'ja') return 'kana reading';
    if (P === 'ko' || P === 'ru' || P === 'ar' || P === 'th') return 'romanization';
    return '';
  }
  function learnerLineRule(L, P) {
    var PN = LANG_NAMES[P] || P;
    var rd = learnerReading(P);
    return '- ' + PN.toUpperCase() + ' SENTENCES: whenever you write an example, a model answer, a corrected sentence or a role-play line in ' + PN + ', ' +
      'write the WHOLE sentence in ' + PN + (P === 'ko' ? ' (Hangul)' : '') + ' and never put ' + L + ' words inside it. Put the ' + (rd ? rd + ' (when useful for a beginner) and the ' : '') + L +
      ' translation AFTER the complete sentence, on the next line in parentheses. Explain single words on their own line after that. Format:\n' +
      '  <complete ' + PN + ' sentence, key words in **bold**>\n' +
      '  (' + (rd ? '<' + rd + ' if useful> — ' : '') + '<' + L + ' translation>)\n' +
      '  - **<word>** (<dictionary form if conjugated>): <' + L + ' meaning>\n';
  }
  function learnerPracticeRules(mode, L, P, focusMissing, poolSize) {
    if (!mode) return '';
    var PN = LANG_NAMES[P] || P;
    var rd = learnerReading(P);
    var ko = P === 'ko';
    var ja = P === 'ja';
    var head = '\nPRACTICE MODE. Practice language: ' + PN + '. Explanation language: ' + L + '. ' +
      (poolSize
        ? 'Use ONLY the PRACTICE WORDS above as the target vocabulary (other words only as simple glue). Over the session, try to use every practice word at least once.\n'
        : 'Use the learner\'s saved vocabulary above as the material.\n') +
      (focusMissing ? 'The requested word group was empty, so use their other saved words and say so briefly in ' + L + ' at the start.\n' : '') +
      '- Fit the vocabulary and grammar to a beginner-to-intermediate learner unless the learner shows a higher level.' +
      (ko ? ' Use polite 해요-style speech unless the scene clearly calls for casual 반말, and point out speech-level mistakes.'
        : ja ? ' Use polite です・ます style unless the scene clearly calls for casual speech, and point out politeness-level mistakes.' : '') + '\n';
    var finish = '- If the learner says they want to finish, stop the practice and give a short ' + L + ' summary: practice words used, the learner\'s mistakes with corrected ' + PN + ' versions, and the words to review again.\n';
    if (mode === 'talk') {
      var talkFix = ko ? 'particles, verb endings, speech level' : ja ? 'particles, verb forms, politeness level' : P === 'zh' ? 'word order, measure words, word choice' : 'grammar, word choice, word order';
      return head +
        '- This is a CONVERSATION, not a writing task. In one ' + L + ' sentence set up a simple everyday scene where the learner takes part as themselves or an easy role (customer, coworker, friend, classmate, neighbour). Then speak as your character in ' + PN + '.\n' +
        '- Each of your turns: ONE or TWO short ' + PN + ' lines as your character, at most ONE practice word per line (wrap it in **bold**), each followed by (' + (rd ? rd + ' — ' : '') + L + ' translation) on the next line.\n' +
        '- End every turn with ONE easy question from your character that the learner can answer in one short ' + PN + ' sentence. Then stop and wait.\n' +
        '- NEVER tell the learner what to say and never assign a word they must use (a short ' + PN + ' sentence starter as a hint is fine).\n' +
        '- When the learner replies: give 1-2 lines of ' + L + ' feedback (one thing done well, or the one most important correction with a more natural ' + PN + ' version — ' + talkFix + '), then answer in character and continue. Keep every turn under 8 lines.\n' +
        '- If the learner replies in ' + L + ', show briefly how to say it in ' + PN + ', then continue in character.\n' + finish;
    }
    if (mode === 'write') {
      var lastTask = ko ? 'change a sentence between polite 해요체 and casual 반말' : ja ? 'change a sentence between polite です・ます form and casual form' : 'rewrite a sentence more naturally';
      var writeFix = ko ? 'particles, verb endings and conjugation, word order, spelling, speech level'
        : ja ? 'particles, verb conjugation, word order, kanji/kana spelling, politeness level'
          : P === 'zh' ? 'word order, measure words, word choice, characters'
            : 'grammar and conjugation, word choice, word order, spelling';
      return head +
        '- Writing / speaking practice (the learner may type or use speech-to-text, so ignore missing punctuation and obvious speech-recognition slips, but mention them briefly if they change the meaning).\n' +
        '- Each task: ONE practice word (wrap it in **bold**, with its ' + L + ' meaning). Give ONE short task in ' + L + ', rotating types: make your own ' + PN + ' sentence with the word; translate a short ' + L + ' sentence (that needs the word) into ' + PN + '; answer a short ' + PN + ' question using the word; ' + lastTask + '. Number the tasks (1/N).\n' +
        '- Never give a model answer before the learner tries. Then stop and wait.\n' +
        '- When the learner answers: in ' + L + ', say what is good, point out each mistake (' + writeFix + ') with the corrected ' + PN + ' sentence, and give 1-2 more natural ' + PN + ' alternatives. Keep it under 8 lines, then give the next task in the same message.\n' +
        '- If the learner answers in ' + L + ' or asks for help, show how to say it in ' + PN + ', then ask them to try writing it themselves.\n' + finish;
    }
    var total = poolSize ? Math.min(poolSize, 30) : 10;
    return head +
      '- Vocabulary quiz, ONE question per turn, ' + (poolSize ? 'one question for each practice word in random order (' + total + ' questions)' : '10 questions') + ', rotating types: meaning choice with 4 options (1-4), fill in the blank' + (ko ? ' (a word, particle or verb ending)' : '') + ' in a short natural ' + PN + ' sentence, ' + L + ' → ' + PN + '.\n' +
      '- Never reveal the answer in the same turn as the question. Number the questions (Q1, Q2, ...).\n' +
      '- After the learner answers: say ⭕ or ❌, give the correct answer with a one-line tip in ' + L + ', then ask the next question in the same message.\n' +
      '- After Q' + total + ', give the score and list the words to review again, then ask if they want another round.\n' + finish;
  }
  // 학습자 🗣 회화 · ✍️ 작문도 칸(JSON)으로 받음: 설명(내 언어) 칸과 연습 문장 칸을 나눠,
  // 화면에는 '문장 + 다음 줄 (읽기 — 번역)'으로 조립 → chat-voice 🔊가 그 형식의 문장 줄만 읽음(설명과 연습 언어가 같은 글자여도).
  var LEARNER_PRACTICE_SCHEMA = {
    type: 'OBJECT',
    properties: {
      explain: { type: 'STRING', description: 'Text in the explanation language before the practice-language lines: scene setup, feedback, corrections explained.' },
      lines: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            text: { type: 'STRING', description: 'ONE complete sentence written entirely in the practice language.' },
            reading: { type: 'STRING', description: 'Pinyin with tone marks for Chinese, kana for Japanese, romanization for Korean when useful, otherwise empty.' },
            tr: { type: 'STRING', description: 'Translation of the sentence into the explanation language.' }
          },
          required: ['text', 'tr'],
          propertyOrdering: ['text', 'reading', 'tr']
        }
      },
      words: {
        type: 'ARRAY',
        items: {
          type: 'OBJECT',
          properties: {
            word: { type: 'STRING' },
            reading: { type: 'STRING' },
            meaning: { type: 'STRING' }
          },
          required: ['word', 'meaning'],
          propertyOrdering: ['word', 'reading', 'meaning']
        }
      },
      after: { type: 'STRING', description: 'Text in the explanation language after the lines: the next task or a hint. Empty if nothing.' }
    },
    required: ['explain', 'lines'],
    propertyOrdering: ['explain', 'lines', 'words', 'after']
  };
  function learnerJsonRule(mode, L, P) {
    var PN = LANG_NAMES[P] || P;
    var rd = learnerReading(P);
    var item = 'Each item: "text" = ONE complete sentence entirely in ' + PN + ', from the first word to the last, with practice words in **bold** and no ' + L + ' words; ' +
      '"reading" = ' + (rd ? rd + ' when useful for the learner, otherwise ""' : '""') + '; "tr" = the ' + L + ' translation.\n';
    var words = '- "words": optional key words: "word" (' + PN + ' only), "reading", "meaning" (' + L + ' meaning).\n';
    var only = L + ' only — you may quote a single ' + PN + ' WORD in **bold**, but never a ' + PN + ' sentence.';
    if (mode === 'talk') {
      return JSON_HEAD +
        '- "explain": short ' + L + ' BEFORE your lines — on the first turn the one-sentence scene setup; after a learner reply, 1-2 lines of feedback. No task instructions. ' + only + '\n' +
        '- "lines": the ' + PN + ' sentences in order — first the more natural version of the learner\'s sentence if it needs one, then your character\'s lines. The LAST line must be your character\'s question or invitation that the learner can answer freely. ' + item +
        words +
        '- "after": for A1-B1 (or if the learner seems stuck): ONE short optional hint in ' + L + ' with a ' + PN + ' sentence starter; otherwise "". Never the whole answer, never a sentence to translate, never a task.\n';
    }
    return JSON_HEAD +
      '- "explain": what you say to the learner in ' + L + ' BEFORE the ' + PN + ' lines (praise, feedback, mistakes explained). ' + only + '\n' +
      '- "lines": every ' + PN + ' sentence, in order (corrected sentences, more natural alternatives, examples). ' + item +
      words +
      '- "after": ' + L + ' text AFTER the lines — the next task for the learner (a sentence in ' + L + ' to translate goes here), or "".\n';
  }
  // 연습 문장 칸 점검: 연습 언어 글자가 없거나(ko · zh · ja), 설명 언어 글자(일본어 가나 · 중국어 한자 · 한글)가 섞였으면 문제로 봄.
  //   같은 알파벳끼리(영어 설명 + 스페인어)는 글자로 가릴 수 없어 보지 않음. 자르지는 않고 한 번만 다시 부탁.
  function learnerLineProblem(t, P, L) {
    var need = P === 'ko' ? HANGUL_RE : P === 'zh' ? /[\u3400-\u9fff]/ : P === 'ja' ? /[\u3040-\u30ff\u3400-\u9fff]/ : null;
    if (need && !need.test(t)) return true;
    if (P !== 'ko' && HANGUL_RE.test(t)) return true;
    if (/Japanese/.test(L) && P !== 'ja' && /[\u3040-\u30ff]/.test(t)) return true;
    if (/Chinese/.test(L) && P !== 'zh' && P !== 'ja' && /[\u3400-\u9fff]/.test(t)) return true;
    return false;
  }
  // 학습자 JSON 답 → 화면 글 { text, broken } — 문장 줄 바로 아래에는 늘 '(읽기 — 번역)' 줄(🔊가 이 짝으로 연습 문장을 찾음)
  function formatLearnerReply(obj, P, L) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    // 설명 칸 줄이 '('로 시작하면 🔊가 그 앞 줄을 연습 문장으로 착각하므로 괄호 시작 줄 앞에 \u200b(보이지 않음, trim으로도 안 지워짐)를 붙임
    var guard = function (s) { return String(s == null ? '' : s).trim().split('\n').map(function (l) { return /^\s*[(（]/.test(l) ? '\u200b' + l.trim() : l; }).join('\n'); };
    var explain = guard(obj.explain);
    var after = guard(obj.after);
    var lines = Array.isArray(obj.lines) ? obj.lines : [];
    var words = Array.isArray(obj.words) ? obj.words : [];
    var broken = [];
    var lineOut = [];
    lines.forEach(function (l) {
      if (!l || typeof l !== 'object') return;
      var t = oneLineStr(l.text);
      var reading = oneLineStr(l.reading);
      var tr = oneLineStr(l.tr);
      if (!t) return;
      if (learnerLineProblem(t, P, L)) broken.push(t);
      if (reading.replace(/\*\*/g, '') === t.replace(/\*\*/g, '')) reading = '';
      var sub = [reading, tr].filter(Boolean).join(' — ');
      lineOut.push(t + '\n(' + (sub || '…') + ')');
    });
    var wordOut = [];
    words.forEach(function (w) {
      if (!w || typeof w !== 'object') return;
      var word = oneLineStr(w.word).replace(/\*\*/g, '');
      var meaning = oneLineStr(w.meaning);
      var reading = oneLineStr(w.reading);
      if (!word || !meaning) return;
      if (reading === word) reading = '';
      wordOut.push('- **' + word + '**' + (reading ? ' (' + reading + ')' : '') + ': ' + meaning);
    });
    if (!explain && !lineOut.length && !after) return null;
    var parts = [];
    if (explain) parts.push(explain);
    if (lineOut.length) parts.push(lineOut.join('\n\n'));
    if (wordOut.length) parts.push(wordOut.join('\n'));
    if (after) parts.push(after);
    return { text: parts.join('\n\n'), broken: broken };
  }
  function learnerRepairNote(P, L) {
    var PN = LANG_NAMES[P] || P;
    return function (broken) {
      return '\nIMPORTANT — REWRITE: in your previous draft this "lines" item was not a clean ' + PN + ' sentence: "' +
        String((broken && broken[0]) || '').slice(0, 200) + '". Every "text" must be a complete sentence entirely in ' + PN +
        '; put ' + L + ' only in "tr", "explain" or "after".\n';
    };
  }
  function buildLearnerRequest(msg, d, contents, L, show) {
    var ctx = msg && msg.context && typeof msg.context === 'object' ? msg.context : {};
    var practice = practiceMode(msg);
    // 연습 언어: 연습 단어 묶음의 언어 → 자막 · 질문 문맥 언어 → (연습인데 모르면) 단어장에 가장 많은 언어 → 한국어
    var P = langBase((practice && msg && msg.poolLang) || ctx.lang || '');
    var vctx = { text: '', words: 0, sentences: 0 };
    var pctx = practice && msg && Array.isArray(msg.pool) ? poolContext(msg.pool, P || 'ko') : null;
    if (pctx) vctx = pctx;
    else if (msg && (msg.useVocab || practice)) vctx = vocabContext(d.vocab, d.sentences, msg, contents[contents.length - 1].parts[0].text);
    if (!P || !/^[a-z]{2,3}$/.test(P)) P = (practice && vctx.lang) || 'ko';
    var PN = LANG_NAMES[P] || P;
    var ko = P === 'ko';
    var grammar = ko ? 'particles, verb endings, honorifics and speech levels'
      : P === 'ja' ? 'particles, conjugation, keigo and politeness levels'
        : P === 'zh' ? 'word order, measure words, aspect particles and tones'
          : 'conjugation, tenses, agreement and word order';
    var dictForm = ko ? ' For a conjugated verb or adjective give its dictionary form (e.g. 먹었어요 → 먹다), and name the particles and endings it contains.'
      : P === 'ja' ? ' For a conjugated verb or adjective give its dictionary form (e.g. 食べました → 食べる).'
        : P === 'zh' ? ' Give pinyin with tone marks for new words.'
          : ' For a conjugated or inflected word give its dictionary form.';
    var system =
      'You are a friendly, precise ' + PN + '-language tutor for a learner whose own language is ' + L + ' and who is studying ' + PN + ' by watching ' +
      (show ? '"' + show + '"' : (/^[AEIOU]/.test(PN) ? 'an ' : 'a ') + PN + ' TV show or movie') + '.\n' +
      'The learner pastes subtitle lines (' + PN + ' original + ' + L + ' subtitle) and asks questions about meaning, grammar (' + grammar + '), nuance, slang, culture or pronunciation.\n' +
      'Rules:\n' +
      '- Answer in natural ' + L + '. Quote ' + PN + ' words and sentences in ' + (ko ? 'Hangul' : 'the original script') + '.' + dictForm + '\n' +
      '- Be concise and practical: short paragraphs or short bullet lines starting with "- ". No markdown headings, no tables.\n' +
      '- If the ' + L + ' subtitle is a loose translation, explain the literal meaning too.\n' +
      '- If you are not sure, say so instead of guessing.\n' +
      learnerLineRule(L, P);
    var fullSystem = system + learnerLevelNote(d.levels, L, P) + vctx.text + learnerPracticeRules(practice, L, P, vctx.focusMissing, vctx.pool || 0);
    return {
      ok: true,
      system: fullSystem,
      // 회화 · 작문은 칸(JSON)으로 받기 — 조립은 formatLearnerReply (못 쓰면 askChecked가 system으로 글 받기)
      json: practice === 'talk' || practice === 'write' ? {
        system: fullSystem + learnerJsonRule(practice, L, P),
        schema: LEARNER_PRACTICE_SCHEMA,
        format: function (o) { return formatLearnerReply(o, P, L); },
        repair: learnerRepairNote(P, L)
      } : null,
      contents: contents,
      temperature: practice ? 0.7 : 0.4,
      lang: 'ko', // askChecked의 '외국어 문장 중간 한글' 검사는 한국어 설명용이라 학습자는 끔 ('ko' = 검사 없음)
      practiceLang: P,
      explainLang: L,
      vocabUsed: { words: vctx.words || 0, sentences: vctx.sentences || 0 }
    };
  }

  // 한 번의 채팅 요청을 만든다. data = { vocab, sentences, levels }, msg = AI_CHAT 메시지
  //   msg.explainLang(English · Japanese · Simplified Chinese · Traditional Chinese)이 있으면 '내 언어'가 한국어가 아닌 학습자용(buildLearnerRequest — 연습 언어는 배우는 언어)
  //   반환: { ok, system, contents, temperature, vocabUsed } 또는 { ok:false, error }
  function buildRequest(msg, data) {
    var d = data || {};
    var contents = toContents(msg && msg.messages);
    if (!contents.length || contents[contents.length - 1].role !== 'user') return { ok: false, error: T('질문을 입력해 주세요.') };
    var ctx = msg && msg.context && typeof msg.context === 'object' ? msg.context : {};
    var show = String(ctx.show || '').slice(0, 120);
    var lang = String(ctx.lang || '').slice(0, 20);
    var explainLang = String((msg && msg.explainLang) || '').replace(/[^A-Za-z ()-]/g, '').slice(0, 40).trim();
    if (explainLang) return buildLearnerRequest(msg, d, contents, explainLang, show);
    var system =
      'You are a friendly, precise language tutor for a Korean learner who is studying a foreign language by watching ' +
      (show ? '"' + show + '"' : 'a TV show or movie') + (lang ? ' (subtitle language: ' + lang + ')' : '') + '.\n' +
      'The learner pastes subtitle lines (original + Korean subtitle) and asks questions about meaning, grammar, nuance, slang, culture or pronunciation.\n' +
      'Rules:\n' +
      '- Answer in natural Korean. Quote foreign words/sentences in the original script; for Chinese add pinyin with tone marks, for Japanese add kana reading when useful.\n' +
      '- Be concise and practical: short paragraphs or short bullet lines starting with "- ". No markdown headings, no tables.\n' +
      '- If the Korean subtitle is a loose translation, explain the literal meaning too.\n' +
      '- If you are not sure, say so instead of guessing.\n' +
      FOREIGN_LINE_RULE;
    var vctx = { text: '', words: 0, sentences: 0 };
    var practice = practiceMode(msg);
    var pctx = practice && msg && Array.isArray(msg.pool) ? poolContext(msg.pool, msg.poolLang || lang) : null;
    if (pctx) vctx = pctx;
    else if (msg && (msg.useVocab || practice)) vctx = vocabContext(d.vocab, d.sentences, msg, contents[contents.length - 1].parts[0].text);
    var note = levelNote(d.levels, vctx.lang || langBase(lang));
    var fullSystem = system + note + vctx.text + practiceRules(practice, vctx.lang, vctx.focusMissing, vctx.pool || 0);
    return {
      ok: true,
      system: fullSystem,
      // 회화 · 작문은 칸(JSON)으로 받기 — askChecked가 씀 (못 쓰면 system으로 글 받기)
      json: practice === 'talk' || practice === 'write' ? { system: fullSystem + practiceJsonRule(practice), schema: PRACTICE_SCHEMA } : null,
      contents: contents,
      temperature: practice ? 0.7 : 0.4,
      lang: vctx.lang || langBase(lang),
      vocabUsed: { words: vctx.words || 0, sentences: vctx.sentences || 0 }
    };
  }

  // ── 무료 키에서 자주 나는 문제(한도 · 느림 · 서버 붐빔 · 키 오류)를 사용자 말로 ──
  // 다음 태평양 시간 자정(Gemini 일일 한도가 다시 채워지는 때) — background getNextPacificMidnightMs와 같은 계산
  function nextPacificMidnight(nowMs) {
    var base = typeof nowMs === 'number' && isFinite(nowMs) ? nowMs : Date.now();
    try {
      var parts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/Los_Angeles', hour12: false, hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(base));
      var map = {};
      parts.forEach(function (p) { map[p.type] = p.value; });
      var elapsed = (Number(map.hour || 0) % 24) * 3600 + Number(map.minute || 0) * 60 + Number(map.second || 0);
      return Math.round((base + Math.max(60, 86400 - elapsed) * 1000) / 60000) * 60000;
    } catch (_) {
      return base + 86400000;
    }
  }

  // Gemini 429 오류 본문(JSON)에서 한도 종류 · 기다릴 시간 (Pages가 직접 부를 때 사용)
  function rateLimitFromError(errJson, nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var e = errJson && errJson.error ? errJson.error : errJson || {};
    var daily = false;
    var sec = 0;
    (Array.isArray(e.details) ? e.details : []).forEach(function (d) {
      var t = String((d && d['@type']) || '');
      if (t.indexOf('RetryInfo') !== -1 && typeof d.retryDelay === 'string') {
        var m = /(\d+)\s*m/i.exec(d.retryDelay);
        var s = /(\d+(?:\.\d+)?)\s*s/i.exec(d.retryDelay);
        var total = (m ? parseInt(m[1], 10) * 60 : 0) + (s ? parseFloat(s[1]) : 0);
        if (total > 0) sec = Math.ceil(total);
      } else if (t.indexOf('QuotaFailure') !== -1 && Array.isArray(d.violations)) {
        d.violations.forEach(function (v) {
          if (/PerDay|daily/i.test(String((v && v.quotaId) || '') + ' ' + String((v && v.quotaMetric) || '') + ' ' + String((v && v.description) || ''))) daily = true;
        });
      }
    });
    var msg = String(e.message || '');
    if (/per\s+day|daily|PerDay/i.test(msg)) daily = true;
    if (!sec) {
      var mm = /retry\s+in\s+(\d+(?:\.\d+)?)\s*s/i.exec(msg);
      if (mm) sec = Math.ceil(parseFloat(mm[1]));
    }
    if (daily) return { scope: 'daily', retryAfterSec: 0, resetAtMs: nextPacificMidnight(now) };
    sec = sec > 0 ? Math.min(300, Math.max(5, sec)) : 30;
    return { scope: 'minute', retryAfterSec: sec, resetAtMs: now + sec * 1000 };
  }

  function hhmm(ms) {
    var d = new Date(ms);
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  // res: { error, rateLimit:{scope, resetAtMs} } → { kind, title, hint, canRetry, retryAt, keyProblem, line }
  // kind: daily · minute · busy · timeout · nokey · key · network · empty · parse · cut · other
  function describeError(res, nowMs) {
    var now = typeof nowMs === 'number' ? nowMs : Date.now();
    var r = res || {};
    var err = String(r.error || '');
    var rl = r.rateLimit || null;
    var out;
    if ((rl && rl.scope === 'daily') || /일일 한도|per\s*day|PerDay/i.test(err)) {
      var reset = rl && rl.resetAtMs ? rl.resetAtMs : nextPacificMidnight(now);
      var sameDay = new Date(reset).toDateString() === new Date(now).toDateString();
      out = {
        kind: 'daily',
        title: T('오늘 쓸 수 있는 Gemini 무료 사용량을 다 썼어요'),
        hint: sameDay
          ? T('무료 키는 하루에 쓸 수 있는 양이 정해져 있어요. 오늘 {time}쯤 다시 채워집니다. 그동안 단어 뜻 보기 · 퀴즈 · 카드는 그대로 쓸 수 있어요.', { time: hhmm(reset) })
          : T('무료 키는 하루에 쓸 수 있는 양이 정해져 있어요. 내일 {time}쯤 다시 채워집니다. 그동안 단어 뜻 보기 · 퀴즈 · 카드는 그대로 쓸 수 있어요.', { time: hhmm(reset) }),
        canRetry: false,
        retryAt: reset
      };
    } else if (rl || /\b429\b|한도 ?초과|RESOURCE_EXHAUSTED|quota|rate.?limit/i.test(err)) {
      var sec = rl && rl.resetAtMs ? Math.ceil((rl.resetAtMs - now) / 1000) : 0;
      if (!(sec > 0)) {
        var m = /약\s*(?:(\d+)분\s*)?(\d+)초/.exec(err);
        sec = m ? (Number(m[1] || 0) * 60 + Number(m[2] || 0)) : 30;
      }
      sec = Math.max(5, Math.min(300, sec));
      out = {
        kind: 'minute',
        title: T('잠깐 너무 자주 물어봤어요'),
        hint: T('무료 키는 1분에 보낼 수 있는 횟수가 정해져 있어요. 약 {wait} 뒤에 다시 시도해 주세요.', { wait: sec >= 60 ? (sec % 60 ? T('{m}분 {s}초', { m: Math.floor(sec / 60), s: sec % 60 }) : T('{m}분', { m: Math.floor(sec / 60) })) : T('{s}초', { s: sec }) }),
        canRetry: true,
        retryAt: now + sec * 1000
      };
    } else if (/시간 ?초과|timed? ?out|abort/i.test(err)) {
      out = { kind: 'timeout', title: T('답이 너무 늦어서 기다리기를 멈췄어요'), hint: T('Google 서버가 붐비면 무료 키는 답이 느려질 수 있어요. 잠시 뒤 다시 시도해 주세요.'), canRetry: true };
    } else if (/\b50[03]\b|overloaded|unavailable|high demand|try again later/i.test(err)) {
      out = { kind: 'busy', title: T('Gemini 서버가 지금 붐벼요'), hint: T('내 키 문제가 아니라 Google 쪽이 바쁜 거예요. 보통 1~2분 뒤면 풀리니 다시 시도해 주세요.'), canRetry: true };
    } else if (/키가 설정되지|키를 먼저|Missing Gemini API key/i.test(err)) {
      out = { kind: 'nokey', title: T('Gemini 키가 아직 연결되지 않았어요'), hint: T('설정의 AI API 키에서 키를 붙여 넣고 연결해 주세요.'), canRetry: false, keyProblem: true };
    } else if (/API.?key|API_KEY|PERMISSION_DENIED|\b40[13]\b|expired/i.test(err)) {
      out = { kind: 'key', title: T('Gemini 키를 쓸 수 없어요'), hint: T('키가 잘못 붙여졌거나 만료 · 삭제됐을 수 있어요. 설정의 AI API 키에서 다시 연결해 주세요.'), canRetry: false, keyProblem: true };
    } else if (/failed to fetch|networkerror|network|네트워크|offline|인터넷/i.test(err)) {
      out = { kind: 'network', title: T('인터넷에 연결할 수 없어요'), hint: T('연결 상태를 확인한 뒤 다시 시도해 주세요.'), canRetry: true };
    } else if (/빈 응답|SAFETY|blocked|RECITATION/i.test(err)) {
      out = { kind: 'empty', title: T('Gemini가 빈 답을 보냈어요'), hint: T('안전 필터 등으로 답이 비었어요. 조금 뒤 다시 시도하거나 내용을 바꿔 보세요.'), canRetry: true };
    } else if (/파싱 실패/.test(err)) {
      out = { kind: 'parse', title: T('Gemini 답을 읽지 못했어요'), hint: T('답의 형식이 잘못 왔어요. 다시 시도해 주세요.'), canRetry: true };
    } else if (/잘렸/.test(err)) {
      out = { kind: 'cut', title: T('답이 길어 중간에 끊겼어요'), hint: T('다시 시도하거나 내용을 나눠 보세요.'), canRetry: true };
    } else {
      out = { kind: 'other', title: T('답을 받지 못했어요'), hint: (err ? '(' + errT(err).slice(0, 120) + ') ' : '') + T('잠시 뒤 다시 시도해 주세요.'), canRetry: true };
    }
    out.line = out.title + ' — ' + out.hint;
    return out;
  }

  // 기다리는 동안 보여 줄 말 (경과 초)
  function waitText(sec) {
    if (sec < 8) return T('Gemini가 생각하는 중…');
    if (sec < 20) return T('Gemini가 생각하는 중… {s}초', { s: sec });
    return T('답이 늦어지고 있어요 ({s}초) — 무료 키는 서버가 붐빌 때 느려질 수 있어요. 1분이 넘으면 멈추고 알려 드릴게요.', { s: sec });
  }

  root.OttSubChatCore = {
    WAIT_LIMIT_MS: WAIT_LIMIT_MS,
    PRACTICE_SCHEMA: PRACTICE_SCHEMA,
    parseJsonLoose: parseJsonLoose,
    formatPracticeReply: formatPracticeReply,
    formatLearnerReply: formatLearnerReply,
    practiceRepairNote: practiceRepairNote,
    askChecked: askChecked,
    nextPacificMidnight: nextPacificMidnight,
    rateLimitFromError: rateLimitFromError,
    describeError: describeError,
    mixedForeignLines: mixedForeignLines,
    repairNote: repairNote,
    waitText: waitText,
    POOL_MAX: POOL_MAX,
    LANG_NAMES: LANG_NAMES,
    // '내 언어'(OttSubI18n 코드) → AI 설명 언어 이름 ('내 언어'가 한국어가 아닌 학습자 — buildRequest msg.explainLang)
    EXPLAIN_LANG_NAMES: { en: 'English', ja: 'Japanese', 'zh-Hans': 'Simplified Chinese', 'zh-Hant': 'Traditional Chinese' },
    langBase: langBase,
    vocabText: vocabText,
    cleanPool: cleanPool,
    practiceMode: practiceMode,
    vocabContext: vocabContext,
    practicePool: practicePool,
    poolContext: poolContext,
    levelNote: levelNote,
    quizLevelNote: quizLevelNote,
    practiceRules: practiceRules,
    toContents: toContents,
    buildRequest: buildRequest
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
