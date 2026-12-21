// ✨ Gemini 연결 안내 카드 (키가 없을 때 Gemini 기능 자리에 대신 보여 줌)
// - 무엇을 쓸 수 있게 되는지 설명 + 키 발급 링크 + 연결 방법
// - inline: true(확장 자체 페이지 = 단어장)면 카드 안에서 키를 붙여 넣고 바로 연결(TEST_TRANSLATOR로 확인 후 저장)
//   영상 사이트(넷플릭스 등) 안에는 키 입력칸을 두지 않음 — 그 사이트 스크립트가 입력칸 값을 읽을 수 있어서.
//   대신 '🔑 Gemini 연결하러 가기' → 단어장 페이지 설정 › AI API 키(#ai).
// - 키는 settings.geminiApiKey(이 PC의 chrome.storage.local)에만 저장 — 백업 · 클라우드 동기화 제외 규칙은 그대로.
// 순수 DOM (innerHTML 없음). 스타일 gc-* — overlay.css(어두운) · popup.css(밝은).
(function () {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var errT = function (s) { var I = globalThis.OttSubI18n; return I && I.err ? I.err(s) : s; }; // background 등에서 온 한국어 원문 오류 글 번역
  var N_ = function (s) { return s; };
  if (window.OttSubGeminiConnect) return;

  const KEY_URL = 'https://aistudio.google.com/apikey';
  const FEATURES = [
    ['💬', N_('Gemini 채팅'), N_('자막 문장 · 내 단어로 무엇이든 질문')],
    ['🗣', N_('회화 · 작문 연습'), N_('내 단어로 상황극 대화 · 문장 첨삭 (말로 해도 됨)')],
    ['✨', N_('문장 해설 · 유의어 · 예문'), N_('단어 팝업 · 분리 자막 창 · 표현 노트에서')],
    ['🎯', N_('AI 심화 퀴즈 · AI로 점검'), N_('내 단어장으로 문맥 문제 만들기 · 뜻 다듬기')],
    ['🌐', N_('더 자연스러운 번역 (선택)'), N_('단어 뜻 · 자막 번역을 Gemini로')]
  ];

  function mk(doc, tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function send(msg) {
    return new Promise((resolve) => {
      try {
        chrome.runtime.sendMessage(msg, (res) => {
          void chrome.runtime.lastError;
          resolve(res || null);
        });
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function saveKey(key) {
    const d = await chrome.storage.local.get('settings');
    const cur = d && d.settings && typeof d.settings === 'object' ? d.settings : {};
    const next = { ...cur, geminiApiKey: key };
    // API 키 화면(lib/api-keys-ui.js normalizeProvider)과 같은 규칙: 지금 엔진에 키가 없으면(google 등) Gemini로.
    // DeepL 키가 있어 DeepL을 쓰는 중이면 그대로 둠.
    const prov = cur.translatorProvider || 'google';
    if (!(prov === 'deepl' && String(cur.deeplApiKey || '').trim())) next.translatorProvider = 'gemini';
    await chrome.storage.local.set({ settings: next });
  }

  // opts: { theme: 'dark'|'light', compact, inline, feature: '이 기능 이름', onOpenSettings(), onConnected(),
  //         testKey(key) → Promise<{ok, error}>, saveKey(key) → Promise, keyNote: '키 저장 안내 한 줄' }
  // 확장과 Pages(assets/)가 같은 파일 — Pages는 testKey · saveKey를 넘김(chrome.runtime 없음).
  function render(host, opts) {
    const o = opts || {};
    const doc = host.ownerDocument || document;
    const card = mk(doc, 'div', `gc-card ${o.theme === 'dark' ? 'gc-dark' : 'gc-light'}${o.compact ? ' gc-compact' : ''}`);
    card.appendChild(mk(doc, 'div', 'gc-title', o.feature ? T('✨ {feature}은(는) Gemini를 연결하면 쓸 수 있어요', { feature: o.feature }) : T('✨ Gemini를 연결하면 쓸 수 있어요')));
    card.appendChild(mk(doc, 'div', 'gc-desc', T('Google Gemini API 키(무료 사용량 있음)를 한 번 넣으면 아래 기능이 모두 켜집니다.')));
    if (!o.compact) {
      const ul = mk(doc, 'ul', 'gc-list');
      FEATURES.forEach(([ico, name, desc]) => {
        const li = mk(doc, 'li', 'gc-item');
        li.appendChild(mk(doc, 'span', 'gc-ico', ico));
        const t = mk(doc, 'span', 'gc-txt');
        t.appendChild(mk(doc, 'b', '', T(name)));
        t.appendChild(doc.createTextNode(' — ' + T(desc)));
        li.appendChild(t);
        ul.appendChild(li);
      });
      card.appendChild(ul);
    }

    const steps = mk(doc, 'div', 'gc-steps');
    const s1 = mk(doc, 'div', 'gc-step');
    s1.appendChild(mk(doc, 'span', 'gc-num', '1'));
    const a = mk(doc, 'a', 'gc-link', T('Google AI Studio에서 키 발급 받기 ↗'));
    a.href = KEY_URL;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    s1.appendChild(a);
    s1.appendChild(mk(doc, 'span', 'gc-hint', T(' (Google 계정 로그인 → Create API key → 복사)')));
    steps.appendChild(s1);

    const s2 = mk(doc, 'div', 'gc-step');
    s2.appendChild(mk(doc, 'span', 'gc-num', '2'));
    const status = mk(doc, 'div', 'gc-status');
    if (o.inline) {
      const row = mk(doc, 'div', 'gc-row');
      const input = mk(doc, 'input', 'gc-input');
      input.type = 'password';
      input.placeholder = T('복사한 키(AIza…)를 붙여 넣기');
      input.autocomplete = 'off';
      input.spellcheck = false;
      const go = mk(doc, 'button', 'gc-btn', T('연결'));
      go.type = 'button';
      const run = async () => {
        const key = input.value.trim();
        if (!key) {
          status.textContent = T('키를 먼저 붙여 넣어 주세요.');
          status.className = 'gc-status is-err';
          return;
        }
        go.disabled = true;
        status.textContent = T('연결 확인 중…');
        status.className = 'gc-status';
        let res = null;
        if (o.testKey) {
          try { res = await o.testKey(key); } catch (err) { res = { ok: false, error: (err && err.message) || '' }; }
        } else {
          res = await send({ type: 'TEST_TRANSLATOR', provider: 'gemini', apiKey: key });
          if (res && res.ok && !res.translation) res = { ok: false, error: res.error };
        }
        if (res && res.ok) {
          try {
            if (o.saveKey) await o.saveKey(key);
            else await saveKey(key);
          } catch (_) {
            go.disabled = false;
            status.textContent = T('저장하지 못했습니다. 다시 시도해 주세요.');
            status.className = 'gc-status is-err';
            return;
          }
          input.value = '';
          status.textContent = T('✅ 연결됐어요! 이제 Gemini 기능을 쓸 수 있습니다.');
          status.className = 'gc-status is-ok';
          if (o.onConnected) setTimeout(() => o.onConnected(), 600);
        } else {
          go.disabled = false;
          status.textContent = T('❌ 연결 실패: {v}', { v: (res && errT(res.error)) || T('키를 다시 확인해 주세요') });
          status.className = 'gc-status is-err';
        }
      };
      go.addEventListener('click', run);
      input.addEventListener('keydown', (e) => {
        e.stopPropagation();
        if (e.key === 'Enter' && !e.isComposing) {
          e.preventDefault();
          run();
        }
      });
      row.appendChild(input);
      row.appendChild(go);
      s2.appendChild(row);
    } else {
      const go = mk(doc, 'button', 'gc-btn', T('🔑 Gemini 연결하러 가기'));
      go.type = 'button';
      go.title = T('단어장 페이지 › 설정 › 🔑 AI API 키에서 키를 붙여 넣고 연결합니다');
      go.addEventListener('click', () => { if (o.onOpenSettings) o.onOpenSettings(); });
      s2.appendChild(go);
    }
    steps.appendChild(s2);
    card.appendChild(steps);
    card.appendChild(status);

    const foot = mk(doc, 'div', 'gc-foot');
    foot.appendChild(mk(doc, 'span', '', o.keyNote || T('키는 이 PC에만 저장되고 백업 · 클라우드 동기화에 들어가지 않아요.')));
    if (o.inline && o.onOpenSettings) {
      const more = mk(doc, 'button', 'gc-more', T('설정에서 자세히 ›'));
      more.type = 'button';
      more.addEventListener('click', () => o.onOpenSettings());
      foot.appendChild(more);
    }
    card.appendChild(foot);
    host.appendChild(card);
    return card;
  }

  window.OttSubGeminiConnect = { render, KEY_URL };
})();
