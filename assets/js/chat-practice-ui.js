// 💬 Gemini 채팅의 🗣 회화 연습 · ✍️ 작문 공용 화면 (영상 사이드바 · 분리 자막 창 · 단어장 서랍)
// - renderSetup: 시작 전 설정 카드 (작품 · 언어 · 범위 · 단어 수 · 수준 · 연습 단어 미리 보기)
// - renderStatus: 연습 중 한 줄 상태 (펼치면 연습 단어 칩, 이미 나온 단어 ✓)
// 연습 단어는 background CHAT_PRACTICE_POOL이 고르고, 시작하면 그 대화 내내 고정된다.
// 순수 DOM (innerHTML 없음). 클래스는 cp-* — 어두운 화면은 overlay.css, 밝은 화면은 popup.css, Pages는 study.css.
// 확장과 Pages(assets/)가 같은 파일 — 확장은 chrome.storage.local, Pages는 localStorage + 호스트가 setLevels로 수준을 넣음.
(function () {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var errT = function (s) { var I = globalThis.OttSubI18n; return I && I.err ? I.err(s) : s; }; // background 등에서 온 한국어 원문 오류 글 번역
  var N_ = function (s) { return s; };
  if (window.OttSubChatPractice) return;

  const PREFS_KEY = 'chatPracticePrefs';
  const LS_PREFS = 'ottsub_chat_practice_prefs_v1';
  const HAS_CHROME = typeof chrome !== 'undefined' && Boolean(chrome && chrome.storage && chrome.storage.local);
  const LANG_KO = {
    zh: N_('중국어'), ja: N_('일본어'), en: N_('영어'), es: N_('스페인어'), fr: N_('프랑스어'), de: N_('독일어'), pt: N_('포르투갈어'),
    ar: N_('아랍어'), ms: N_('인도네시아어·말레이어'), vi: N_('베트남어'), ru: N_('러시아어'), it: N_('이탈리아어'), th: N_('태국어'), ko: N_('한국어'), id: N_('인도네시아어')
  };
  const SCOPES = [
    ['all', N_('전체'), N_('이 작품 · 언어의 모든 단어')],
    ['weak', N_('자주 틀린'), N_('퀴즈에서 틀린 단어만')],
    ['recent', N_('최근 7일'), N_('최근 7일 동안 저장한 단어만')],
    ['learning', N_('외우는 중'), N_('외움 표시를 하지 않은 단어만')]
  ];
  const COUNTS = [10, 20, 30];

  let levels = [];
  let levelsLoaded = null;
  let prefs = { scope: 'all', count: 20 };
  let prefsLoaded = null;

  function applyPrefs(p) {
    if (!p || typeof p !== 'object') return;
    if (SCOPES.some((s) => s[0] === p.scope)) prefs.scope = p.scope;
    if (COUNTS.includes(Number(p.count))) prefs.count = Number(p.count);
  }

  // Pages: 수준은 클라우드 user_settings.learnerLevels를 호스트가 넣어 줌
  function setLevels(list) {
    levels = Array.isArray(list) ? list.filter((x) => x && typeof x.lang === 'string') : [];
  }

  function loadLevels() {
    if (!levelsLoaded && !HAS_CHROME) {
      try { applyPrefs(JSON.parse(localStorage.getItem(LS_PREFS) || 'null')); } catch (_) {}
      levelsLoaded = Promise.resolve();
    }
    if (!levelsLoaded) {
      levelsLoaded = new Promise((resolve) => {
        try {
          chrome.storage.local.get(['settings', PREFS_KEY], (d) => {
            void chrome.runtime.lastError;
            levels = d && d.settings && Array.isArray(d.settings.learnerLevels) ? d.settings.learnerLevels : [];
            applyPrefs(d && d[PREFS_KEY]);
            resolve();
          });
        } catch (_) {
          resolve();
        }
      });
      try {
        chrome.storage.onChanged.addListener((changes, area) => {
          if (area !== 'local' || !changes.settings) return;
          const s = changes.settings.newValue;
          levels = s && Array.isArray(s.learnerLevels) ? s.learnerLevels : [];
        });
      } catch (_) {}
    }
    prefsLoaded = levelsLoaded;
    return levelsLoaded;
  }

  function savePrefs() {
    const p = { scope: prefs.scope, count: prefs.count };
    try {
      if (HAS_CHROME) chrome.storage.local.set({ [PREFS_KEY]: p });
      else localStorage.setItem(LS_PREFS, JSON.stringify(p));
    } catch (_) {}
  }

  function langName(code) {
    return LANG_KO[code] ? T(LANG_KO[code]) : (code || '');
  }

  function levelLabel(lang) {
    const hit = levels.filter((x) => x && x.lang === lang)[0];
    if (!hit) return '';
    const name = [hit.exam, hit.level].filter(Boolean).map((s) => T(s)).join(' ').trim();
    return name ? `${name}${hit.cefr ? ` (≈${hit.cefr})` : ''}` : (hit.cefr || '');
  }

  function mk(doc, tag, cls, text) {
    const n = doc.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function btn(doc, cls, text, title) {
    const b = mk(doc, 'button', cls, text);
    b.type = 'button';
    if (title) b.title = title;
    return b;
  }

  function short(s, n) {
    const t = String(s || '');
    return t.length > n ? `${t.slice(0, n - 1)}…` : t;
  }

  // 대화에서 이미 나온 연습 단어 (Gemini 답이나 내 말에 들어 있으면 ✓)
  function usedKeys(pool, messages) {
    const hay = (Array.isArray(messages) ? messages : [])
      .filter((m) => m && (m.role === 'model' || m.role === 'user'))
      .map((m) => String(m.text || '').replace(/\*\*/g, ''))
      .join('\n')
      .toLowerCase();
    const out = new Set();
    (Array.isArray(pool) ? pool : []).forEach((x, i) => {
      const w = String((x && x.word) || '').toLowerCase().trim();
      if (!w) return;
      const probe = x.kind === 'sentences' ? w.slice(0, 12) : w;
      if (probe && hay.includes(probe)) out.add(i);
    });
    return out;
  }

  function chip(doc, x, opts) {
    const c = mk(doc, 'span', `cp-chip${x.kind === 'sentences' ? ' cp-chip-s' : ''}${opts && opts.used ? ' is-used' : ''}`);
    if (opts && opts.used) c.appendChild(mk(doc, 'span', 'cp-chip-ok', '✓'));
    c.appendChild(mk(doc, 'span', 'cp-chip-w', short(x.word, x.kind === 'sentences' ? 18 : 16)));
    c.title = [x.word, x.pinyin, x.ko, x.show ? `[${x.show}]` : ''].filter(Boolean).join(' · ');
    if (opts && opts.onRemove) {
      const del = btn(doc, 'cp-chip-x', '✕', T('이 단어 빼기'));
      del.addEventListener('click', opts.onRemove);
      c.appendChild(del);
    }
    return c;
  }

  // ── 시작 카드 ──
  // opts: { mode, send, getWeakIds?, defaults:{show,lang}, onStart(cfg), onChangeLevel?, hasKey?, stopKeys? }
  function renderSetup(host, opts) {
    const doc = host.ownerDocument || document;
    const st = {
      show: (opts.defaults && opts.defaults.show) || '',
      lang: (opts.defaults && opts.defaults.lang) || '',
      scope: prefs.scope,
      count: prefs.count,
      res: null,
      items: [],
      loading: true,
      error: '',
      token: 0,
      matchedDefaultShow: false
    };
    const card = mk(doc, 'div', 'cp-card');
    if (opts.stopKeys) {
      ['keydown', 'keyup', 'keypress'].forEach((t) => card.addEventListener(t, (e) => e.stopPropagation()));
    }
    host.textContent = '';
    host.appendChild(card);
    const canWeak = typeof opts.getWeakIds === 'function';

    function refresh(keepItems) {
      const token = ++st.token;
      st.loading = !keepItems;
      st.error = '';
      draw();
      Promise.resolve(opts.send({
        type: 'CHAT_PRACTICE_POOL',
        show: st.show,
        lang: st.lang,
        scope: st.scope,
        count: st.count,
        weakIds: canWeak && st.scope === 'weak' ? (opts.getWeakIds() || []) : []
      })).then((res) => {
        if (token !== st.token) return;
        st.loading = false;
        if (!res || !res.ok) {
          st.error = (res && res.error) || T('단어를 불러오지 못했습니다.');
          st.res = null;
          st.items = [];
        } else {
          st.res = res;
          st.lang = res.lang || '';
          st.items = Array.isArray(res.items) ? res.items : [];
          // 처음 한 번: 지금 작품(영상 화면)이 단어장에 없으면 전체로
          if (!st.matchedDefaultShow) {
            st.matchedDefaultShow = true;
            if (st.show) {
              const want = st.show.toLowerCase();
              const hit = (res.shows || []).find(([name]) => {
                const n = String(name).toLowerCase();
                return n === want || want.includes(n) || n.includes(want);
              });
              if (!hit) {
                st.show = '';
                refresh();
                return;
              }
              st.show = hit[0];
            }
          }
        }
        draw();
      });
    }

    function field(label) {
      const f = mk(doc, 'div', 'cp-field');
      f.appendChild(mk(doc, 'span', 'cp-lbl', label));
      return f;
    }

    function seg(list, cur, onPick) {
      const s = mk(doc, 'div', 'cp-seg');
      list.forEach(([val, label, tip]) => {
        const b = btn(doc, `cp-seg-btn${val === cur ? ' is-on' : ''}`, T(String(label)), tip ? T(tip) : '');
        b.setAttribute('aria-pressed', String(val === cur));
        b.addEventListener('click', () => { if (val !== cur) onPick(val); });
        s.appendChild(b);
      });
      return s;
    }

    function draw() {
      card.textContent = '';
      const isTalk = opts.mode === 'talk';
      const head = mk(doc, 'div', 'cp-head');
      head.appendChild(mk(doc, 'div', 'cp-title', isTalk ? T('🗣 회화 연습') : T('✍️ 작문 연습')));
      head.appendChild(mk(doc, 'div', 'cp-desc', isTalk
        ? T('고른 단어로 Gemini가 상황극을 하며 한 줄씩 말을 걸고, 내 대답을 고쳐 줍니다. 🎤로 말해서 대답해도 돼요.')
        : T('고른 단어로 한 문장씩 직접 쓰거나 🎤로 말해 보면, Gemini가 고쳐 주고 더 자연스러운 표현을 알려 줍니다.')));
      card.appendChild(head);
      const res = st.res;
      if (res && res.total === 0) {
        card.appendChild(mk(doc, 'div', 'cp-empty', T('단어장 · 표현 노트가 비어 있습니다. 영상에서 단어를 저장하면 그 단어로 연습할 수 있어요.')));
        return;
      }
      const grid = mk(doc, 'div', 'cp-grid');
      // 🎬 작품
      const fShow = field(T('작품'));
      const sel = mk(doc, 'select', 'cp-select');
      const allOpt = mk(doc, 'option', '', T('전체 작품'));
      allOpt.value = '';
      sel.appendChild(allOpt);
      ((res && res.shows) || []).forEach(([name, n]) => {
        const o = mk(doc, 'option', '', `${short(name, 26)} (${n})`);
        o.value = name;
        sel.appendChild(o);
      });
      if (st.show && !((res && res.shows) || []).some(([n]) => n === st.show)) {
        const o = mk(doc, 'option', '', short(st.show, 26));
        o.value = st.show;
        sel.appendChild(o);
      }
      sel.value = st.show;
      sel.addEventListener('change', () => { st.show = sel.value; st.lang = ''; refresh(); });
      fShow.appendChild(sel);
      grid.appendChild(fShow);
      // 🌐 언어 (둘 이상일 때만)
      const langs = (res && res.langs) || [];
      if (langs.length > 1) {
        const fLang = field(T('언어'));
        fLang.appendChild(seg(langs.map(([l, n]) => [l, `${langName(l)} ${n}`]), st.lang, (v) => { st.lang = v; refresh(); }));
        grid.appendChild(fLang);
      }
      // 📚 범위
      const fScope = field(T('범위'));
      fScope.appendChild(seg(SCOPES.filter((s) => canWeak || s[0] !== 'weak'), st.scope, (v) => {
        st.scope = v;
        prefs.scope = v;
        savePrefs();
        refresh();
      }));
      grid.appendChild(fScope);
      // 🔢 단어 수
      const fCount = field(T('단어 수'));
      fCount.appendChild(seg(COUNTS.map((n) => [n, T('{n}개', { n })]), st.count, (v) => {
        st.count = v;
        prefs.count = v;
        savePrefs();
        refresh();
      }));
      grid.appendChild(fCount);
      // 📈 수준
      const fLevel = field(T('수준'));
      const lv = st.lang ? levelLabel(st.lang) : '';
      fLevel.appendChild(mk(doc, 'span', `cp-level${lv ? '' : ' is-unset'}`, lv
        ? `${langName(st.lang)} ${lv}`
        : (st.lang ? T('{v} 수준을 아직 정하지 않았어요', { v: langName(st.lang) }) : '—')));
      if (opts.onChangeLevel) {
        const ch = btn(doc, 'cp-link', lv ? T('바꾸기 ›') : T('정하기 ›'), opts.levelTip || T('설정 › 👤 내 프로필에서 언어 수준 고르기 — 수준에 맞춰 말을 걸어 줍니다'));
        ch.addEventListener('click', () => opts.onChangeLevel());
        fLevel.appendChild(ch);
      }
      grid.appendChild(fLevel);
      card.appendChild(grid);

      // 연습 단어 미리 보기
      const poolHead = mk(doc, 'div', 'cp-pool-head');
      const n = st.items.length;
      poolHead.appendChild(mk(doc, 'span', 'cp-pool-title', st.loading ? T('연습 단어 고르는 중…') : (res && res.eligible > n ? T('연습 단어 {n}개 ({total}개 중)', { n, total: res.eligible }) : T('연습 단어 {n}개', { n }))));
      const shuffle = btn(doc, 'cp-link', T('다시 섞기'), T('같은 조건에서 다른 단어로 다시 고르기'));
      shuffle.disabled = st.loading || !res || res.eligible <= n;
      shuffle.addEventListener('click', () => refresh(true));
      poolHead.appendChild(shuffle);
      card.appendChild(poolHead);
      const chips = mk(doc, 'div', 'cp-chips');
      if (st.error) {
        chips.appendChild(mk(doc, 'div', 'cp-empty', errT(st.error)));
      } else if (!st.loading && !n) {
        chips.appendChild(mk(doc, 'div', 'cp-empty', st.scope === 'weak'
          ? T('퀴즈에서 틀린 단어가 없어요. 다른 범위를 골라 보세요.')
          : T('이 조건에 맞는 단어가 없어요. 작품이나 범위를 바꿔 보세요.')));
      } else {
        st.items.forEach((x, i) => {
          chips.appendChild(chip(doc, x, {
            onRemove: () => {
              st.items.splice(i, 1);
              draw();
            }
          }));
        });
      }
      card.appendChild(chips);

      const foot = mk(doc, 'div', 'cp-foot');
      const start = btn(doc, 'cp-start', isTalk ? T('🗣 회화 시작') : T('✍️ 작문 시작'));
      start.disabled = st.loading || !n || opts.hasKey === false;
      if (opts.hasKey === false) foot.appendChild(mk(doc, 'span', 'cp-note', T('Gemini API 키를 먼저 등록해 주세요.')));
      start.addEventListener('click', () => {
        if (!st.items.length) return;
        opts.onStart({
          mode: opts.mode,
          pool: st.items.slice(),
          lang: st.lang,
          show: st.show,
          scope: st.scope,
          count: st.count,
          level: st.lang ? levelLabel(st.lang) : ''
        });
      });
      foot.appendChild(start);
      card.appendChild(foot);
    }

    loadLevels().then(() => {
      st.scope = canWeak || prefs.scope !== 'weak' ? prefs.scope : 'all';
      st.count = prefs.count;
      refresh();
    });
    return { refresh: () => refresh(), el: card };
  }

  // ── 연습 중 상태 줄 ──
  // opts: { meta, messages, expanded, onToggle(), onEnd(), onRestart(), busy }
  function renderStatus(host, opts) {
    const doc = host.ownerDocument || document;
    host.textContent = '';
    const meta = opts.meta || {};
    const pool = Array.isArray(meta.pool) ? meta.pool : [];
    const bar = mk(doc, 'div', `cp-status${meta.ended ? ' is-ended' : ''}`);
    const row = mk(doc, 'div', 'cp-status-row');
    const lv = meta.poolLang ? levelLabel(meta.poolLang) : '';
    const bits = [meta.mode === 'talk' ? '🗣' : meta.mode === 'quiz' ? '🎯' : '✍️'];
    if (meta.show) bits.push(`🎬 ${short(meta.show, 14)}`);
    if (lv) bits.push(lv.replace(/\s*\(≈[^)]*\)/, ''));
    else if (meta.poolLang) bits.push(langName(meta.poolLang));
    row.appendChild(mk(doc, 'span', 'cp-status-txt', bits.join(' · ')));
    const used = usedKeys(pool, opts.messages);
    if (pool.length) {
      const tg = btn(doc, 'cp-status-toggle', `${T('연습 단어 {n}개', { n: pool.length })}${used.size ? ` · ✓${used.size}` : ''} ${opts.expanded ? '▴' : '▾'}`, T('연습 단어 보기 (✓ = 대화에 이미 나온 단어)'));
      tg.setAttribute('aria-expanded', String(Boolean(opts.expanded)));
      tg.addEventListener('click', () => opts.onToggle && opts.onToggle());
      row.appendChild(tg);
    }
    if (meta.ended) {
      const again = btn(doc, 'cp-status-end is-again', T('새 연습'), T('조건을 다시 골라 새로 시작'));
      again.addEventListener('click', () => opts.onRestart && opts.onRestart());
      row.appendChild(again);
    } else {
      const end = btn(doc, 'cp-status-end', T('끝내기'), T('연습을 끝내고 연습한 단어 · 틀린 표현 · 다시 볼 단어를 정리받기'));
      end.disabled = Boolean(opts.busy);
      end.addEventListener('click', () => opts.onEnd && opts.onEnd());
      row.appendChild(end);
    }
    bar.appendChild(row);
    if (opts.expanded && pool.length) {
      const chips = mk(doc, 'div', 'cp-chips cp-status-chips');
      pool.forEach((x, i) => chips.appendChild(chip(doc, x, { used: used.has(i) })));
      bar.appendChild(chips);
    }
    host.appendChild(bar);
  }

  // 연습 첫 말 / 끝내기 말
  // 내 말풍선에 그대로 보이므로 '내 언어'로 번역(AI는 어느 언어든 알아들음 — 한국어 사용자에겐 원문 그대로)
  function startText(cfg) {
    const v = { n: cfg.pool.length, show: cfg.show || '' };
    if (cfg.mode === 'talk') {
      return cfg.show
        ? T('🗣 「{show}」에서 저장한 연습 단어 {n}개로 회화 연습을 하자. 이 작품 같은 상황으로 시작해 줘.', v)
        : T('🗣 연습 단어 {n}개로 회화 연습을 하자.', v);
    }
    return cfg.show
      ? T('✍️ 「{show}」에서 저장한 연습 단어 {n}개로 작문 연습을 하자. 한 단어씩 문제를 내 줘.', v)
      : T('✍️ 연습 단어 {n}개로 작문 연습을 하자. 한 단어씩 문제를 내 줘.', v);
  }
  // 질의 내역 제목 (목록에서 앞에 🗣 · ✍️를 따로 붙이므로 여기엔 넣지 않음)
  function threadTitle(meta) {
    const m = meta || {};
    const n = Array.isArray(m.pool) ? m.pool.length : 0;
    return [m.mode === 'talk' ? T('회화 연습') : m.mode === 'quiz' ? T('단어 퀴즈') : T('작문 연습'), m.show || '', m.poolLang ? langName(m.poolLang) : '', n ? T('단어 {n}개', { n }) : '']
      .filter(Boolean).join(' · ').slice(0, 80);
  }
  const END_TEXT_KO = N_('끝낼게. 오늘 연습 정리해 줘 — 연습한 단어, 내가 틀리거나 어색했던 표현(고친 문장), 다시 볼 단어.');

  // ── 무료 키 문제 알리기 (세 채팅 + Pages 공용) ──
  // 오류 말 { role:'error', text, info } — info = OttSubChatCore.describeError(...)
  function errorMessage(res) {
    const core = globalThis.OttSubChatCore;
    const info = core ? core.describeError(res) : null;
    return { role: 'error', text: info ? info.line : T('답을 받지 못했습니다: {v}', { v: (res && errT(res.error)) || T('알 수 없는 오류') }), info, at: Date.now() };
  }

  // 오류 말풍선: 제목 + 안내 + [다시 보내기](분당 한도면 남은 초를 센 뒤 켜짐) + 키 문제면 [키 다시 연결]
  // o: { onRetry(), onFixKey(), busy }
  function renderError(bubble, m, o) {
    const doc = bubble.ownerDocument || document;
    const opt = o || {};
    const info = m && m.info;
    bubble.textContent = '';
    if (!info || !info.title) {
      bubble.textContent = (m && m.text) || '';
      return;
    }
    bubble.classList.add('cp-err', `cp-err-${info.kind || 'other'}`);
    bubble.appendChild(mk(doc, 'div', 'cp-err-title', info.title));
    bubble.appendChild(mk(doc, 'div', 'cp-err-hint', info.hint));
    const row = mk(doc, 'div', 'cp-err-actions');
    if (info.canRetry && opt.onRetry) {
      const b = btn(doc, 'cp-err-btn', T('다시 보내기'), T('같은 말을 한 번 더 보냅니다'));
      let first = true;
      const tick = () => {
        if (!first && !b.isConnected) return;
        first = false;
        const left = Math.ceil(((info.retryAt || 0) - Date.now()) / 1000);
        if (left > 0) {
          b.disabled = true;
          b.textContent = T('{left}초 뒤 다시 보내기', { left });
          setTimeout(tick, 1000);
        } else {
          b.disabled = Boolean(opt.busy);
          b.textContent = T('다시 보내기');
        }
      };
      tick();
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        opt.onRetry();
      });
      row.appendChild(b);
    }
    if (info.keyProblem && opt.onFixKey) {
      const k = btn(doc, 'cp-err-btn cp-err-key', T('키 다시 연결'));
      k.addEventListener('click', (e) => {
        e.stopPropagation();
        opt.onFixKey();
      });
      row.appendChild(k);
    }
    if (row.firstChild) bubble.appendChild(row);
  }

  // 기다리는 말풍선: 경과 시간에 따라 문구가 바뀜 (말풍선이 화면에서 빠지면 멈춤)
  function mountWait(el, since) {
    const core = globalThis.OttSubChatCore;
    const start = Number(since) || Date.now();
    let first = true;
    const tick = () => {
      if (!first && !el.isConnected) return;
      first = false;
      const sec = Math.floor((Date.now() - start) / 1000);
      el.textContent = core ? core.waitText(sec) : T('Gemini가 생각하는 중…');
      setTimeout(tick, 1000);
    };
    tick();
    return el;
  }

  // 채팅 목록을 맨 아래로: 지금 바로 + 2초 동안 크기가 바뀔 때마다(아이콘 그림 · 글꼴 로드, 숨겨져 있다 보임, 높이 맞춤) 다시 맞춤.
  // 새로고침 직후엔 그림이 늦게 들어와 한 번만 내리면 중간에 멈춤. 그 사이 사용자가 직접 스크롤하면(휠 · 터치 · 키 · 클릭) 멈춤.
  function stickBottom(list, ms) {
    if (!list) return;
    const win = (list.ownerDocument && list.ownerDocument.defaultView) || window;
    const go = () => {
      if (Date.now() < (list._cpStickUntil || 0)) list.scrollTop = list.scrollHeight;
    };
    if (!list._cpStickBound) {
      list._cpStickBound = true;
      const stop = () => { list._cpStickUntil = 0; };
      ['wheel', 'touchstart', 'keydown', 'mousedown'].forEach((t) => list.addEventListener(t, stop, { passive: true }));
      list.addEventListener('load', go, true); // 말풍선 안 그림(img) 로드
      try {
        list._cpStickRo = new win.ResizeObserver(go);
      } catch (_) {
        list._cpStickRo = null;
      }
    }
    list._cpStickUntil = Date.now() + (ms || 2000);
    list.scrollTop = list.scrollHeight;
    const ro = list._cpStickRo;
    if (ro) {
      ro.disconnect();
      ro.observe(list);
      Array.prototype.forEach.call(list.children, (c) => ro.observe(c));
    }
    [60, 250, 700, 1500].forEach((t) => win.setTimeout(go, t));
  }

  // 입력칸 Enter = 보내기, Shift+Enter = 줄바꿈. 한글 조합 중 Enter(isComposing · keyCode 229)는 글자 확정이라 보내지 않음
  function isSendKey(e) {
    return Boolean(e) && e.key === 'Enter' && !e.shiftKey && !e.altKey && !e.isComposing && e.keyCode !== 229;
  }

  loadLevels();
  window.OttSubChatPractice = { renderSetup, renderStatus, usedKeys, levelLabel, langName, startText, threadTitle, get END_TEXT() { return T(END_TEXT_KO); }, setLevels, errorMessage, renderError, mountWait, stickBottom, isSendKey };
})();
