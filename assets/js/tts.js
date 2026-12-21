/*
 * OttSub Pages TTS helper (window.OttSubTts) — Pages 전용 (study.html · settings.html)
 * 모바일(특히 안드로이드 Chrome/PWA, 삼성 기기)에서 Web Speech 발음이 조용히 실패하는 문제 보완:
 *  - 재생 중일 때만 cancel() (cancel 직후 speak가 씹히는 Chrome 계열 버그 회피)
 *  - paused 상태로 멈춘 엔진 resume()
 *  - 언어에 맞는 voice를 명시적으로 선택, utterance 참조 유지(GC로 onend 누락 방지)
 *  - 음성 없음/재생 실패 시 사용자에게 1회 안내 (setNotifier로 페이지 토스트 연결)
 *  - diagnose(): 설정 화면 "발음 테스트"용 기기 음성 진단
 */
(function (global) {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };

  var synth = global.speechSynthesis || null;
  var voices = [];
  var notifier = null;
  var notified = {};
  var current = null; // GC 방지용 현재 utterance 참조

  var LANG_NAMES = {
    zh: T('중국어'), ja: T('일본어'), en: T('영어'), es: T('스페인어'), fr: T('프랑스어'),
    de: T('독일어'), it: T('이탈리아어'), pt: T('포르투갈어'), ru: T('러시아어'), ko: T('한국어'),
    vi: T('베트남어'), th: T('태국어'), id: T('인도네시아어')
  };

  function isSupported() {
    return !!(synth && typeof global.SpeechSynthesisUtterance === 'function');
  }

  function refreshVoices() {
    if (!synth) return voices;
    try {
      var v = synth.getVoices();
      if (v && v.length) voices = v;
    } catch (_) {}
    return voices;
  }

  if (synth) {
    refreshVoices();
    try {
      if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', refreshVoices);
      else synth.onvoiceschanged = refreshVoices;
    } catch (_) {}
  }

  function normLocale(l) {
    return String(l || '').trim().replace(/_/g, '-').toLowerCase();
  }

  function langName(locale) {
    var base = normLocale(locale).split('-')[0];
    return LANG_NAMES[base] || locale;
  }

  function pickVoice(locale) {
    var want = normLocale(locale);
    if (!want) return null;
    var base = want.split('-')[0];
    var list = refreshVoices();
    var exact = null;
    var partial = null;
    for (var i = 0; i < list.length; i++) {
      var vl = normLocale(list[i].lang);
      if (vl === want) {
        if (!exact || (list[i].localService && !exact.localService)) exact = list[i];
      } else if (!partial && vl.split('-')[0] === base) {
        partial = list[i];
      }
    }
    // 중국어 간체/번체는 서로 대체 가능 (zh-TW 음성이 없으면 zh-CN이라도 사용)
    return exact || partial || null;
  }

  function hasVoiceFor(locale) {
    return !!pickVoice(locale);
  }

  function notifyOnce(key, msg) {
    if (notified[key]) return;
    notified[key] = true;
    if (typeof notifier === 'function') {
      try { notifier(msg); } catch (_) {}
    }
  }

  function setNotifier(fn) {
    notifier = typeof fn === 'function' ? fn : null;
  }

  function speak(text, locale, onEnd) {
    var done = false;
    var finish = function () {
      if (done) return;
      done = true;
      if (typeof onEnd === 'function') onEnd();
    };
    if (!text) { finish(); return; }
    if (!isSupported()) {
      notifyOnce('unsupported', T('🔇 이 브라우저는 발음 재생을 지원하지 않습니다. Chrome에서 열어 주세요.'));
      finish();
      return;
    }
    try {
      if (synth.speaking || synth.pending) synth.cancel();
      if (synth.paused) synth.resume();

      var u = new global.SpeechSynthesisUtterance(String(text));
      u.lang = locale || 'en-US';
      u.rate = 0.95;
      var voice = pickVoice(u.lang);
      if (voice) {
        // voice 지정이 실패해도 lang만으로 재생은 계속
        try { u.voice = voice; } catch (_) {}
      } else if (refreshVoices().length > 0) {
        notifyOnce('novoice:' + normLocale(u.lang).split('-')[0],
          T('🔇 이 기기에 {lang} 음성이 없어 재생되지 않을 수 있어요. 설정 → 🔊 소리 → 발음 테스트에서 확인해 주세요.', { lang: langName(u.lang) }));
      }

      var started = false;
      u.onstart = function () { started = true; };
      u.onend = function () { if (current === u) current = null; finish(); };
      u.onerror = function (ev) {
        if (current === u) current = null;
        var code = ev && ev.error ? String(ev.error) : '';
        if (code && code !== 'interrupted' && code !== 'canceled') {
          notifyOnce('err:' + code,
            T('🔇 발음 재생 실패 ({code}). 설정 → 🔊 소리 → 발음 테스트에서 기기 음성을 확인해 주세요.', { code: code }));
        }
        finish();
      };
      current = u;
      synth.speak(u);

      // 일부 안드로이드에서 엔진이 멈춘 채 시작하지 않는 경우 한 번 깨워줌
      setTimeout(function () {
        if (!started && current === u && synth.paused) {
          try { synth.resume(); } catch (_) {}
        }
      }, 700);
      setTimeout(finish, Math.min(20000, 4000 + String(text).length * 180));
    } catch (_) {
      finish();
    }
  }

  // 설정 화면용 진단: voices가 비동기로 로드되는 브라우저를 위해 최대 waitMs 대기
  function diagnose(waitMs) {
    return new Promise(function (resolve) {
      var build = function () {
        var list = refreshVoices();
        resolve({
          supported: isSupported(),
          voiceCount: list.length,
          voices: list.map(function (v) {
            return { name: v.name, lang: v.lang, local: !!v.localService, isDefault: !!v["default"] };
          }),
          hasVoiceFor: hasVoiceFor,
          userAgent: String(global.navigator && global.navigator.userAgent || '')
        });
      };
      if (!isSupported() || refreshVoices().length > 0) { build(); return; }
      var settled = false;
      var onChange = function () { if (!settled && refreshVoices().length > 0) { settled = true; build(); } };
      try {
        if (typeof synth.addEventListener === 'function') synth.addEventListener('voiceschanged', onChange);
      } catch (_) {}
      setTimeout(function () { if (!settled) { settled = true; build(); } }, waitMs || 1500);
    });
  }

  global.OttSubTts = {
    isSupported: isSupported,
    speak: speak,
    hasVoiceFor: hasVoiceFor,
    pickVoice: pickVoice,
    diagnose: diagnose,
    setNotifier: setNotifier,
    langName: langName
  };
})(window);
