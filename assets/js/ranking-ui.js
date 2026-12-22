(function (global) {
  'use strict';
  // 화면 글 번역 (lib/i18n.js — 없으면 한국어 원문, {이름} 자리는 채움). N_ = 표에만 올릴 값(쓸 때 T)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var errT = function (s) { var I = globalThis.OttSubI18n; return I && I.err ? I.err(s) : s; }; // background 등에서 온 한국어 원문 오류 글 번역
  var N_ = function (s) { return s; };

  // 캐릭터 그림(ottsub-icons.js의 3D 점토 그림) — 모듈이 없으면 이모지 글자 그대로
  function putAvatar(el, emo) {
    if (global.OttSubIcons && typeof global.OttSubIcons.setAvatar === 'function') global.OttSubIcons.setAvatar(el, emo);
    else el.textContent = emo;
  }

  // 인증 카드용 캐릭터 그림 불러오기 (2초 안에 못 불러오면 null → 이모지 글자로 그림)
  function loadAvatarImage(emo) {
    var src = global.OttSubIcons && typeof global.OttSubIcons.avatarUrl === 'function' ? global.OttSubIcons.avatarUrl(emo) : '';
    return loadCardImage(src);
  }

  // 배지 아이콘 그림 (없으면 null → 이모지 글자)
  function loadIconImage(emo) {
    var I = global.OttSubIcons;
    var f = I && typeof I.fileFor === 'function' ? I.fileFor(emo) : '';
    return loadCardImage(f ? I.url(f) : '');
  }

  function loadCardImage(src) {
    if (!src) return Promise.resolve(null);
    return new Promise(function (resolve) {
      var done = false;
      var im = new Image();
      var finish = function (v) { if (!done) { done = true; resolve(v); } };
      im.onload = function () { finish(im); };
      im.onerror = function () { finish(null); };
      setTimeout(function () { finish(null); }, 2000);
      im.src = src;
    });
  }

  var AVATAR_PRESETS = [    '🐳', '🐬', '🦦', '🦊',
    '🐼', '🐱', '🐶', '🐰',
    '🦉', '🐧', '🐻', '🦁',
    '🐯', '🐸', '🦄', '🐝'
  ];

  var LANG_FILTERS = [
    { key: 'all', label: T('🌐 전체') },
    { key: 'zh', label: T('🇨🇳 중국어') },
    { key: 'en', label: T('🇺🇸 영어') },
    { key: 'ja', label: T('🇯🇵 일본어') },
    { key: 'es', label: T('🇪🇸 스페인어') },
    { key: 'fr', label: T('🇫🇷 프랑스어') },
    { key: 'other', label: T('🌍 기타') }
  ];

  var CATEGORY_FILTERS = [
    { key: 'total', label: T('🏆 토탈'), unit: N_('{n}점') },
    { key: 'words_saved', label: T('📖 단어 저장'), unit: N_('{n}개') },
    { key: 'mc', label: T('📝 4지선다'), unit: N_('{n}문제') },
    { key: 'speed', label: T('⚡ OX 퀴즈'), unit: N_('{n}문제') },
    { key: 'speak', label: T('🎙️ 말하기'), unit: N_('{n}문제') },
    { key: 'match', label: T('🃏 짝 맞추기'), unit: N_('{n}쌍') },
    { key: 'scramble', label: T('🧩 문장 순서'), unit: N_('{n}문제') },
    { key: 'rain', label: T('🌧️ 단어 비'), unit: N_('{n}문제') },
    { key: 'cards', label: T('🗂️ 카드 복습'), unit: N_('{n}장') }
  ];

  var LS_RANK_PROFILE = 'ottsub_rank_profile_v1';

  function loadCachedProfile() {
    try {
      var raw = localStorage.getItem(LS_RANK_PROFILE);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object') {
          return {
            nickname: String(parsed.nickname || ''),
            avatar: String(parsed.avatar || '🐳'),
            showInRanking: parsed.showInRanking === true
          };
        }
      }
    } catch (_) {}
    return { nickname: '', avatar: '🐳', showInRanking: false };
  }

  function saveCachedProfile(p) {
    if (!p || typeof p !== 'object') return;
    try {
      localStorage.setItem(LS_RANK_PROFILE, JSON.stringify({
        nickname: String(p.nickname || ''),
        avatar: String(p.avatar || '🐳'),
        showInRanking: p.showInRanking === true
      }));
    } catch (_) {}
  }

  var rankState = {
    period: 'daily',
    lang: 'all',
    category: 'total',
    view: 'board',
    profile: loadCachedProfile(),
    profileLoaded: false,
    pickerOpen: false,
    rows: [],
    loading: false,
    error: '',
    syncedDay: '',
    lastSyncedSig: ''
  };

  function clearEl(el) {
    while (el && el.firstChild) el.removeChild(el.firstChild);
  }

  function formatLocalDay(d) {
    var dt = d || new Date();
    var y = dt.getFullYear();
    var m = dt.getMonth() + 1;
    var day = dt.getDate();
    return y + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
  }

  function normalizeBaseLang(raw) {
    var s = String(raw || '').trim().toLowerCase();
    if (!s || s === 'auto' || s === 'other') return 'other';
    if (s === 'zh' || s.indexOf('zh-') === 0 || s.indexOf('zh_') === 0) return 'zh';
    if (s === 'en' || s.indexOf('en-') === 0) return 'en';
    if (s === 'ja' || s.indexOf('ja-') === 0) return 'ja';
    if (s === 'es' || s.indexOf('es-') === 0) return 'es';
    if (s === 'fr' || s.indexOf('fr-') === 0) return 'fr';
    return 'other';
  }

  function getCategoryUnit(catKey) {
    for (var i = 0; i < CATEGORY_FILTERS.length; i++) {
      if (CATEGORY_FILTERS[i].key === catKey) return CATEGORY_FILTERS[i].unit;
    }
    return N_('{n}점');
  }
  // 점수 + 단위 ('{n}점' 꼴 — 영어 등은 띄어쓰기 · 복수가 달라 템플릿으로)
  function fmtScore(catKey, n) {
    return T(getCategoryUnit(catKey), { n: Number(n || 0).toLocaleString() });
  }

  function computeTodayStatsRows(data) {
    return computeStatsRowsForDay(data, formatLocalDay(new Date()));
  }

  // 최근 N일(오늘 포함) 학습량 행. 카드 복습 수는 로컬에 오늘치만 남아 있어 지난 날짜는 0으로 계산되므로,
  // 서버 RPC(upsert_my_daily_stats)가 항목별 greatest로 병합해 기존 값을 줄이지 않는다.
  function computeRecentStatsRows(data, days) {
    var n = Math.max(1, Math.min(8, Number(days) || 7));
    var out = [];
    var base = new Date();
    for (var i = 0; i < n; i++) {
      var d = new Date(base.getFullYear(), base.getMonth(), base.getDate() - i, 12, 0, 0);
      out = out.concat(computeStatsRowsForDay(data, formatLocalDay(d)));
    }
    return out;
  }

  function computeStatsRowsForDay(data, dayStr) {
    var today = dayStr;
    var vocab = Array.isArray(data && data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data && data.sentences) ? data.sentences : [];
    var quizLog = Array.isArray(data && data.quizLog) ? data.quizLog : [];
    var cardDaily = (data && data.cardDaily && typeof data.cardDaily === 'object') ? data.cardDaily : null;

    var byLang = {};
    var ensureLang = function (lk) {
      var k = normalizeBaseLang(lk);
      if (!byLang[k]) {
        byLang[k] = {
          study_date: today,
          lang: k,
          words_saved: 0,
          mc_count: 0,
          dictation_count: 0,
          speak_count: 0,
          match_count: 0,
          scramble_count: 0,
          speed_count: 0,
          rain_count: 0,
          ai_count: 0,
          cards_reviewed: 0,
          total_score: 0
        };
      }
      return byLang[k];
    };

    var langCounts = {};
    vocab.forEach(function (it) {
      var lk = normalizeBaseLang(it && it.lang);
      langCounts[lk] = (langCounts[lk] || 0) + 1;
      if (it && it.savedAt) {
        var dt = new Date(it.savedAt);
        if (!isNaN(dt.getTime()) && formatLocalDay(dt) === today) {
          ensureLang(lk).words_saved++;
        }
      }
    });
    sents.forEach(function (it) {
      var lk = normalizeBaseLang(it && it.lang);
      langCounts[lk] = (langCounts[lk] || 0) + 1;
      if (it && it.savedAt) {
        var dt = new Date(it.savedAt);
        if (!isNaN(dt.getTime()) && formatLocalDay(dt) === today) {
          ensureLang(lk).words_saved++;
        }
      }
    });

    var primaryLang = 'other';
    var maxCnt = 0;
    Object.keys(langCounts).forEach(function (k) {
      if (k !== 'other' && langCounts[k] > maxCnt) {
        maxCnt = langCounts[k];
        primaryLang = k;
      }
    });

    quizLog.forEach(function (q) {
      if (!q) return;
      var qDay = q.day ? String(q.day) : '';
      if (!qDay && q.at) {
        var dt = new Date(q.at);
        if (!isNaN(dt.getTime())) qDay = formatLocalDay(dt);
      }
      if (qDay !== today) return;
      var target = ensureLang(q.lang || primaryLang);
      var cnt = Math.max(1, Number(q.total) || 1);
      if (q.mode === 'mc') target.mc_count += cnt;
      else if (q.mode === 'dictation' || q.mode === 'dict') target.dictation_count += cnt;
      else if (q.mode === 'speak') target.speak_count += cnt;
      else if (q.mode === 'match') target.match_count += cnt;
      else if (q.mode === 'scramble') target.scramble_count += cnt;
      else if (q.mode === 'ai') target.ai_count += cnt;
      else if (q.mode === 'speed') target.speed_count += cnt;
      else if (q.mode === 'rain') target.rain_count += cnt;
    });

    if (cardDaily && cardDaily.date === today) {
      var cardsCnt = (Number(cardDaily.newDone) || 0) + (Number(cardDaily.reviewDone) || 0);
      if (cardsCnt > 0) {
        ensureLang(primaryLang).cards_reviewed += cardsCnt;
      }
    }

    return Object.keys(byLang).map(function (k) {
      var r = byLang[k];
      var quizSum = r.mc_count + r.dictation_count + r.speak_count + r.match_count + r.scramble_count + r.ai_count;
      // 스피드 O/X·단어 비는 한 문제가 몇 초짜리라 1점씩 (schema.sql upsert_my_daily_stats와 같은 식)
      var fastSum = r.speed_count + r.rain_count;
      r.total_score = (r.words_saved * 2) + (quizSum * 2) + fastSum + r.cards_reviewed;
      return r;
    }).filter(function (r) {
      return r.total_score > 0;
    });
  }

  // 닉네임 · 캐릭터 · 랭킹 공개 편집 (랭킹 탭 · 확장 설정 › 내 프로필 공용)
  function buildProfileEditor(hostApi, onSaved) {
    var box = document.createElement('div');
    box.className = 'rank-profile-editor';
    if (!hostApi.isSignedIn || !hostApi.isSignedIn()) {
      var authBox = document.createElement('div');
      authBox.className = 'empty-box';
      authBox.style.marginBottom = '12px';
      authBox.textContent = T('클라우드 계정으로 로그인하면 내 닉네임과 캐릭터를 설정하고 실시간 랭킹에 참여할 수 있습니다.');
      box.appendChild(authBox);
    } else {
      var profRow = document.createElement('div');
      profRow.className = 'rank-profile-row';

      var avBtn = document.createElement('button');
      avBtn.type = 'button';
      avBtn.className = 'rank-avatar-btn';
      putAvatar(avBtn, rankState.profile.avatar || '🐳');
      avBtn.title = T('클릭해서 프로필 캐릭터 변경');

      var nickInp = document.createElement('input');
      nickInp.type = 'text';
      nickInp.className = 'rank-nick-input';
      nickInp.maxLength = 16;
      nickInp.placeholder = T('닉네임 (최대 16자)');
      nickInp.value = rankState.profile.nickname || '';

      var saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'btn btn-primary btn-sm';
      saveBtn.textContent = T('저장');

      profRow.appendChild(avBtn);
      profRow.appendChild(nickInp);
      profRow.appendChild(saveBtn);
      box.appendChild(profRow);

      var pickerGrid = document.createElement('div');
      pickerGrid.className = 'rank-avatar-grid' + (rankState.pickerOpen ? '' : ' is-hidden');
      AVATAR_PRESETS.forEach(function (emo) {
        var eb = document.createElement('button');
        eb.type = 'button';
        eb.className = 'rank-avatar-opt' + (rankState.profile.avatar === emo ? ' is-active' : '');
        putAvatar(eb, emo);
        eb.setAttribute('aria-label', T('캐릭터 {emo}', { emo: emo }));
        eb.addEventListener('click', function () {
          rankState.profile.avatar = emo;
          putAvatar(avBtn, emo);
          rankState.pickerOpen = false;
          pickerGrid.classList.add('is-hidden');
          Array.prototype.slice.call(pickerGrid.querySelectorAll('.rank-avatar-opt')).forEach(function (x) {
            x.classList.toggle('is-active', (x.getAttribute('data-avatar') || x.textContent) === emo);
          });
        });
        pickerGrid.appendChild(eb);
      });
      avBtn.addEventListener('click', function () {
        rankState.pickerOpen = !rankState.pickerOpen;
        pickerGrid.classList.toggle('is-hidden', !rankState.pickerOpen);
      });
      box.appendChild(pickerGrid);

      var optRow = document.createElement('div');
      optRow.className = 'rank-opt-row';
      var visLabel = document.createElement('label');
      visLabel.className = 'rank-vis-label';
      var visChk = document.createElement('input');
      visChk.type = 'checkbox';
      visChk.className = 'rank-vis-chk';
      visChk.checked = rankState.profile.showInRanking === true;
      visLabel.appendChild(visChk);
      visLabel.appendChild(document.createTextNode(T(' 랭킹에 내 기록 공개')));

      var msgSpan = document.createElement('span');
      msgSpan.className = 'rank-save-msg';
      // 공개 설명은 ? 버튼으로 (PC는 마우스를 올리면 툴팁, 휴대폰은 눌러서 펼침)
      var VIS_HELP = T('기본은 비공개입니다. 닉네임을 입력하고 공개를 체크한 뒤 저장하면 그때부터 다른 사용자의 랭킹에 표시됩니다.');
      var visHelpBtn = document.createElement('button');
      visHelpBtn.type = 'button';
      visHelpBtn.className = 'stats-help-btn';
      visHelpBtn.textContent = '?';
      visHelpBtn.title = VIS_HELP;
      visHelpBtn.setAttribute('aria-label', T('랭킹 공개 설명 보기'));
      visHelpBtn.setAttribute('aria-expanded', 'false');
      optRow.appendChild(visLabel);
      optRow.appendChild(visHelpBtn);
      optRow.appendChild(msgSpan);
      box.appendChild(optRow);

      var visHint = document.createElement('div');
      visHint.className = 'stats-hm-help is-hidden';
      var visHintText = document.createElement('div');
      visHintText.className = 'stats-hm-help-text';
      visHintText.style.marginBottom = '0';
      visHintText.textContent = VIS_HELP;
      visHint.appendChild(visHintText);
      box.appendChild(visHint);
      visHelpBtn.addEventListener('click', function () {
        var open = visHint.classList.toggle('is-hidden') === false;
        visHelpBtn.classList.toggle('is-open', open);
        visHelpBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
      });

      saveBtn.addEventListener('click', async function () {
        var nextNick = String(nickInp.value || '').trim().slice(0, 16);
        if (!nextNick) {
          msgSpan.textContent = T('닉네임을 입력해 주세요.');
          return;
        }
        saveBtn.disabled = true;
        msgSpan.textContent = T('저장 중...');
        rankState.profile.nickname = nextNick;
        rankState.profile.showInRanking = visChk.checked;
        try {
          var res = await hostApi.saveProfile({
            nickname: rankState.profile.nickname,
            avatar: rankState.profile.avatar || '🐳',
            showInRanking: rankState.profile.showInRanking
          });
          if (res && res.ok) {
            saveCachedProfile(rankState.profile);
            msgSpan.textContent = T('저장됨 ✓');
            if (typeof onSaved === 'function') onSaved();
          } else {
            msgSpan.textContent = (res && errT(res.error)) || T('저장 실패');
          }
        } catch (err) {
          msgSpan.textContent = (err && err.message) || T('저장 실패');
        } finally {
          saveBtn.disabled = false;
        }
      });
    }

    return box;
  }

  function buildProfileSummary(hostApi) {
    var box = document.createElement('div');
    box.className = 'rank-profile-summary';
    if (!hostApi.isSignedIn || !hostApi.isSignedIn()) {
      box.textContent = T('클라우드 계정으로 로그인하면 닉네임 · 캐릭터를 정하고 실시간 랭킹에 참여할 수 있습니다.');
      return box;
    }
    var av = document.createElement('span');
    av.className = 'rank-avatar-btn rank-avatar-static';
    putAvatar(av, rankState.profile.avatar || '🐳');
    var info = document.createElement('div');
    info.className = 'rank-profile-sum-info';
    var nm = document.createElement('div');
    nm.className = 'rank-profile-sum-name';
    nm.textContent = String(rankState.profile.nickname || '').trim() || T('닉네임 미설정');
    var st = document.createElement('div');
    st.className = 'rank-profile-sum-state';
    st.textContent = rankState.profile.showInRanking === true && String(rankState.profile.nickname || '').trim()
      ? T('🌐 랭킹 공개 중')
      : T('🔒 비공개');
    info.appendChild(nm);
    info.appendChild(st);
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-sm';
    btn.textContent = T('✏️ 프로필 설정');
    btn.title = T('설정 › 내 프로필에서 닉네임 · 캐릭터 · 랭킹 공개 · 언어 수준을 바꿉니다');
    btn.addEventListener('click', function () { hostApi.openProfileSettings(); });
    box.appendChild(av);
    box.appendChild(info);
    box.appendChild(btn);
    return box;
  }

  // 설정 화면 등 랭킹 밖에서 프로필 편집기만 그림 (서버 프로필을 한 번 불러옴)
  function renderProfileInto(el, hostApi) {
    if (!el || !hostApi) return;
    function draw() {
      el.textContent = '';
      el.appendChild(buildProfileEditor(hostApi, function () {
        if (typeof hostApi.onProfileSaved === 'function') hostApi.onProfileSaved(rankState.profile);
      }));
    }
    draw();
    if (hostApi.isSignedIn && hostApi.isSignedIn() && !rankState.profileLoaded && typeof hostApi.getProfile === 'function') {
      Promise.resolve(hostApi.getProfile()).then(function (pRes) {
        rankState.profileLoaded = true;
        applyServerProfile(pRes);
        draw();
      }).catch(function () {});
    }
  }

  function applyServerProfile(pRes) {
    if (pRes && pRes.ok && pRes.profile) {
      rankState.profile = {
        nickname: pRes.profile.nickname || '',
        avatar: pRes.profile.avatar || '🐳',
        showInRanking: pRes.profile.showInRanking === true
      };
      saveCachedProfile(rankState.profile);
    } else if (pRes && pRes.ok && !pRes.profile) {
      // 서버에 프로필이 없으면 예전 기본값(공개)으로 남은 로컬 캐시를 비공개로 되돌림
      rankState.profile = { nickname: '', avatar: rankState.profile.avatar || '🐳', showInRanking: false };
      saveCachedProfile(rankState.profile);
    }
  }

  function renderProfileAndFiltersCard(parent, hostApi, onRefreshBoard) {
    var card = document.createElement('div');
    card.className = 'lab-card rank-side-card';

    var title = document.createElement('div');
    title.className = 'lab-section-title';
    title.textContent = T('👤 내 프로필');
    var titleExtra = document.createElement('span');
    titleExtra.className = 'rank-title-extra';
    titleExtra.textContent = T(' · 필터');
    title.appendChild(titleExtra);
    // 모바일에서는 프로필(설정 탭)과 필터(사용자 랭킹 탭)를 따로 보여 줌
    var profileSec = document.createElement('div');
    profileSec.className = 'rank-sec-profile';
    var filterSec = document.createElement('div');
    filterSec.className = 'rank-sec-filters';
    if (hostApi.profileHidden === true) {
      // Pages: 닉네임 · 캐릭터 · 공개는 설정 › 프로필에서만 — 랭킹 화면은 필터 막대(기간 · 언어 · 종목 한 줄)와 순위만
      card.classList.add('is-toolbar');
      filterSec.classList.add('is-toolbar');
    } else profileSec.appendChild(title);

    if (hostApi.profileHidden === true) {
      // 프로필 칸 없음
    } else if (hostApi.profileInSettings && typeof hostApi.openProfileSettings === 'function') {
      // 확장 단어장: 닉네임 · 캐릭터 · 공개는 설정 › 내 프로필에서 — 여기는 요약과 바로가기만
      profileSec.appendChild(buildProfileSummary(hostApi));
    } else {
      profileSec.appendChild(buildProfileEditor(hostApi, function () { onRefreshBoard(true); }));
    }

    // Period filter
    var pLbl = document.createElement('div');
    pLbl.className = 'stats-sub-title';
    pLbl.textContent = T('기간');
    filterSec.appendChild(pLbl);

    var pSeg = document.createElement('div');
    pSeg.className = 'rank-period-seg';
    [
      { key: 'daily', label: T('☀️ 오늘 (일간)') },
      { key: 'weekly', label: T('📅 이번 주 (7일)') }
    ].forEach(function (p) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rank-period-btn' + (rankState.period === p.key ? ' is-active' : '');
      b.textContent = p.label;
      b.addEventListener('click', function () {
        if (rankState.period === p.key) return;
        rankState.period = p.key;
        refreshBoard(parent, hostApi);
      });
      pSeg.appendChild(b);
    });
    filterSec.appendChild(pSeg);

    // 학습 언어 · 랭킹 종목: 평소엔 지금 고른 값 하나만, 누르면 선택지가 펼쳐짐 (기본 전체 · 토탈)
    var pickRow = document.createElement('div');
    pickRow.className = 'rank-pick-row';
    filterSec.appendChild(pickRow);
    [
      { title: T('학습 언어'), list: LANG_FILTERS, stateKey: 'lang' },
      { title: T('랭킹 종목'), list: CATEGORY_FILTERS, stateKey: 'category' }
    ].forEach(function (grp) {
      var cur = grp.list.filter(function (x) { return x.key === rankState[grp.stateKey]; })[0] || grp.list[0];
      var wrap = document.createElement('div');
      wrap.className = 'rank-pick';
      var toggle = document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'rank-pick-btn';
      toggle.setAttribute('aria-expanded', 'false');
      var t = document.createElement('span');
      t.className = 'rank-pick-title';
      t.textContent = grp.title;
      var v = document.createElement('span');
      v.className = 'rank-pick-val';
      v.textContent = cur.label;
      var caret = document.createElement('span');
      caret.className = 'rank-pick-caret';
      caret.textContent = '▾';
      toggle.appendChild(t);
      toggle.appendChild(v);
      toggle.appendChild(caret);
      wrap.appendChild(toggle);
      pickRow.appendChild(wrap);

      var row = document.createElement('div');
      row.className = 'rank-pill-row rank-pick-list is-hidden';
      grp.list.forEach(function (lf) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'rank-pill' + (rankState[grp.stateKey] === lf.key ? ' is-active' : '');
        b.textContent = lf.label;
        b.addEventListener('click', function () {
          if (rankState[grp.stateKey] === lf.key) {
            row.classList.add('is-hidden');
            toggle.setAttribute('aria-expanded', 'false');
            return;
          }
          rankState[grp.stateKey] = lf.key;
          refreshBoard(parent, hostApi);
        });
        row.appendChild(b);
      });
      toggle.addEventListener('click', function () {
        var open = row.classList.contains('is-hidden');
        Array.prototype.slice.call(filterSec.querySelectorAll('.rank-pick-list')).forEach(function (r) { r.classList.add('is-hidden'); });
        Array.prototype.slice.call(filterSec.querySelectorAll('.rank-pick-btn')).forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
        if (open) {
          row.classList.remove('is-hidden');
          toggle.setAttribute('aria-expanded', 'true');
        }
      });
      filterSec.appendChild(row);
    });
    card.appendChild(profileSec);
    card.appendChild(filterSec);
    return card;
  }

  function drawRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  async function shareStudyCard(opts) {
    var o = opts && typeof opts === 'object' ? opts : {};
    var canvas = document.createElement('canvas');
    canvas.width = 1080;
    canvas.height = 1080;
    var ctx = canvas.getContext('2d');
    if (!ctx) return { ok: false, error: 'Canvas unavailable' };

    var grad = ctx.createLinearGradient(0, 0, 1080, 1080);
    grad.addColorStop(0, '#0f172a');
    grad.addColorStop(0.55, '#1e3a8a');
    grad.addColorStop(1, '#0284c7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 1080, 1080);

    // Subtle ocean wave layers
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.beginPath();
    ctx.moveTo(0, 820);
    for (var wx = 0; wx <= 1080; wx += 40) {
      ctx.lineTo(wx, 820 + Math.sin(wx * 0.008) * 28);
    }
    ctx.lineTo(1080, 1080);
    ctx.lineTo(0, 1080);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(186, 230, 253, 0.12)';
    ctx.beginPath();
    ctx.moveTo(0, 900);
    for (var wx2 = 0; wx2 <= 1080; wx2 += 40) {
      ctx.lineTo(wx2, 900 + Math.cos(wx2 * 0.009) * 22);
    }
    ctx.lineTo(1080, 1080);
    ctx.lineTo(0, 1080);
    ctx.closePath();
    ctx.fill();

    var waveImg = await loadIconImage('🌊');

    // Header pill
    var todayStr = formatLocalDay(new Date()).replace(/-/g, '.');
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    drawRoundRect(ctx, 72, 64, 936, 68, 34);
    ctx.fill();
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '700 28px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    if (waveImg) {
      ctx.drawImage(waveImg, 100, 98 - 22, 44, 44);
      ctx.fillText(T('OttSub 오공완 · 오늘 공부 완료'), 154, 98);
    } else {
      ctx.fillText(T('🌊 OttSub 오공완 · 오늘 공부 완료'), 106, 98);
    }
    ctx.textAlign = 'right';
    ctx.fillStyle = '#bae6fd';
    ctx.fillText(todayStr, 974, 98);

    // Avatar circle
    ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
    ctx.beginPath();
    ctx.arc(540, 290, 102, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.5)';
    ctx.lineWidth = 4;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    var avImg = await loadAvatarImage(o.avatar || '🐳');
    if (avImg) {
      // 캐릭터 그림(흰 배경)을 원 안으로 잘라 그림 — 네모로 튀어나오지 않게
      ctx.save();
      ctx.beginPath();
      ctx.arc(540, 290, 98, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(540 - 98, 290 - 98, 196, 196);
      ctx.drawImage(avImg, 540 - 98, 290 - 98, 196, 196);
      ctx.restore();
    } else {
      ctx.font = '112px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
      ctx.fillText(String(o.avatar || '🐳'), 540, 298);
    }

    // Nickname & optional level pill
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 50px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(String(o.nickname || T('OttSub 학습자')), 540, 444);

    if (o.levelLabel) {
      ctx.fillStyle = '#7dd3fc';
      ctx.font = '700 26px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(String(o.levelLabel), 540, 488);
    }

    // Optional rank pill
    if (o.rankLabel) {
      var rankY = o.levelLabel ? 520 : 496;
      ctx.fillStyle = 'rgba(250, 204, 21, 0.2)';
      drawRoundRect(ctx, 210, rankY, 660, 58, 29);
      ctx.fill();
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 28px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(String(o.rankLabel), 540, rankY + 30);
    }

    // 3 Stat Tiles
    var tiles = [
      { lbl: T('오늘 저장'), val: T('{n}개', { n: Number(o.todaySaves) || 0 }) },
      { lbl: T('오늘 퀴즈'), val: T('{n}문제', { n: Number(o.todayQuizQ) || 0 }) },
      { lbl: T('연속 물결'), val: (waveImg ? '' : '🌊 ') + T('{n}일', { n: Number(o.streakDays) || 0 }), wave: true }
    ];
    var tileW = 286;
    var gap = 28;
    var startX = (1080 - (tileW * 3 + gap * 2)) / 2;
    var tileY = 610;
    for (var i = 0; i < tiles.length; i++) {
      var tx = startX + i * (tileW + gap);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.13)';
      drawRoundRect(ctx, tx, tileY, tileW, 200, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#bae6fd';
      ctx.font = '700 26px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      ctx.fillText(tiles[i].lbl, tx + tileW / 2, tileY + 62);

      ctx.fillStyle = '#ffffff';
      ctx.font = '800 46px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
      if (tiles[i].wave && waveImg) {
        var vw = ctx.measureText(tiles[i].val).width;
        var left = tx + tileW / 2 - (52 + 10 + vw) / 2;
        ctx.drawImage(waveImg, left, tileY + 132 - 26, 52, 52);
        ctx.textAlign = 'left';
        ctx.fillText(tiles[i].val, left + 62, tileY + 132);
        ctx.textAlign = 'center';
      } else {
        ctx.fillText(tiles[i].val, tx + tileW / 2, tileY + 132);
      }
    }

    // 대표 배지 (최대 3개) — 안 넘기면 배지 모듈에서 가져옴
    var badges = Array.isArray(o.badges) ? o.badges : null;
    if (!badges && global.OttSubLab && typeof global.OttSubLab.getFeaturedBadges === 'function') {
      try { badges = global.OttSubLab.getFeaturedBadges(); } catch (_) { badges = null; }
    }
    badges = (badges || []).filter(function (b) { return b && b.name; }).slice(0, 3);
    if (badges.length) {
      var BADGE_TINT = { 1: '#f0b27a', 2: '#e2e8f0', 3: '#fde047', 4: '#a5f3fc', 5: '#c4b5fd' };
      var pillW = 300;
      var pillGap = 18;
      var pillH = 76;
      var pillY = 834;
      var pillX0 = (1080 - (pillW * badges.length + pillGap * (badges.length - 1))) / 2;
      var icons = await Promise.all(badges.map(function (b) { return loadIconImage(b.ico); }));
      var TIER_FILES = ['tier_bronze', 'tier_silver', 'tier_gold', 'tier_platinum', 'tier_diamond'];
      var OI = global.OttSubIcons;
      var emblems = await Promise.all(badges.map(function (b) {
        var f = TIER_FILES[(Number(b.tier) || 0) - 1];
        return loadCardImage(f && OI && typeof OI.url === 'function' ? OI.url(f) : '');
      }));
      for (var bi = 0; bi < badges.length; bi++) {
        var bb = badges[bi];
        var px = pillX0 + bi * (pillW + pillGap);
        var tint = BADGE_TINT[bb.tier] || '#f9a8d4';
        ctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
        drawRoundRect(ctx, px, pillY, pillW, pillH, 38);
        ctx.fill();
        ctx.strokeStyle = tint;
        ctx.lineWidth = 3;
        ctx.stroke();
        // 아이콘 원
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(px + 40, pillY + pillH / 2, 28, 0, Math.PI * 2);
        ctx.fill();
        if (icons[bi]) {
          ctx.drawImage(icons[bi], px + 18, pillY + pillH / 2 - 22, 44, 44);
        } else {
          ctx.textAlign = 'center';
          ctx.font = '30px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
          ctx.fillStyle = '#0f172a';
          ctx.fillText(String(bb.ico || '🏅'), px + 40, pillY + pillH / 2 + 2);
        }
        ctx.textAlign = 'left';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 26px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
        var bname = String(bb.name);
        var maxW = pillW - 90;
        while (bname.length > 1 && ctx.measureText(bname).width > maxW) bname = bname.slice(0, -1);
        if (bname !== String(bb.name)) bname = bname.slice(0, -1) + '…';
        ctx.fillText(bname, px + 80, pillY + 27);
        var tx2 = px + 80;
        if (emblems[bi]) {
          var ew = emblems[bi].naturalWidth || 96;
          var eh = emblems[bi].naturalHeight || 96;
          var es = 24 / Math.max(ew, eh);
          ctx.drawImage(emblems[bi], tx2, pillY + 54 - eh * es / 2, ew * es, eh * es);
          tx2 += ew * es + 5;
        }
        ctx.fillStyle = tint;
        ctx.font = '700 20px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
        ctx.fillText(T('{tier} 배지', { tier: String(bb.tierName || '') }), tx2, pillY + 54);
      }
    }

    // Footer
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.font = '700 26px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText(T('OttSub · OTT 이중자막 어학 학습'), 540, 960);
    ctx.fillStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.font = '600 22px "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';
    ctx.fillText('yhj9619.github.io/OttSub', 540, 1004);

    return new Promise(function (resolve) {
      canvas.toBlob(async function (blob) {
        if (!blob) { resolve({ ok: false, error: T('이미지 생성 실패') }); return; }
        var fileName = 'ottsub-study-' + formatLocalDay(new Date()) + '.png';
        try {
          if (typeof File === 'function' && navigator.share && navigator.canShare) {
            var file = new File([blob], fileName, { type: 'image/png' });
            if (navigator.canShare({ files: [file] })) {
              await navigator.share({ files: [file], title: T('OttSub 오공완 인증') });
              resolve({ ok: true, mode: 'share' });
              return;
            }
          }
        } catch (shErr) {
          if (shErr && shErr.name === 'AbortError') {
            resolve({ ok: false, cancelled: true });
            return;
          }
        }
        var copied = false;
        try {
          if (navigator.clipboard && typeof navigator.clipboard.write === 'function' && typeof ClipboardItem === 'function') {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            copied = true;
          }
        } catch (_) {}
        try {
          var url = URL.createObjectURL(blob);
          var a = document.createElement('a');
          a.href = url;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
        } catch (_) {}
        resolve({ ok: true, mode: copied ? 'clipboard+download' : 'download' });
      }, 'image/png');
    });
  }

  function computeShareSummaryFromHost(hostApi) {
    var data = (hostApi && typeof hostApi.getStatsData === 'function') ? hostApi.getStatsData() : {};
    var today = formatLocalDay(new Date());
    var vocab = Array.isArray(data.vocab) ? data.vocab : [];
    var sents = Array.isArray(data.sentences) ? data.sentences : [];
    var quizLog = Array.isArray(data.quizLog) ? data.quizLog : [];
    var todaySaves = 0;
    var activeDays = {};
    vocab.concat(sents).forEach(function (it) {
      if (!it || !it.savedAt) return;
      var dt = new Date(it.savedAt);
      if (isNaN(dt.getTime())) return;
      var k = formatLocalDay(dt);
      activeDays[k] = true;
      if (k === today) todaySaves++;
    });
    var todayQuizQ = 0;
    quizLog.forEach(function (q) {
      if (!q) return;
      var k = q.day ? String(q.day) : '';
      if (!k && q.at) {
        var dt = new Date(q.at);
        if (!isNaN(dt.getTime())) k = formatLocalDay(dt);
      }
      if (k) activeDays[k] = true;
      if (k === today) todayQuizQ += Math.max(1, Number(q.total) || 1);
    });
    var streak = 0;
    var Lab = global.OttSubLab;
    if (Lab && typeof Lab.computeStreak === 'function') {
      // 통계의 연속 물결과 같은 값 (카드 복습한 날 · 보호권 포함)
      streak = Lab.computeStreak(data).streak;
    } else {
      var now = new Date();
      for (var off = 0; off < 90; off++) {
        var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - off);
        if (activeDays[formatLocalDay(d)]) streak++;
        else if (off > 0) break;
      }
    }
    return { todaySaves: todaySaves, todayQuizQ: todayQuizQ, streakDays: streak };
  }

  function renderBoardCard(containerEl, hostApi, boardHost) {
    clearEl(boardHost);
    boardHost.className = 'lab-card rank-board-card';

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var title = document.createElement('div');
    title.className = 'lab-section-title';
    title.style.marginBottom = '0';
    var catObj = CATEGORY_FILTERS.filter(function (c) { return c.key === rankState.category; })[0] || CATEGORY_FILTERS[0];
    var periodTxt = rankState.period === 'weekly' ? T('이번 주') : T('오늘');
    var catName = catObj.label.replace(/^\S+\s+/, '');
    title.textContent = '🏆 ' + periodTxt + ' ' + catName + ' TOP 20';

    var btnGroup = document.createElement('div');
    btnGroup.className = 'btn-row';

    var shareBtn = document.createElement('button');
    shareBtn.type = 'button';
    shareBtn.className = 'btn btn-ai btn-sm';
    shareBtn.textContent = T('📸 인증 카드');
    shareBtn.title = T('내 순위와 오늘 학습 기록을 이미지로 공유·저장');
    shareBtn.addEventListener('click', async function () {
      shareBtn.disabled = true;
      var origTxt = T('📸 인증 카드');
      shareBtn.textContent = T('생성 중...');
      try {
        var sum = computeShareSummaryFromHost(hostApi);
        var myRow = (Array.isArray(rankState.rows) ? rankState.rows : []).filter(function (r) { return r && r.is_me; })[0];
        var rankLabel = myRow
          ? ((myRow.rank === 1 ? '🥇 ' : myRow.rank === 2 ? '🥈 ' : myRow.rank === 3 ? '🥉 ' : '') +
             T('{period} {cat} {rank}위 ({score})', { period: periodTxt, cat: catName, rank: myRow.rank, score: fmtScore(rankState.category, myRow.score) }))
          : '';
        var lvLabel = (global.OttSubLab && typeof global.OttSubLab.computeWaveLevel === 'function' && hostApi && typeof hostApi.getStatsData === 'function')
          ? global.OttSubLab.computeWaveLevel(hostApi.getStatsData()).label
          : '';
        var res = await shareStudyCard({
          avatar: (myRow && myRow.avatar) || rankState.profile.avatar || '🐳',
          nickname: (myRow && myRow.nickname) || rankState.profile.nickname || T('OttSub 학습자'),
          levelLabel: lvLabel,
          rankLabel: rankLabel,
          todaySaves: sum.todaySaves,
          todayQuizQ: sum.todayQuizQ,
          streakDays: sum.streakDays
        });
        if (res && res.ok) {
          shareBtn.textContent = res.mode === 'share' ? T('공유 완료 ✓') : T('복사·저장됨 ✓');
          setTimeout(function () { shareBtn.textContent = origTxt; }, 2200);
        } else {
          shareBtn.textContent = origTxt;
        }
      } catch (_) {
        shareBtn.textContent = origTxt;
      } finally {
        shareBtn.disabled = false;
      }
    });

    var refBtn = document.createElement('button');
    refBtn.type = 'button';
    refBtn.className = 'btn btn-sm';
    refBtn.textContent = T('↻ 새로고침');
    refBtn.addEventListener('click', function () {
      loadBoardData(containerEl, hostApi, boardHost, true);
    });

    btnGroup.appendChild(shareBtn);
    btnGroup.appendChild(refBtn);
    if (hostApi.splitLayout === true) {
      var myBtn = document.createElement('button');
      myBtn.type = 'button';
      myBtn.className = 'btn btn-sm rank-my-btn';
      myBtn.textContent = T('⚙️ 내 설정');
      myBtn.title = T('닉네임 · 캐릭터 · 랭킹 공개');
      myBtn.addEventListener('click', function () {
        var modal = containerEl.querySelector('.rank-profile-modal');
        if (modal) modal.classList.remove('is-hidden');
      });
      btnGroup.appendChild(myBtn);
    }
    head.appendChild(title);
    head.appendChild(btnGroup);
    boardHost.appendChild(head);

    var isPublic = !!(rankState.profile && rankState.profile.showInRanking === true &&
      String(rankState.profile.nickname || '').trim());
    var signedInNow = Boolean(hostApi.isSignedIn && hostApi.isSignedIn());
    var inSettings = Boolean(hostApi.profileInSettings && typeof hostApi.openProfileSettings === 'function');
    // 로그인했는데 서버 프로필을 아직 못 받았으면 안내를 미룸 (받은 뒤 다시 그림 — 공개 중인 사람에게 잠깐 뜨지 않게)
    if (inSettings && !isPublic && signedInNow && !rankState.profileLoaded) {
      // 아무것도 안 보임
    } else if (inSettings && !isPublic) {
      // 프로필을 설정에서 고치는 곳(Pages · PC 확장): 랭킹에 아직 안 나오면 안내 줄 + 설정 바로가기
      var join = document.createElement('div');
      join.className = 'rank-join-note';
      var joinText = document.createElement('span');
      joinText.className = 'rank-join-text';
      joinText.textContent = signedInNow
        ? T('아직 랭킹에 표시되지 않아요. 설정에서 닉네임을 정하고 랭킹 공개를 켜면 함께 표시됩니다.')
        : T('클라우드 계정으로 로그인하면 닉네임 · 캐릭터를 정하고 실시간 랭킹에 참여할 수 있습니다.');
      join.appendChild(joinText);
      if (signedInNow) {
        var joinBtn = document.createElement('button');
        joinBtn.type = 'button';
        joinBtn.className = 'btn btn-sm btn-primary rank-join-btn';
        joinBtn.textContent = T('설정 열기');
        joinBtn.addEventListener('click', function () { hostApi.openProfileSettings(); });
        join.appendChild(joinBtn);
      }
      boardHost.appendChild(join);
    } else {
      var subHint = document.createElement('div');
      subHint.className = 'lab-hint';
      subHint.textContent = isPublic
        ? T('단어 저장·퀴즈·카드 복습을 할 때마다 오늘 기록이 자동 반영됩니다. (이메일·단어 내용은 비공개)')
        : T('🔒 비공개 중 — 닉네임 저장 후 공개를 체크하면 참여돼요.');
      boardHost.appendChild(subHint);
    }

    if (rankState.loading) {
      var loadBox = document.createElement('div');
      loadBox.className = 'empty-box';
      loadBox.textContent = T('랭킹을 불러오는 중...');
      boardHost.appendChild(loadBox);
      return;
    }

    if (rankState.error) {
      var errBox = document.createElement('div');
      errBox.className = 'empty-box';
      errBox.textContent = errT(rankState.error);
      boardHost.appendChild(errBox);
      return;
    }

    var rows = Array.isArray(rankState.rows) ? rankState.rows : [];
    if (rows.length === 0) {
      var emptyBox = document.createElement('div');
      emptyBox.className = 'empty-box';
      emptyBox.textContent = T('아직 이 조건의 학습 기록이 없습니다. 단어나 퀴즈를 1개만 완료해도 첫 1위가 됩니다!');
      boardHost.appendChild(emptyBox);
      return;
    }

    var list = document.createElement('div');
    list.className = 'rank-list';

    rows.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'rank-row' + (r.is_me ? ' is-me' : '');

      var medal = document.createElement('span');
      medal.className = 'rank-medal' + (r.rank > 3 ? ' is-num' : '');
      medal.textContent = r.rank === 1 ? '🥇' : (r.rank === 2 ? '🥈' : (r.rank === 3 ? '🥉' : String(r.rank)));

      var av = document.createElement('span');
      av.className = 'rank-row-avatar';
      putAvatar(av, r.avatar || '🐳');

      var nameWrap = document.createElement('div');
      nameWrap.className = 'rank-name-wrap';
      var nameEl = document.createElement('span');
      nameEl.className = 'rank-name';
      nameEl.textContent = r.nickname || T('익명 학습자');
      nameWrap.appendChild(nameEl);
      if (r.is_me) {
        var meBadge = document.createElement('span');
        meBadge.className = 'rank-me-badge';
        meBadge.textContent = T('나');
        nameWrap.appendChild(meBadge);
      }

      var scoreEl = document.createElement('span');
      scoreEl.className = 'rank-score';
      scoreEl.textContent = fmtScore(rankState.category, r.score);

      row.appendChild(medal);
      row.appendChild(av);
      row.appendChild(nameWrap);
      row.appendChild(scoreEl);
      list.appendChild(row);
    });

    boardHost.appendChild(list);
  }

  // 랭킹 목록: 본 적 있는 조건(기간 · 언어 · 종목)은 받아 둔 목록을 바로 그리고 뒤에서 새로 받음.
  // 프로필 · 내 학습량 올리기는 목록을 기다리게 하지 않고 함께 보냄 — 올리기가 끝나면 목록을 조용히 한 번 더 받아 내 점수를 맞춤
  // (예전엔 프로필 → 올리기 → 목록을 차례로 기다려서 탭을 열 때마다 느렸음)
  var boardCache = {};
  var boardSeq = 0;

  async function fetchBoardRows(hostApi) {
    try {
      var bRes = await hostApi.fetchLeaderboard({
        period: rankState.period,
        lang: rankState.lang,
        category: rankState.category,
        today: formatLocalDay(new Date()),
        limit: 20
      });
      if (bRes && bRes.ok) return { ok: true, rows: Array.isArray(bRes.rows) ? bRes.rows : [] };
      var msg = (bRes && bRes.error) || T('랭킹을 불러오지 못했습니다.');
      if (/get_leaderboard|function|404|not found/i.test(msg)) {
        msg = T('랭킹 기능 활성화를 위해 Supabase SQL Editor에서 schema.sql을 실행해 주세요.');
      }
      return { ok: false, error: msg };
    } catch (err) {
      return { ok: false, error: (err && err.message) || T('랭킹 조회 중 오류가 발생했습니다.') };
    }
  }

  async function loadBoardData(containerEl, hostApi, boardHost, forceSync) {
    var mySeq = ++boardSeq;
    var key = rankState.period + '|' + rankState.lang + '|' + rankState.category + '|' + formatLocalDay(new Date());
    var cached = boardCache[key];
    rankState.error = '';
    rankState.loading = !cached;
    if (cached) rankState.rows = cached;
    renderBoardCard(containerEl, hostApi, boardHost);
    var current = function () { return mySeq === boardSeq; };
    var signedIn = Boolean(hostApi.isSignedIn && hostApi.isSignedIn());

    if (signedIn && !rankState.profileLoaded && typeof hostApi.getProfile === 'function') {
      Promise.resolve(hostApi.getProfile()).then(function (pRes) {
        rankState.profileLoaded = true;
        applyServerProfile(pRes);
        var sideCard = containerEl.querySelector('.rank-side-card');
        if (sideCard && sideCard.parentNode) {
          sideCard.parentNode.replaceChild(mountSideCard(containerEl, hostApi, boardHost), sideCard);
        }
        if (current() && !rankState.loading) renderBoardCard(containerEl, hostApi, boardHost); // 공개 · 비공개 안내 줄
      }).catch(function () {});
    }

    var syncP = null;
    if (signedIn && typeof hostApi.getStatsData === 'function' && typeof hostApi.syncTodayStats === 'function') {
      var statsRows = computeRecentStatsRows(hostApi.getStatsData(), 7);
      var sig = JSON.stringify(statsRows);
      if ((forceSync || sig !== rankState.lastSyncedSig) && statsRows.length > 0) {
        rankState.lastSyncedSig = sig;
        syncP = Promise.resolve(hostApi.syncTodayStats(statsRows)).catch(function () { return false; });
      }
    }

    var res = await fetchBoardRows(hostApi);
    if (!current()) return;
    if (res.ok) {
      boardCache[key] = res.rows;
      rankState.rows = res.rows;
    } else if (!cached) {
      rankState.error = res.error;
    }
    rankState.loading = false;
    renderBoardCard(containerEl, hostApi, boardHost);

    if (!syncP) return;
    var synced = await syncP;
    if (synced === false || !current()) return;
    var again = await fetchBoardRows(hostApi);
    if (!again.ok || !current()) return;
    boardCache[key] = again.rows;
    if (JSON.stringify(again.rows) === JSON.stringify(rankState.rows)) return;
    rankState.rows = again.rows;
    renderBoardCard(containerEl, hostApi, boardHost);
  }

  // ===== 🔥 지금 많이 보는 작품 (popular_shows RPC — 3명 이상이 저장한 작품만, 개인 정보 없음) =====
  var PLATFORM_FILTERS = [
    { key: 'all', label: T('전체') },
    { key: 'netflix', label: T('넷플릭스') },
    { key: 'disneyplus', label: T('디즈니+') },
    { key: 'coupangplay', label: T('쿠팡플레이') }
  ];
  var POPULAR_PERIODS = [
    { key: 7, label: T('최근 7일') },
    { key: 30, label: T('최근 30일') },
    { key: 90, label: T('최근 90일') }
  ];
  // group: foreign = 외국어 배우는 사람들(저장한 단어가 한국어가 아님), korean = 한국어 배우는 사람들(한국어 단어를 저장)
  // 국적은 모르므로 저장한 단어의 언어로 나눔 (schema.sql popular_shows의 p_lang notko · ko). 처음엔 내 언어에 맞춰 엶
  var popState = { platform: 'all', lang: 'all', group: '', days: 30, rows: [], loading: false, error: '', seq: 0 };
  // 이름은 보는 사람 기준: 한국어 화면 = 한국인 · 외국인, 그 밖의 화면(한국어 학습자) = 한국어 학습자 · 한국인. 내 쪽이 앞
  function popViewerLearnsKorean() {
    var I = globalThis.OttSubI18n;
    return Boolean(I && typeof I.learnsKorean === 'function' && I.learnsKorean());
  }
  function popGroups() {
    return popViewerLearnsKorean()
      ? [{ key: 'korean', label: T('한국어 학습자에게 인기 있는 한국 작품'), lead: T('한국어 학습자에게 인기 있는'), main: T('한국 작품') },
        { key: 'foreign', label: T('한국인에게 인기 있는 외국 작품'), lead: T('한국인에게 인기 있는'), main: T('외국 작품') }]
      : [{ key: 'foreign', label: T('한국인에게 인기 있는 외국 작품'), lead: T('한국인에게 인기 있는'), main: T('외국 작품') },
        { key: 'korean', label: T('외국인에게 인기 있는 한국 작품'), lead: T('외국인에게 인기 있는'), main: T('한국 작품') }];
  }
  function popGroup() {
    if (!popState.group) popState.group = popViewerLearnsKorean() ? 'korean' : 'foreign';
    return popState.group;
  }
  function popLangParam() {
    if (popGroup() === 'korean') return 'ko';
    return popState.lang === 'all' ? 'notko' : popState.lang;
  }

  function platformLabel(key) {
    var p = PLATFORM_FILTERS.filter(function (x) { return x.key === key; })[0];
    return p && p.key !== 'all' ? p.label : '';
  }

  // 접이식 선택: 지금 값 하나만 보이고 누르면 선택지가 펼쳐짐
  function buildPick(card, title, list, curKey, onPick) {
    var cur = list.filter(function (x) { return x.key === curKey; })[0] || list[0];
    var wrap = document.createElement('div');
    wrap.className = 'rank-pick';
    var toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'rank-pick-btn';
    toggle.setAttribute('aria-expanded', 'false');
    var t = document.createElement('span');
    t.className = 'rank-pick-title';
    t.textContent = title;
    var v = document.createElement('span');
    v.className = 'rank-pick-val';
    v.textContent = cur.label;
    var caret = document.createElement('span');
    caret.className = 'rank-pick-caret';
    caret.textContent = '▾';
    toggle.appendChild(t);
    toggle.appendChild(v);
    toggle.appendChild(caret);
    wrap.appendChild(toggle);
    var row = document.createElement('div');
    row.className = 'rank-pill-row rank-pick-list is-hidden';
    list.forEach(function (it) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rank-pill' + (it.key === cur.key ? ' is-active' : '');
      b.textContent = it.label;
      b.addEventListener('click', function () { onPick(it.key); });
      row.appendChild(b);
    });
    toggle.addEventListener('click', function () {
      var open = row.classList.contains('is-hidden');
      Array.prototype.slice.call(card.querySelectorAll('.rank-pick-list')).forEach(function (r) { r.classList.add('is-hidden'); });
      Array.prototype.slice.call(card.querySelectorAll('.rank-pick-btn')).forEach(function (x) { x.setAttribute('aria-expanded', 'false'); });
      if (open) {
        row.classList.remove('is-hidden');
        toggle.setAttribute('aria-expanded', 'true');
      }
    });
    return { wrap: wrap, list: row };
  }

  function renderPopularShowsCard(card, hostApi) {
    clearEl(card);
    card.className = 'lab-card rank-popular-card';

    var head = document.createElement('div');
    head.className = 'lab-head-row';
    var title = document.createElement('div');
    title.className = 'lab-section-title';
    title.style.marginBottom = '0';
    title.textContent = T('🔥 지금 많이 보는 작품');
    var refBtn = document.createElement('button');
    refBtn.type = 'button';
    refBtn.className = 'btn btn-sm';
    refBtn.textContent = T('↻ 새로고침');
    refBtn.addEventListener('click', function () { loadPopularShows(card, hostApi); });
    head.appendChild(title);
    head.appendChild(refBtn);
    card.appendChild(head);

    var hint = document.createElement('div');
    hint.className = 'lab-hint';
    hint.textContent = hostApi.splitLayout === true
      ? T('3명 이상이 저장한 작품만 보여요 (누가 저장했는지는 비공개)')
      : T('OttSub 사용자들이 단어·표현을 많이 저장한 작품이에요. 3명 이상이 저장한 작품만 보이고, 누가 저장했는지는 보이지 않아요.');
    card.appendChild(hint);

    var gSeg = document.createElement('div');
    gSeg.className = 'rank-group-seg';
    gSeg.setAttribute('role', 'group');
    gSeg.setAttribute('aria-label', T('누가 많이 보는 작품인지'));
    popGroups().forEach(function (g) {
      var b = document.createElement('button');
      b.type = 'button';
      // 두 줄: 작게 '누구에게 인기 있는' · 크게 '어떤 작품' (읽어 주는 이름은 한 문장)
      b.className = 'rank-group-btn' + (popGroup() === g.key ? ' is-active' : '');
      b.setAttribute('aria-pressed', popGroup() === g.key ? 'true' : 'false');
      b.setAttribute('aria-label', g.label);
      var lead = document.createElement('span');
      lead.className = 'rank-group-lead';
      lead.textContent = g.lead;
      var main = document.createElement('span');
      main.className = 'rank-group-main';
      main.textContent = g.main;
      b.appendChild(lead);
      b.appendChild(main);
      b.addEventListener('click', function () {
        if (popGroup() === g.key) return;
        popState.group = g.key;
        loadPopularShows(card, hostApi);
      });
      gSeg.appendChild(b);
    });
    card.appendChild(gSeg);

    var pickRow = document.createElement('div');
    pickRow.className = 'rank-pick-row';
    card.appendChild(pickRow);
    var platPick = buildPick(card, T('플랫폼'), PLATFORM_FILTERS, popState.platform, function (k) {
      popState.platform = k;
      loadPopularShows(card, hostApi);
    });
    var langPick = buildPick(card, T('학습 언어'), LANG_FILTERS, popState.lang, function (k) {
      popState.lang = k;
      loadPopularShows(card, hostApi);
    });
    var dayPick = buildPick(card, T('기간'), POPULAR_PERIODS, popState.days, function (k) {
      popState.days = k;
      loadPopularShows(card, hostApi);
    });
    pickRow.appendChild(platPick.wrap);
    if (popGroup() === 'korean') pickRow.classList.add('is-two');
    else pickRow.appendChild(langPick.wrap);
    pickRow.appendChild(dayPick.wrap);
    card.appendChild(platPick.list);
    card.appendChild(langPick.list);
    card.appendChild(dayPick.list);

    var box = document.createElement('div');
    if (popState.loading) {
      box.className = 'empty-box';
      box.textContent = T('인기 작품을 불러오는 중...');
      card.appendChild(box);
      return;
    }
    if (popState.error) {
      box.className = 'empty-box';
      box.textContent = errT(popState.error);
      card.appendChild(box);
      return;
    }
    var rows = Array.isArray(popState.rows) ? popState.rows : [];
    if (rows.length === 0) {
      box.className = 'empty-box';
      box.textContent = T('아직 이 조건에서 3명 이상이 저장한 작품이 없어요. 기간이나 플랫폼을 넓혀 보세요.');
      card.appendChild(box);
      return;
    }
    var list = document.createElement('div');
    list.className = 'rank-list rank-popular-list';
    var maxUsers = Math.max.apply(null, rows.map(function (r) { return Number(r.users) || 0; }).concat([1]));
    rows.forEach(function (r) {
      var row = document.createElement('div');
      row.className = 'rank-row rank-popular-row';
      var medal = document.createElement('span');
      medal.className = 'rank-medal' + (r.rank > 3 ? ' is-num' : '');
      medal.textContent = r.rank === 1 ? '🥇' : (r.rank === 2 ? '🥈' : (r.rank === 3 ? '🥉' : String(r.rank)));
      var nameWrap = document.createElement('div');
      nameWrap.className = 'rank-name-wrap rank-popular-name';
      var nameEl = document.createElement('span');
      nameEl.className = 'rank-name';
      nameEl.textContent = String(r.show_title || '');
      nameWrap.appendChild(nameEl);
      var pl = platformLabel(String(r.platform || ''));
      if (pl) {
        var tag = document.createElement('span');
        tag.className = 'rank-platform-tag is-' + String(r.platform);
        tag.textContent = pl;
        nameWrap.appendChild(tag);
      }
      var bar = document.createElement('div');
      bar.className = 'rank-popular-bar';
      var fill = document.createElement('span');
      fill.style.width = Math.max(6, Math.round((Number(r.users) || 0) / maxUsers * 100)) + '%';
      bar.appendChild(fill);
      nameWrap.appendChild(bar);
      var scoreEl = document.createElement('span');
      scoreEl.className = 'rank-score rank-popular-score';
      scoreEl.textContent = T('{n}명', { n: Number(r.users || 0).toLocaleString() });
      var sub = document.createElement('small');
      sub.textContent = T('저장 {n}', { n: Number(r.saves || 0).toLocaleString() });
      scoreEl.appendChild(sub);
      row.appendChild(medal);
      row.appendChild(nameWrap);
      row.appendChild(scoreEl);
      list.appendChild(row);
    });
    card.appendChild(list);
  }

  async function loadPopularShows(card, hostApi) {
    if (!hostApi || typeof hostApi.fetchPopularShows !== 'function') return;
    var mySeq = ++popState.seq;
    popState.loading = true;
    popState.error = '';
    renderPopularShowsCard(card, hostApi);
    try {
      var res = await hostApi.fetchPopularShows({ platform: popState.platform, lang: popLangParam(), days: popState.days, limit: 30 });
      if (mySeq !== popState.seq) return;
      if (res && res.ok) {
        // 유튜브 영상 제목은 '작품' 랭킹에서 제외하고 순위를 다시 매김
        popState.rows = (Array.isArray(res.rows) ? res.rows : []).filter(function (r) { return r && r.platform !== 'youtube'; }).slice(0, 10)
          .map(function (r, i) { return Object.assign({}, r, { rank: i + 1 }); });
      } else {
        var msg = (res && res.error) || T('인기 작품을 불러오지 못했습니다.');
        if (/popular_shows|function|404|not found|platform/i.test(msg)) {
          msg = T('인기 작품 기능을 켜려면 Supabase SQL Editor에서 schema.sql을 다시 실행해 주세요.');
        }
        popState.error = msg;
      }
    } catch (err) {
      if (mySeq !== popState.seq) return;
      popState.error = (err && err.message) || T('인기 작품 조회 중 오류가 발생했습니다.');
    }
    popState.loading = false;
    renderPopularShowsCard(card, hostApi);
  }

  // 모바일(CSS)에서만 보이는 탭: 사용자 랭킹 · 인기 작품 · 설정. 넓은 화면은 세 묶음을 모두 표시
  var RANK_VIEWS = [['board', T('🏆 사용자 랭킹')], ['shows', T('🔥 인기 작품')], ['settings', T('⚙️ 내 설정')]];

  function buildRankTabs(containerEl, hostApi) {
    var views = RANK_VIEWS.filter(function (v) { return !(v[0] === 'settings' && hostApi && hostApi.profileHidden === true); });
    if (!views.some(function (v) { return v[0] === rankState.view; })) rankState.view = 'board';
    var bar = document.createElement('div');
    bar.className = 'rank-tabs';
    bar.style.gridTemplateColumns = 'repeat(' + views.length + ', minmax(0, 1fr))';
    bar.setAttribute('role', 'tablist');
    var sync = function () {
      containerEl.setAttribute('data-rank-view', rankState.view);
      Array.prototype.slice.call(bar.children).forEach(function (b) {
        var on = b.getAttribute('data-view') === rankState.view;
        b.classList.toggle('is-active', on);
        b.setAttribute('aria-selected', on ? 'true' : 'false');
      });
    };
    views.forEach(function (v) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'rank-tab';
      b.setAttribute('role', 'tab');
      b.setAttribute('data-view', v[0]);
      b.textContent = v[1];
      b.addEventListener('click', function () { rankState.view = v[0]; sync(); });
      bar.appendChild(b);
    });
    sync();
    return bar;
  }

  // 프로필 · 필터 카드. splitLayout(PC 단어장)에서는 필터를 랭킹 목록 위로 옮기고 카드는 '내 설정' 창에 둠
  function mountSideCard(containerEl, hostApi, boardHost) {
    var card = renderProfileAndFiltersCard(containerEl, hostApi, function (forceSync) {
      loadBoardData(containerEl, hostApi, boardHost, forceSync);
    });
    if (hostApi.splitLayout === true) {
      var slot = containerEl.querySelector('.rank-filter-slot');
      var filters = card.querySelector('.rank-sec-filters');
      if (slot && filters) {
        clearEl(slot);
        slot.appendChild(filters);
      }
    }
    return card;
  }

  // 기간 · 언어 · 종목을 바꾸면 필터와 사용자 랭킹만 다시 그림 (많이 보는 작품은 그대로 둠)
  function refreshBoard(containerEl, hostApi) {
    var boardHost = containerEl.querySelector('.rank-board-card');
    var sideCard = containerEl.querySelector('.rank-side-card');
    if (!boardHost || !sideCard) {
      renderRankingInto(containerEl, hostApi);
      return;
    }
    // 불러오는 동안 높이가 줄었다 늘지 않게 지금 높이를 잠깐 유지
    if (hostApi.splitLayout === true) boardHost.style.minHeight = boardHost.offsetHeight + 'px';
    sideCard.parentNode.replaceChild(mountSideCard(containerEl, hostApi, boardHost), sideCard);
    loadBoardData(containerEl, hostApi, boardHost, false).then(function () {
      boardHost.style.minHeight = '';
    });
  }

  function buildProfileModal() {
    var modal = document.createElement('div');
    modal.className = 'rank-profile-modal is-hidden';
    var dialog = document.createElement('div');
    dialog.className = 'rank-profile-dialog';
    dialog.setAttribute('role', 'dialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-label', T('내 랭킹 설정'));
    var close = document.createElement('button');
    close.type = 'button';
    close.className = 'btn btn-sm rank-profile-close';
    close.textContent = T('닫기 ✕');
    var hide = function () { modal.classList.add('is-hidden'); };
    close.addEventListener('click', hide);
    modal.addEventListener('click', function (e) { if (e.target === modal) hide(); });
    modal.addEventListener('keydown', function (e) { if (e.key === 'Escape') hide(); });
    dialog.appendChild(close);
    modal.appendChild(dialog);
    return { root: modal, body: dialog };
  }

  function renderRankingInto(containerEl, hostApi) {
    if (!containerEl || !hostApi) return;
    clearEl(containerEl);

    var layout = document.createElement('div');
    layout.className = 'rank-layout';
    containerEl.appendChild(buildRankTabs(containerEl, hostApi));

    var boardHost = document.createElement('div');
    var popCard = typeof hostApi.fetchPopularShows === 'function' ? document.createElement('div') : null;

    if (hostApi.splitLayout === true) {
      // 왼쪽 사용자 랭킹(필터 + 목록) · 오른쪽 많이 보는 작품 · 프로필은 창
      layout.className = 'rank-layout is-split' + (popCard ? '' : ' is-single');
      var main = document.createElement('div');
      main.className = 'rank-main';
      var slot = document.createElement('div');
      slot.className = 'rank-filter-slot';
      main.appendChild(slot);
      main.appendChild(boardHost);
      layout.appendChild(main);
      if (popCard) layout.appendChild(popCard);
      containerEl.appendChild(layout);
      var modal = buildProfileModal();
      containerEl.appendChild(modal.root);
      modal.body.appendChild(mountSideCard(containerEl, hostApi, boardHost));
    } else {
      layout.appendChild(mountSideCard(containerEl, hostApi, boardHost));
      layout.appendChild(boardHost);
      containerEl.appendChild(layout);
      if (popCard) containerEl.appendChild(popCard);
    }
    if (popCard) loadPopularShows(popCard, hostApi);

    loadBoardData(containerEl, hostApi, boardHost, false);
  }

  global.OttSubRanking = {
    AVATAR_PRESETS: AVATAR_PRESETS,
    computeTodayStatsRows: computeTodayStatsRows,
    computeRecentStatsRows: computeRecentStatsRows,
    renderRankingInto: renderRankingInto,
    renderProfileInto: renderProfileInto,
    shareStudyCard: shareStudyCard,
    getCachedProfile: loadCachedProfile,
    formatLocalDay: formatLocalDay
  };
})(window);
