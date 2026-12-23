// 💬 Gemini 채팅의 🎤 말하기 입력 · 🔊 답 듣기 (영상 사이드바 · 분리 자막 창 · 단어장 서랍 공용)
// - 🎤: Web Speech API 받아쓰기. 알아들은 글은 입력칸에 넣기만 하고 보내기는 사용자가(잘못 들은 글 확인용).
//   인식 언어는 버튼 옆 언어 칩으로 원어 ↔ 한국어 (storage.local chatMicKo, 세 채팅 공유).
// - 🔊: 답 말풍선의 외국어 부분만 골라 읽음(한국어 설명 · 병음 · 이모지 빼고).
// 말하기 퀴즈의 stt-shadowing.js는 Pages와 같은 파일로 유지해야 해서 따로 둔다. 순수 DOM (innerHTML 없음).
(function () {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };
  if (window.OttSubChatVoice) return;

  const LOCALE = {
    zh: 'zh-CN', 'zh-hans': 'zh-CN', 'zh-cn': 'zh-CN', 'zh-hant': 'zh-TW', 'zh-tw': 'zh-TW', 'zh-hk': 'zh-HK',
    ja: 'ja-JP', ko: 'ko-KR', en: 'en-US', es: 'es-ES', fr: 'fr-FR', de: 'de-DE', pt: 'pt-BR', it: 'it-IT',
    ru: 'ru-RU', vi: 'vi-VN', th: 'th-TH', id: 'id-ID', in: 'id-ID', ms: 'ms-MY', ar: 'ar-SA', tr: 'tr-TR',
    nl: 'nl-NL', pl: 'pl-PL', hi: 'hi-IN', he: 'he-IL', iw: 'he-IL', el: 'el-GR', sv: 'sv-SE', uk: 'uk-UA'
  };
  // 말이 끊기면 저절로 멈춤: 말한 뒤 4초 조용하면, 누르고 7초 동안 아무 말도 없으면
  const SILENCE_MS = 4000;
  const START_SILENCE_MS = 7000;
  const SHORT = { zh: '中', ja: '日', ko: N_('한'), en: 'EN', es: 'ES', fr: 'FR', de: 'DE', pt: 'PT', it: 'IT', ru: 'RU', vi: 'VI', th: 'TH', ar: 'AR', ms: 'MS', id: 'ID' };


  function baseLang(v) {
    return String(v || '').toLowerCase().split(/[-_]/)[0];
  }

  function localeFor(lang) {
    const k = String(lang || '').toLowerCase();
    if (!k) return 'en-US';
    return LOCALE[k] || LOCALE[baseLang(k)] || k;
  }

  function shortLabel(lang) {
    const b = baseLang(lang);
    return (b === 'ko' ? T(SHORT.ko) : SHORT[b]) || (b ? b.toUpperCase().slice(0, 3) : T('원어'));
  }

  function recCtor(win) {
    const w = win || window;
    return w.SpeechRecognition || w.webkitSpeechRecognition || window.SpeechRecognition || window.webkitSpeechRecognition || null;
  }

  // 확장과 Pages(assets/)가 같은 파일 — 확장은 chrome.storage.local, Pages는 localStorage
  const HAS_CHROME = typeof chrome !== 'undefined' && Boolean(chrome && chrome.storage && chrome.storage.local);
  const LS_MIC_KO = 'ottsub_chat_mic_ko_v1';
  let micKo = false;
  if (!HAS_CHROME) {
    try { micKo = localStorage.getItem(LS_MIC_KO) === '1'; } catch (_) {}
  }
  if (HAS_CHROME) try {
    chrome.storage.local.get('chatMicKo', (d) => {
      void chrome.runtime.lastError;
      micKo = Boolean(d && d.chatMicKo);
      document.dispatchEvent(new CustomEvent('ottsub:chat-mic-lang'));
    });
    chrome.storage.onChanged.addListener((ch, area) => {
      if (area === 'local' && ch.chatMicKo) {
        micKo = Boolean(ch.chatMicKo.newValue);
        document.dispatchEvent(new CustomEvent('ottsub:chat-mic-lang'));
      }
    });
  } catch (_) {}

  // 영상 사이트가 Permissions-Policy로 마이크를 막았는지 (막혔으면 자물쇠에서 허용해도 안 됨)
  function micAllowedBySite(doc) {
    try {
      const pol = doc.permissionsPolicy || doc.featurePolicy;
      if (pol && typeof pol.allowsFeature === 'function') return pol.allowsFeature('microphone');
    } catch (_) {}
    return true;
  }

  // 🎤 버튼 + 언어 칩을 만들어 host에 붙임
  // opts: { input, getLang(), onStart(), onText(), toast(msg), cls: 접두어('ss-chat' | 'vchat') }
  function attachMic(host, opts) {
    const o = opts || {};
    const doc = host.ownerDocument || document;
    const pre = o.cls || 'vchat';
    const wrap = doc.createElement('div');
    wrap.className = `${pre}-mic-wrap`;
    const mic = doc.createElement('button');
    mic.type = 'button';
    mic.className = `${pre}-mic`;
    mic.textContent = '🎤';
    mic.setAttribute('aria-pressed', 'false');
    const lang = doc.createElement('button');
    lang.type = 'button';
    lang.className = `${pre}-mic-lang`;
    wrap.appendChild(mic);
    wrap.appendChild(lang);
    host.appendChild(wrap);

    let rec = null;
    let recWin = null; // 인식을 만든 창 (분리 자막 창이 닫히면 인식도 사라져 onend가 안 옴)
    let base = '';
    let finalText = '';
    let written = null; // 마지막으로 입력칸에 넣은 글 — 다르면 사용자가 보냈거나 고친 것
    let silenceTimer = null;
    let heard = false;

    function armSilence(ms) {
      clearTimeout(silenceTimer);
      silenceTimer = setTimeout(() => {
        silenceTimer = null;
        if (!rec) return;
        if (!heard && o.toast) o.toast(T('말소리가 없어 듣기를 멈췄어요. 다시 누르고 말해 보세요.'));
        stop();
      }, ms);
    }

    const targetLang = () => (o.getLang && o.getLang()) || '';
    const recLang = () => (micKo || !targetLang() ? 'ko' : targetLang());

    function syncLabels() {
      const t = targetLang();
      lang.textContent = micKo || !t ? T('한') : shortLabel(t);
      lang.title = t
        ? T('말하기 인식 언어: {v} — 눌러서 {v2}로 바꾸기', { v: micKo ? T('한국어') : T('원어'), v2: micKo ? T('원어') : T('한국어') })
        : T('말하기 인식 언어: 한국어 (채팅 언어를 알 수 없어 한국어로 인식)');
      lang.disabled = !t;
      if (!rec) mic.title = recCtor(mic.ownerDocument.defaultView) ? T('말해서 입력 ({v}) — 알아들은 글은 입력칸에 들어가고, 확인 뒤 보내세요', { v: recLang() === 'ko' ? T('한국어') : shortLabel(recLang()) }) : T('이 브라우저는 음성 인식을 지원하지 않습니다');
    }

    // 듣는 동안 입력칸이 바뀌었으면(보내기로 비워짐 · 직접 고침) 지금 글을 새 바탕으로 — 보낸 글이 다시 채워지지 않게
    function rebaseIfChanged() {
      const inp = o.input;
      if (!inp || written === null || inp.value === written) return false;
      base = inp.value;
      finalText = '';
      written = null;
      return true;
    }

    function setInput(extra) {
      const inp = o.input;
      if (!inp) return;
      const joiner = base && !/\s$/.test(base) ? (/^(zh|ja|th)$/.test(baseLang(recLang())) ? '' : ' ') : '';
      inp.value = base + joiner + extra;
      written = inp.value;
      try { inp.scrollTop = inp.scrollHeight; } catch (_) {}
      if (o.onText) o.onText();
    }

    function stop() {
      if (rec) {
        try { rec.stop(); } catch (_) {}
      }
    }

    function finish() {
      clearTimeout(silenceTimer);
      silenceTimer = null;
      rec = null;
      mic.classList.remove('is-on');
      mic.setAttribute('aria-pressed', 'false');
      mic.textContent = '🎤';
      syncLabels();
      try { o.input && o.input.focus(); } catch (_) {}
    }

    mic.addEventListener('click', () => {
      if (rec) {
        if (recWin && recWin.closed) { finish(); return; }
        return stop();
      }
      // 사이드바가 분리 자막 창으로 옮겨졌을 수 있어 만든 때가 아니라 지금 버튼이 있는 창을 씀
      recWin = mic.ownerDocument.defaultView || window;
      const Ctor = recCtor(recWin);
      if (!Ctor) {
        if (o.toast) o.toast(T('이 브라우저는 음성 인식을 지원하지 않습니다. Chrome · Edge에서 써 주세요.'));
        return;
      }
      if (!micAllowedBySite(mic.ownerDocument)) {
        if (o.toast) o.toast(T('이 사이트는 마이크 사용을 막아 두었어요. 단어장 페이지의 💬 Gemini 채팅에서는 🎤를 쓸 수 있습니다.'));
        return;
      }
      try {
        rec = new Ctor();
      } catch (_) {
        rec = null;
        if (o.toast) o.toast(T('음성 인식을 시작하지 못했습니다.'));
        return;
      }
      rec.lang = localeFor(recLang());
      rec.continuous = true;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      base = o.input ? o.input.value : '';
      finalText = '';
      written = null;
      rec.onresult = (e) => {
        heard = true;
        armSilence(SILENCE_MS);
        rebaseIfChanged();
        let interim = '';
        for (let i = e.resultIndex; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        setInput(finalText + interim);
      };
      rec.onerror = (e) => {
        const err = e && e.error;
        const msg = err === 'not-allowed' || err === 'service-not-allowed'
          ? T('마이크 권한이 필요합니다. 주소창 왼쪽 자물쇠(사이트 설정)에서 마이크를 허용해 주세요. 자세한 방법은 설정 › 소리 › 마이크 권한에 있어요.')
          : err === 'no-speech' ? (heard ? '' : T('말소리를 듣지 못했어요. 다시 눌러 말해 보세요.'))
            : err === 'audio-capture' ? T('마이크를 찾지 못했습니다.')
              : err === 'network' ? T('음성 인식 서버에 연결하지 못했습니다.')
                : err === 'language-not-supported' ? T('이 언어는 음성 인식을 지원하지 않습니다.')
                  : err === 'aborted' ? '' : T('음성 인식 중 오류가 났습니다.');
        if (msg && o.toast) o.toast(msg);
      };
      rec.onend = () => {
        rebaseIfChanged();
        if (finalText) setInput(finalText);
        written = null;
        finish();
      };
      try {
        rec.start();
      } catch (_) {
        finish();
        return;
      }
      mic.classList.add('is-on');
      mic.setAttribute('aria-pressed', 'true');
      mic.textContent = '⏹';
      mic.title = T('듣는 중… 말을 멈추고 {v}초가 지나면 저절로 끝나요 (눌러서 바로 끝내기)', { v: SILENCE_MS / 1000 });
      heard = false;
      armSilence(START_SILENCE_MS);
      if (o.onStart) o.onStart();
    });

    lang.addEventListener('click', () => {
      micKo = !micKo;
      try {
        if (HAS_CHROME) chrome.storage.local.set({ chatMicKo: micKo });
        else localStorage.setItem(LS_MIC_KO, micKo ? '1' : '0');
      } catch (_) {}
      syncLabels();
    });
    document.addEventListener('ottsub:chat-mic-lang', syncLabels);
    syncLabels();
    return { sync: syncLabels, stop, isOn: () => Boolean(rec) };
  }

  // 한국어 학습자(연습 언어 = 한국어): 답에서 한글 문장만 (괄호 속 로마자 · 번역, 설명 언어 글은 뺌)
  function koreanText(text) {
    const out = [];
    String(text || '').split(/\n+/).forEach((line) => {
      const l = line.replace(/\*\*|__|`/g, '').replace(/[(（][^)）]*[)）]/g, ' ');
      (l.match(/[ᄀ-ᇿ㄰-㆏가-힯][ᄀ-ᇿ㄰-㆏가-힯\s.,!?~…0-9]*/gu) || []).forEach((m) => {
        const p = m.replace(/\s+/g, ' ').trim();
        if (p) out.push(p);
      });
    });
    return out.map((p, i) => (i < out.length - 1 && !/[.!?…]$/.test(p) ? p + '.' : p)).join(' ').slice(0, 1200);
  }

  // '내 언어'가 한국어가 아닌 학습자: 설명(영어 등)과 연습 문장(스페인어 등)이 같은 글자일 수 있어,
  // 다음 줄에 (번역) 괄호가 붙은 문장 줄만 연습 문장으로 봄 (chat-core learnerLineRule 형식). 그런 줄이 없으면 null
  function pairedLines(text) {
    const lines = String(text || '').split('\n').map((l) => l.trim()).filter(Boolean);
    const out = [];
    lines.forEach((l, i) => {
      const next = lines[i + 1] || '';
      if (/^[(（]/.test(next) && !/^[(（-]/.test(l) && !/^[-*•]\s/.test(l)) out.push(l);
    });
    return out.length ? out : null;
  }

  // 답 글에서 읽을 외국어 부분만 고름 (한국어 · 병음 · 이모지 · 마크다운 기호 제외)
  function foreignText(text, lang) {
    const b = baseLang(lang);
    // 학습자 회화 · 작문 답은 chat-core formatLearnerReply가 늘 '문장 + (읽기 — 번역)' 짝으로 조립 → 그 문장 줄만
    const I = globalThis.OttSubI18n;
    if (I && I.learnsKorean && I.learnsKorean()) {
      const paired = pairedLines(text);
      if (paired) text = paired.join('\n');
    }
    if (b === 'ko') return koreanText(text);
    const cjk = b === 'zh' || b === 'ja';
    const out = [];
    String(text || '').split(/\n+/).forEach((line) => {
      let l = line.replace(/\*\*|__|`/g, '').replace(/^\s*(?:[-*•]|\d+[.)]|Q\d+[.:)]?|\d+\/\d+)\s*/i, '');
      l = l.replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}️]/gu, ' ');
      // 한글 덩어리에서 끊어 외국어 조각만 (한국어 문장 사이의 공백 · 문장부호 조각은 글자가 없어 빠짐)
      l.split(/[ᄀ-ᇿ㄰-㆏가-힯]+/u).forEach((part) => {
        let p = part;
        if (cjk) {
          p = p.replace(/[(（][^)）]*[A-Za-zÀ-ɏ][^)）]*[)）]/g, ' '); // 병음 · 로마자 괄호
          p = p.replace(/[A-Za-zÀ-ɏ]+/g, ' ');
          if (!/[぀-ヿ㐀-鿿]/.test(p)) return;
        } else if (!/\p{L}/u.test(p)) {
          return;
        }
        p = p.replace(/[→:：=|—–]+/g, ' ').replace(/[「」『』"“”()（）[\]]/g, ' ').replace(/\s+/g, ' ').trim();
        if (p.length >= 1) out.push(p);
      });
    });
    const sep = cjk ? '。' : '. ';
    return out.map((p, i) => (i < out.length - 1 && !/[.!?。！？…]$/.test(p) ? p + sep.trim() : p)).join(cjk ? '' : ' ').slice(0, 1200);
  }

  let speakingKey = '';

  function speak(text, lang, key, win) {
    const w = win || window;
    const synth = w.speechSynthesis || window.speechSynthesis;
    if (!synth) return false;
    if (speakingKey && speakingKey === key && synth.speaking) {
      synth.cancel();
      speakingKey = '';
      return false;
    }
    synth.cancel();
    const t = foreignText(text, lang);
    if (!t) return null;
    const L = globalThis.StudySub && globalThis.StudySub.Languages;
    const tag = (L && L.getTtsLang && lang ? L.getTtsLang(lang) : '') || localeFor(lang);
    const u = new w.SpeechSynthesisUtterance(t);
    u.lang = tag;
    const voices = synth.getVoices() || [];
    const v = voices.find((x) => x.lang.replace('_', '-').toLowerCase() === tag.toLowerCase()) ||
      voices.find((x) => x.lang.toLowerCase().startsWith(baseLang(tag)));
    if (v) u.voice = v;
    u.rate = 0.95;
    speakingKey = key || t;
    u.onend = () => { if (speakingKey === (key || t)) speakingKey = ''; };
    synth.speak(u);
    return true;
  }

  // 답 말풍선에 붙일 🔊 버튼
  function speakButton(doc, cls, text, getLang, toast) {
    const b = doc.createElement('button');
    b.type = 'button';
    b.className = cls;
    b.textContent = '🔊';
    b.title = T('답의 외국어 부분 듣기 (한 번 더 누르면 멈춤)');
    const key = `${Math.random()}`;
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      const lang = getLang && getLang();
      const r = speak(text, lang, key, b.ownerDocument.defaultView);
      if (r === null && toast) toast(T('읽을 외국어 문장이 없어요.'));
    });
    return b;
  }

  window.OttSubChatVoice = { attachMic, speak, speakButton, foreignText, localeFor };
})();
