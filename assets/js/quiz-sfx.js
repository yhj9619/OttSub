/*
 * OttSub quiz sound effects (window.OttSubSfx)
 * - PC 확장(extension/src/lib/) ↔ Pages(OttSub/assets/js/) 동일 파일 유지
 * - 오디오 파일 없이 Web Audio API로 짧은 효과음을 합성 (CSP·패키지 용량 영향 없음)
 * - ON/OFF는 기기별 localStorage(ottsub_quiz_sfx_v1)에 저장, 기본값 ON
 */
(function (global) {
  'use strict';

  var LS_KEY = 'ottsub_quiz_sfx_v1';
  var MASTER_VOLUME = 0.16;
  var ctx = null;

  function isEnabled() {
    try {
      return global.localStorage.getItem(LS_KEY) !== 'off';
    } catch (_) {
      return true;
    }
  }

  function setEnabled(on) {
    try {
      global.localStorage.setItem(LS_KEY, on ? 'on' : 'off');
    } catch (_) {}
  }

  function getCtx() {
    var AC = global.AudioContext || global.webkitAudioContext;
    if (!AC) return null;
    if (!ctx) {
      try { ctx = new AC(); } catch (_) { ctx = null; }
    }
    if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
      try { ctx.resume(); } catch (_) {}
    }
    return ctx;
  }

  // freq(Hz), start(sec offset), dur(sec), type, peak gain(0~1)
  function tone(ac, out, freq, start, dur, type, peak) {
    var t0 = ac.currentTime + start;
    var osc = ac.createOscillator();
    var g = ac.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, t0);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak || 1), t0 + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t0);
    osc.stop(t0 + dur + 0.02);
  }

  var PATTERNS = {
    // 밝게 올라가는 "딩-동"
    correct: function (ac, out) {
      tone(ac, out, 880, 0, 0.16, 'sine', 0.9);       // A5
      tone(ac, out, 1318.5, 0.09, 0.26, 'sine', 0.9); // E6
    },
    // 낮고 부드럽게 내려가는 두 음 (거슬리지 않도록 triangle)
    wrong: function (ac, out) {
      tone(ac, out, 311.1, 0, 0.17, 'triangle', 0.9);    // Eb4
      tone(ac, out, 233.1, 0.13, 0.28, 'triangle', 0.9); // Bb3
    },
    // 짝 맞추기 1쌍 성공 등 짧은 확인음
    tick: function (ac, out) {
      tone(ac, out, 1046.5, 0, 0.11, 'sine', 0.7); // C6
    },
    // 퀴즈 완료 아르페지오
    complete: function (ac, out) {
      tone(ac, out, 523.25, 0, 0.18, 'sine', 0.8);    // C5
      tone(ac, out, 659.25, 0.1, 0.18, 'sine', 0.8);  // E5
      tone(ac, out, 783.99, 0.2, 0.18, 'sine', 0.8);  // G5
      tone(ac, out, 1046.5, 0.3, 0.42, 'sine', 0.85); // C6
    }
  };

  // force: 설정과 무관하게 재생 (설정 화면 미리듣기용)
  function play(name, force) {
    if (!force && !isEnabled()) return;
    var pattern = PATTERNS[name];
    if (!pattern) return;
    var ac = getCtx();
    if (!ac) return;
    try {
      var out = ac.createGain();
      out.gain.value = MASTER_VOLUME;
      out.connect(ac.destination);
      pattern(ac, out);
    } catch (_) {}
  }

  // 체크박스 하나를 효과음 설정에 연결 (켜는 순간 미리듣기)
  function bindToggle(input) {
    if (!input) return;
    input.checked = isEnabled();
    input.addEventListener('change', function () {
      setEnabled(input.checked);
      if (input.checked) play('correct', true);
    });
  }

  // ===== 퀴즈 자동 발음 설정 (기기별, 기본 모두 ON) =====
  var LS_PREFS = 'ottsub_quiz_sound_prefs_v1';
  var PREF_DEFAULTS = {
    dictationAutoPlay: true,   // 듣고 고르기(옛 받아쓰기): 문제 나올 때 원어 자동 재생 (Pages)
    speakAutoPlay: true,       // 말하기: 문제 나올 때 원어 자동 재생
    scrambleReadAnswer: true,  // 문장 순서: 정답 확인하면 문장 읽어주기 (오답 포함)
    mcReadAnswer: true         // 4지선다: 답을 고르면 넘어가기 전에 원어 읽어주기 (Pages)
  };

  function loadPrefs() {
    try {
      var raw = global.localStorage.getItem(LS_PREFS);
      var parsed = raw ? JSON.parse(raw) : null;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (_) {
      return {};
    }
  }

  function getPref(key) {
    var p = loadPrefs();
    if (typeof p[key] === 'boolean') return p[key];
    return PREF_DEFAULTS.hasOwnProperty(key) ? PREF_DEFAULTS[key] : true;
  }

  function setPref(key, on) {
    var p = loadPrefs();
    p[key] = Boolean(on);
    try { global.localStorage.setItem(LS_PREFS, JSON.stringify(p)); } catch (_) {}
  }

  function bindPrefToggle(input, key) {
    if (!input) return;
    input.checked = getPref(key);
    input.addEventListener('change', function () { setPref(key, input.checked); });
  }

  global.OttSubSfx = {
    play: play,
    isEnabled: isEnabled,
    setEnabled: setEnabled,
    bindToggle: bindToggle,
    getPref: getPref,
    setPref: setPref,
    bindPrefToggle: bindPrefToggle
  };
})(typeof window !== 'undefined' ? window : globalThis);
