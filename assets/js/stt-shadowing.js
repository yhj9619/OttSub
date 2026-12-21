(function (global) {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };

  var activeRecognition = null;
  var activeStopCb = null;

  var STT_LOCALE_MAP = {
    zh: 'zh-CN',
    'zh-Hans': 'zh-CN',
    'zh-Hant': 'zh-TW',
    ja: 'ja-JP',
    en: 'en-US',
    es: 'es-ES',
    fr: 'fr-FR',
    de: 'de-DE',
    pt: 'pt-BR',
    it: 'it-IT',
    ru: 'ru-RU',
    vi: 'vi-VN',
    th: 'th-TH',
    id: 'id-ID',
    ko: 'ko-KR'
  };

  function getSpeechRecognitionCtor() {
    return global.SpeechRecognition || global.webkitSpeechRecognition || null;
  }

  function isSupported() {
    return Boolean(getSpeechRecognitionCtor());
  }

  function isIosStandalone() {
    try {
      var ua = navigator.userAgent || '';
      var isIos = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      var standalone = (global.matchMedia && global.matchMedia('(display-mode: standalone)').matches) || Boolean(navigator.standalone);
      return isIos && standalone;
    } catch (_) {
      return false;
    }
  }

  function getSttLocale(lang) {
    var key = String(lang || '').trim();
    return STT_LOCALE_MAP[key] || STT_LOCALE_MAP[key.toLowerCase()] || 'en-US';
  }

  function stopActive() {
    if (activeRecognition) {
      try { activeRecognition.abort(); } catch (_) {}
      activeRecognition = null;
    }
    if (typeof activeStopCb === 'function') {
      try { activeStopCb(); } catch (_) {}
      activeStopCb = null;
    }
  }

  function hasCjkChars(text) {
    return /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af]/.test(String(text || ''));
  }

  function stripPunctuationAndSpaces(str) {
    return String(str || '')
      .toLowerCase()
      .replace(/[\s\u3000.,!?;:'"“”‘’()\[\]{}《》〈〉「」『』【】、。！？，；：·\-—_~～/\\]+/g, '');
  }

  function tokenizeWords(str) {
    var cleaned = String(str || '')
      .toLowerCase()
      .replace(/[.,!?;:'"“”‘’()\[\]{}<>/\\\-—_~]+/g, ' ')
      .trim();
    if (!cleaned) return [];
    return cleaned.split(/\s+/).filter(Boolean);
  }

  function tokenizeForDiff(str, lang) {
    var s = String(str || '').trim();
    var l = String(lang || '').toLowerCase();
    var isCjk = l === 'zh' || l === 'zh-hans' || l === 'zh-hant' || l === 'ja' || l === 'ko' || hasCjkChars(s);
    if (isCjk) {
      var norm = stripPunctuationAndSpaces(s);
      return norm ? norm.split('') : [];
    }
    return tokenizeWords(s);
  }

  function computeLcsHits(targetTokens, spokenTokens) {
    var n = targetTokens.length;
    var m = spokenTokens.length;
    if (n === 0) return [];
    var dp = [];
    for (var i = 0; i <= n; i++) {
      dp.push(new Array(m + 1).fill(0));
    }
    for (var r = 1; r <= n; r++) {
      for (var c = 1; c <= m; c++) {
        if (targetTokens[r - 1] === spokenTokens[c - 1]) {
          dp[r][c] = dp[r - 1][c - 1] + 1;
        } else {
          dp[r][c] = dp[r - 1][c] >= dp[r][c - 1] ? dp[r - 1][c] : dp[r][c - 1];
        }
      }
    }
    var hits = new Array(n).fill(false);
    var ti = n;
    var si = m;
    while (ti > 0 && si > 0) {
      if (targetTokens[ti - 1] === spokenTokens[si - 1]) {
        hits[ti - 1] = true;
        ti--;
        si--;
      } else if (dp[ti - 1][si] >= dp[ti][si - 1]) {
        ti--;
      } else {
        si--;
      }
    }
    return hits;
  }

  function evaluateSpeech(targetText, spokenText, lang) {
    var targetTokens = tokenizeForDiff(targetText, lang);
    var spokenTokens = tokenizeForDiff(spokenText, lang);
    if (targetTokens.length === 0) {
      return {
        score: 0,
        grade: 'retry',
        gradeLabel: T('다시 도전해 보세요'),
        targetDiff: [],
        spokenText: String(spokenText || '').trim()
      };
    }

    var hits = computeLcsHits(targetTokens, spokenTokens);
    var hitCount = 0;
    var diff = [];
    for (var i = 0; i < targetTokens.length; i++) {
      if (hits[i]) hitCount++;
      diff.push({ text: targetTokens[i], hit: hits[i] });
    }

    var score = Math.round((hitCount / targetTokens.length) * 100);
    var isRepeatOfTarget = false;
    if (targetTokens.length <= 2 && hitCount === targetTokens.length && spokenTokens.length > 0) {
      isRepeatOfTarget = spokenTokens.every(function (tk) {
        return targetTokens.indexOf(tk) !== -1;
      });
    }
    var lengthLimit = targetTokens.length === 1 ? 4 : targetTokens.length * 1.6;
    if (!isRepeatOfTarget && spokenTokens.length > lengthLimit && score > 20) {
      var extraPenalty = Math.min(20, Math.round(((spokenTokens.length - targetTokens.length) / targetTokens.length) * 10));
      score = Math.max(0, score - extraPenalty);
    }

    var grade = 'retry';
    var gradeLabel = T('조금 더 또렷하게 말해 보세요');
    if (score >= 85) {
      grade = 'perfect';
      gradeLabel = T('완벽해요! 🎉');
    } else if (score >= 60) {
      grade = 'good';
      gradeLabel = T('좋아요! 👍');
    }

    return {
      score: score,
      grade: grade,
      gradeLabel: gradeLabel,
      targetDiff: diff,
      spokenText: String(spokenText || '').trim(),
      isCjk: hasCjkChars(targetText) || /^(zh|ja|ko)/i.test(String(lang || ''))
    };
  }

  function evaluateBestAlternative(targetText, candidates, lang) {
    var list = Array.isArray(candidates) ? candidates : [candidates];
    var seen = {};
    var unique = [];
    for (var i = 0; i < list.length; i++) {
      var s = String(list[i] || '').trim();
      if (!s || seen[s]) continue;
      seen[s] = true;
      unique.push(s);
    }
    if (unique.length === 0) return evaluateSpeech(targetText, '', lang);
    var best = evaluateSpeech(targetText, unique[0], lang);
    for (var j = 1; j < unique.length; j++) {
      var cur = evaluateSpeech(targetText, unique[j], lang);
      if (cur.score > best.score) best = cur;
    }
    return best;
  }

  function clearEl(el) {
    while (el.firstChild) el.removeChild(el.firstChild);
  }

  function createPanel(opts) {
    var targetText = String((opts && opts.targetText) || '').trim();
    var lang = (opts && opts.lang) || 'en';
    var speakFn = opts && opts.speakFn;
    var onClose = opts && opts.onClose;
    var onScored = opts && opts.onScored;

    var panel = document.createElement('div');
    panel.className = 'stt-panel';

    var topRow = document.createElement('div');
    topRow.className = 'stt-top-row';

    var btnGroup = document.createElement('div');
    btnGroup.className = 'stt-btn-group';

    if (typeof speakFn === 'function') {
      var listenBtn = document.createElement('button');
      listenBtn.type = 'button';
      listenBtn.className = 'btn btn-sm';
      listenBtn.textContent = T('🔊 먼저 듣기');
      listenBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        speakFn(targetText, lang);
      });
      btnGroup.appendChild(listenBtn);
    }

    if (opts && opts.prevBtn) {
      btnGroup.appendChild(opts.prevBtn);
    }

    var recBtn = document.createElement('button');
    recBtn.type = 'button';
    recBtn.className = 'btn btn-sm btn-primary stt-rec-btn';
    recBtn.textContent = T('🎙️ 따라 말하기');
    btnGroup.appendChild(recBtn);

    if (opts && opts.nextBtn) {
      btnGroup.appendChild(opts.nextBtn);
    }

    topRow.appendChild(btnGroup);

    if (typeof onClose === 'function') {
      var closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'stt-close-btn';
      closeBtn.title = T('말하기 패널 닫기');
      closeBtn.textContent = '✕';
      closeBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        stopActive();
        onClose();
      });
      topRow.appendChild(closeBtn);
    }

    panel.appendChild(topRow);

    var statusEl = document.createElement('div');
    statusEl.className = 'stt-status';
    var isSingleToken = tokenizeForDiff(targetText, lang).length === 1;
    if (!isSupported()) {
      recBtn.disabled = true;
      statusEl.textContent = isIosStandalone()
        ? T('iOS 홈 화면 앱에서는 음성 인식이 제한될 수 있습니다. Safari 브라우저에서 열어 이용해 주세요.')
        : T('현재 브라우저에서는 음성 인식(STT)을 지원하지 않습니다. Chrome·Edge 또는 iOS Safari를 이용해 주세요.');
    } else if (isSingleToken) {
      statusEl.textContent = T('💡 1글자 단어는 천천히 길게 발음하거나 2번 연속 말해 보세요 ({locale})', { locale: getSttLocale(lang) });
    } else {
      statusEl.textContent = T('언어: {locale} · 버튼을 누르고 원문을 따라 읽어 보세요.', { locale: getSttLocale(lang) });
    }
    panel.appendChild(statusEl);

    var resultEl = document.createElement('div');
    resultEl.className = 'stt-result is-hidden';
    panel.appendChild(resultEl);

    var listening = false;
    var myRec = null;

    function setIdleUi() {
      listening = false;
      myRec = null;
      recBtn.classList.remove('is-listening');
      recBtn.textContent = T('🎙️ 따라 말하기');
    }

    function renderResult(spokenCandidates) {
      clearEl(resultEl);
      resultEl.classList.remove('is-hidden');
      var ev = evaluateBestAlternative(targetText, spokenCandidates, lang);

      var scoreRow = document.createElement('div');
      scoreRow.className = 'stt-score-row';
      var badge = document.createElement('span');
      badge.className = 'stt-score-badge is-' + ev.grade;
      badge.textContent = T('일치도 {score}% · {grade}', { score: ev.score, grade: ev.gradeLabel });
      scoreRow.appendChild(badge);
      resultEl.appendChild(scoreRow);

      var stack = document.createElement('div');
      stack.className = 'stt-compare-stack';

      var targetBox = document.createElement('div');
      targetBox.className = 'stt-compare-box is-target';
      var targetLbl = document.createElement('div');
      targetLbl.className = 'stt-compare-label';
      targetLbl.textContent = T('🎯 정답 원문');
      var diffRow = document.createElement('div');
      diffRow.className = 'stt-diff-row';
      var sep = ev.isCjk ? '' : ' ';
      ev.targetDiff.forEach(function (tok, idx) {
        if (idx > 0 && sep) diffRow.appendChild(document.createTextNode(sep));
        var sp = document.createElement('span');
        sp.className = tok.hit ? 'stt-diff-hit' : 'stt-diff-miss';
        sp.textContent = tok.text;
        diffRow.appendChild(sp);
      });
      targetBox.appendChild(targetLbl);
      targetBox.appendChild(diffRow);
      stack.appendChild(targetBox);

      var spokenBox = document.createElement('div');
      spokenBox.className = 'stt-compare-box is-spoken';
      var spokenLbl = document.createElement('div');
      spokenLbl.className = 'stt-compare-label';
      spokenLbl.textContent = T('🎙️ 내가 말한 내용');
      var spokenTxt = document.createElement('div');
      spokenTxt.className = 'stt-spoken-text';
      spokenTxt.textContent = ev.spokenText || T('(인식된 내용 없음)');
      spokenBox.appendChild(spokenLbl);
      spokenBox.appendChild(spokenTxt);
      stack.appendChild(spokenBox);

      resultEl.appendChild(stack);
      if (typeof onScored === 'function') {
        try { onScored(ev); } catch (_) {}
      }
    }

    recBtn.addEventListener('click', function (e) {
      e.stopPropagation();
      var Ctor = getSpeechRecognitionCtor();
      if (!Ctor) return;

      if (listening && myRec) {
        try { myRec.stop(); } catch (_) {}
        return;
      }

      stopActive();
      if (global.speechSynthesis) {
        try { global.speechSynthesis.cancel(); } catch (_) {}
      }

      var rec = new Ctor();
      rec.lang = getSttLocale(lang);
      rec.interimResults = true;
      rec.continuous = false;
      rec.maxAlternatives = 5;

      listening = true;
      myRec = rec;
      activeRecognition = rec;
      activeStopCb = setIdleUi;

      recBtn.classList.add('is-listening');
      recBtn.textContent = T('⏹ 듣는 중...');
      statusEl.textContent = T('지금 말씀하세요... ({locale})', { locale: rec.lang });
      var listeningText = statusEl.textContent; // 끝날 때 아직 이 안내 그대로면(오류 안내로 안 바뀌었으면) '인식 없음'

      var finalAlts = [];
      var lastInterimAlts = [];

      rec.onresult = function (event) {
        var interimAlts = [];
        for (var i = event.resultIndex; i < event.results.length; i++) {
          var resItem = event.results[i];
          if (resItem.isFinal) {
            for (var a = 0; a < resItem.length; a++) {
              var ft = resItem[a] && resItem[a].transcript ? resItem[a].transcript.trim() : '';
              if (ft) finalAlts[a] = ((finalAlts[a] || '') + ' ' + ft).trim();
            }
          } else {
            for (var b = 0; b < resItem.length; b++) {
              var it = resItem[b] && resItem[b].transcript ? resItem[b].transcript.trim() : '';
              if (it) interimAlts[b] = ((interimAlts[b] || '') + ' ' + it).trim();
            }
          }
        }
        if (interimAlts.length > 0) {
          lastInterimAlts = interimAlts;
        }
        var preview = (finalAlts[0] || interimAlts[0] || '').trim();
        if (preview) {
          statusEl.textContent = T('인식 중: "{text}"', { text: preview });
        }
      };

      rec.onerror = function (event) {
        var errCode = event && event.error ? String(event.error) : '';
        if (errCode === 'not-allowed' || errCode === 'service-not-allowed') {
          statusEl.textContent = isIosStandalone()
            ? T('iOS 홈 화면 앱에서는 마이크가 차단될 수 있습니다. Safari 브라우저에서 열어 주세요.')
            : T('마이크 권한이 차단되어 있습니다. 브라우저 사이트 설정에서 마이크를 허용해 주세요. (방법: 설정 › 소리 › 마이크 권한)');
        } else if (errCode === 'no-speech') {
          statusEl.textContent = T('음성이 감지되지 않았습니다. 조금 더 크게 다시 말해 보세요.');
        } else if (errCode !== 'aborted') {
          statusEl.textContent = T('음성 인식 오류 ({code})', { code: errCode || 'unknown' });
        }
      };

      rec.onend = function () {
        if (activeRecognition === rec) {
          activeRecognition = null;
          activeStopCb = null;
        }
        setIdleUi();
        var finalList = finalAlts.filter(Boolean);
        var interimList = lastInterimAlts.filter(Boolean);
        var candidates = finalList.length > 0 ? finalList : interimList;
        if (candidates.length > 0) {
          statusEl.textContent = T('채점 완료 · 다시 누르면 재도전합니다.');
          renderResult(candidates);
        } else if (statusEl.textContent === listeningText) {
          statusEl.textContent = T('인식된 문장이 없습니다. 다시 시도해 보세요.');
        }
      };

      try {
        rec.start();
      } catch (err) {
        setIdleUi();
        statusEl.textContent = T('음성 인식을 시작할 수 없습니다: {err}', { err: (err && err.message) || T('오류') });
      }
    });

    return panel;
  }

  global.OttSubStt = {
    isSupported: isSupported,
    isIosStandalone: isIosStandalone,
    getSttLocale: getSttLocale,
    evaluateSpeech: evaluateSpeech,
    stopActive: stopActive,
    createPanel: createPanel
  };
})(window);
