/*
 * OttSub Pages 로그인·세션 공통 모듈 (window.OttSubAuth)
 * - study.html(단어·카드·퀴즈·통계·랭킹)과 settings.html이 함께 사용
 * - Supabase Auth: 이메일 로그인/가입, Google OAuth(PKCE), 토큰 자동 갱신, REST 호출
 * - 세션 키는 기존과 동일(ottsub_web_session)하게 유지해 기존 로그인 상태를 그대로 이어받음
 * - service_role 키나 OAuth Client Secret은 절대 두지 않음 (공개 anon/publishable 키만)
 */
(function () {
  'use strict';
  // 화면 다국어 (i18n.js — 없으면 원문 그대로, {이름} 자리만 채움)
  var T = function (s, v) { var I = globalThis.OttSubI18n; return I ? I.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); };
  var N_ = function (s) { return s; };

  var SUPABASE_URL = 'https://bgbdzikbteiheghagdst.supabase.co';
  var SUPABASE_ANON_KEY = 'sb_publishable_r0ZPsQA3Pg4-hvEdiT2cWw_nZz0F7_3';

  var LS_SESSION = 'ottsub_web_session';
  var SS_PKCE_VERIFIER = 'ottsub_pkce_verifier';
  var SS_REMEMBER = 'ottsub_remember_pref';

  var current = null;

  function readJson(storage, key) {
    try {
      var raw = storage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  // "이 기기에서 로그인 유지" — 탭 단위 선택(sessionStorage)이 우선, 없으면 화면 체크박스, 기본 ON
  function getRememberMe() {
    try {
      var pref = sessionStorage.getItem(SS_REMEMBER);
      if (pref === '0') return false;
      if (pref === '1') return true;
    } catch (_) {}
    var el = document.getElementById('remember-me');
    return el ? Boolean(el.checked) : true;
  }

  function setRememberMe(on) {
    try { sessionStorage.setItem(SS_REMEMBER, on ? '1' : '0'); } catch (_) {}
  }

  function loadSession() {
    var ss = null;
    try { ss = readJson(sessionStorage, LS_SESSION); } catch (_) {}
    return ss || readJson(localStorage, LS_SESSION);
  }

  function saveSession(session) {
    try { localStorage.removeItem(LS_SESSION); } catch (_) {}
    try { sessionStorage.removeItem(LS_SESSION); } catch (_) {}
    current = session || null;
    if (!session) return;
    var store = getRememberMe() ? localStorage : sessionStorage;
    try { store.setItem(LS_SESSION, JSON.stringify(session)); } catch (_) {}
  }

  function clearAuthStorage() {
    saveSession(null);
    try {
      sessionStorage.removeItem(SS_PKCE_VERIFIER);
      sessionStorage.removeItem(SS_REMEMBER);
    } catch (_) {}
  }

  function buildSession(data) {
    if (!data || !data.access_token || !data.user || !data.user.id) return null;
    return {
      access_token: data.access_token,
      refresh_token: data.refresh_token || '',
      expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000,
      user: { id: data.user.id, email: data.user.email || '' }
    };
  }

  function extractAuthError(json, status) {
    if (json && typeof json === 'object') {
      var m = json.error_description || json.msg || json.message || json.error || '';
      if (typeof m === 'string' && m.trim()) {
        if (/invalid login credentials/i.test(m)) return T('이메일 또는 비밀번호가 올바르지 않습니다.');
        if (/email not confirmed/i.test(m)) return T('이메일 인증이 필요합니다. 메일함을 확인해 주세요.');
        if (/user already registered/i.test(m)) return T('이미 가입된 이메일입니다. 로그인해 주세요.');
        if (/password should be at least/i.test(m)) return T('비밀번호는 최소 6자 이상 입력해 주세요.');
        return m.trim();
      }
    }
    return T('요청 실패 (HTTP {status})', { status: status || 'ERR' });
  }

  // Supabase가 멈췄을 때(무료 플랜 일시 정지 · 점검 · 장애) 보일 말 — 단어 · 기록은 기기에 먼저 저장되므로 사라지지 않음
  var SERVER_DOWN_MSG = T('로그인 서버에 연결하지 못했어요. 잠시 뒤 다시 시도해 주세요. 단어 · 기록은 이 기기에 그대로 남아 있어요.');
  function serverDownMsg() {
    return typeof navigator !== 'undefined' && navigator.onLine === false ? T('인터넷에 연결되어 있지 않아요. 연결을 확인한 뒤 다시 시도해 주세요.') : SERVER_DOWN_MSG;
  }
  // 로그인 서버가 응답하는지 짧게 확인 (/auth/v1/health). Google 로그인처럼 사이트를 떠나기 전에 씀
  async function checkServer(ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms || 5000);
    try {
      var res = await fetch(SUPABASE_URL + '/auth/v1/health', { headers: { apikey: SUPABASE_ANON_KEY }, signal: ctl ? ctl.signal : undefined });
      return res.ok;
    } catch (_) {
      return false;
    } finally {
      clearTimeout(timer);
    }
  }

  async function authFetch(path, opts) {
    var res;
    try {
      res = await fetch(SUPABASE_URL + path, {
        method: (opts && opts.method) || 'GET',
        headers: Object.assign({
          apikey: SUPABASE_ANON_KEY,
          'Content-Type': 'application/json'
        }, (opts && opts.headers) || {}),
        body: opts && opts.body ? JSON.stringify(opts.body) : undefined
      });
    } catch (err) {
      return { ok: false, status: 0, error: serverDownMsg() };
    }
    var data = null;
    try { data = await res.json(); } catch (_) {}
    if (!res.ok) return { ok: false, status: res.status, error: res.status >= 500 ? serverDownMsg() : extractAuthError(data, res.status) };
    return { ok: true, data: data };
  }

  // 유효한 세션 반환 (만료 1분 전이면 refresh_token으로 갱신). 실패 시 null
  var refreshing = null;
  async function ensureSession() {
    var s = await ensureSessionRaw();
    if (s) touchActivity(s);
    return s;
  }

  // 마지막 사용 기록 (장기 미접속 계정 안내용, schema.sql touch_my_activity) — 이 기기에서 하루 한 번만, 기다리지 않음.
  // 실패(네트워크)면 다음 호출에서 다시, 404(아직 SQL을 안 돌린 DB)면 그날은 그만.
  var activityTouching = false;
  function touchActivity(s) {
    if (activityTouching || !s || !s.user || !s.user.id) return;
    var d = new Date();
    var mark = s.user.id + '|' + d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate();
    try { if (localStorage.getItem('ottsub_activity_touch') === mark) return; } catch (_) { return; }
    activityTouching = true;
    fetch(SUPABASE_URL + '/rest/v1/rpc/touch_my_activity', {
      method: 'POST',
      headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_client: 'web' })
    }).then(function (res) {
      if (res.ok || res.status === 404) {
        try { localStorage.setItem('ottsub_activity_touch', mark); } catch (_) {}
      }
    }, function () {}).then(function () { activityTouching = false; });
  }

  async function ensureSessionRaw() {
    var s = current || loadSession();
    if (!s || !s.access_token) return null;
    if (s.expires_at && Date.now() < s.expires_at - 60000) {
      current = s;
      return s;
    }
    if (!s.refresh_token) return null;
    // 여러 요청이 동시에 갱신을 시도해도 한 번만 호출
    if (!refreshing) {
      refreshing = (async function () {
        var res = await authFetch('/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          body: { refresh_token: s.refresh_token }
        });
        if (!res.ok) {
          // 네트워크 오류(0) · 서버 오류(5xx — 일시 정지 · 점검)는 세션을 지우지 않고 다음에 다시 시도 (확장 supabase.js처럼 400 · 401만 로그아웃)
          if (res.status === 400 || res.status === 401 || res.status === 403) saveSession(null);
          return null;
        }
        var next = buildSession(res.data);
        saveSession(next);
        return next;
      })();
      refreshing.then(function () { refreshing = null; }, function () { refreshing = null; });
    }
    return refreshing;
  }

  async function restFetch(path, opts) {
    var s = await ensureSession();
    if (!s) return { ok: false, error: T('로그인이 만료되었습니다. 다시 로그인해 주세요.') };
    var res;
    try {
      res = await fetch(SUPABASE_URL + '/rest/v1/' + path, {
        method: (opts && opts.method) || 'GET',
        headers: Object.assign({
          apikey: SUPABASE_ANON_KEY,
          Authorization: 'Bearer ' + s.access_token,
          'Content-Type': 'application/json'
        }, (opts && opts.headers) || {}),
        body: opts && opts.body !== undefined ? JSON.stringify(opts.body) : undefined
      });
    } catch (err) {
      return { ok: false, status: 0, error: T('네트워크 오류: {v}', { v: (err && err.message) || T('연결 실패') }) };
    }
    if (!res.ok) {
      var detail = 'HTTP ' + res.status;
      try {
        var j = await res.json();
        if (j && (j.message || j.hint)) detail = j.message || j.hint;
      } catch (_) {}
      return { ok: false, status: res.status, error: detail };
    }
    if (res.status === 204) return { ok: true, data: null };
    var txt = await res.text();
    if (!txt) return { ok: true, data: null };
    try { return { ok: true, data: JSON.parse(txt) }; } catch (_) { return { ok: true, data: null }; }
  }

  function base64UrlEncode(bytes) {
    var bin = '';
    for (var i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  async function generatePkcePair() {
    if (!window.crypto || !window.crypto.getRandomValues || !window.crypto.subtle) return null;
    var raw = new Uint8Array(48);
    window.crypto.getRandomValues(raw);
    var verifier = base64UrlEncode(raw);
    var digest = await window.crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
    return { verifier: verifier, challenge: base64UrlEncode(new Uint8Array(digest)) };
  }

  // Google 로그인: 현재 페이지 주소로 돌아옴 (Supabase Redirect URLs에 study.html 등록 필요)
  // 로그인 서버가 응답하지 않으면 사이트를 떠나지 않고 { ok:false, error }를 돌려줌
  async function startGoogleLogin(remember) {
    if (!(await checkServer(5000))) return { ok: false, error: serverDownMsg() };
    setRememberMe(remember !== false);
    var redirectTo = window.location.origin + window.location.pathname;
    var authUrl = SUPABASE_URL + '/auth/v1/authorize?provider=google&redirect_to=' +
      encodeURIComponent(redirectTo) + '&prompt=select_account';
    try {
      var pkce = await generatePkcePair();
      if (pkce) {
        sessionStorage.setItem(SS_PKCE_VERIFIER, pkce.verifier);
        authUrl += '&code_challenge=' + encodeURIComponent(pkce.challenge) + '&code_challenge_method=s256';
      }
    } catch (_) {}
    window.location.href = authUrl;
    return { ok: true };
  }

  // OAuth 복귀 처리 (?code= PKCE 또는 #access_token= 암시적 흐름).
  // onStatus(msg, isError)로 진행 상황을 알림. 처리 후 주소창의 토큰/코드는 지움.
  // 반환: { session, handled }
  async function handleRedirect(onStatus) {
    var say = typeof onStatus === 'function' ? onStatus : function () {};
    var handled = false;
    var sp = window.location.search ? new URLSearchParams(window.location.search) : null;
    var qErr = sp ? (sp.get('error_description') || sp.get('error')) : '';
    var authCode = sp ? sp.get('code') : '';
    var keepHash = window.location.hash || '';

    if (qErr) {
      handled = true;
      say(T('Google 로그인 오류: {v}', { v: qErr }), true);
      try { history.replaceState(null, '', window.location.pathname + keepHash); } catch (_) {}
    } else if (authCode) {
      handled = true;
      say(T('Google 보안 로그인 확인 중...'), false);
      try { history.replaceState(null, '', window.location.pathname + keepHash); } catch (_) {}
      var verifier = '';
      try {
        verifier = sessionStorage.getItem(SS_PKCE_VERIFIER) || '';
        sessionStorage.removeItem(SS_PKCE_VERIFIER);
      } catch (_) {}
      if (verifier) {
        var pkceRes = await authFetch('/auth/v1/token?grant_type=pkce', {
          method: 'POST',
          body: { auth_code: authCode, code_verifier: verifier }
        });
        if (pkceRes.ok) {
          saveSession(buildSession(pkceRes.data));
        } else {
          say((pkceRes && pkceRes.error) || T('Google PKCE 인증에 실패했습니다.'), true);
        }
      } else {
        say(T('보안 검증 정보가 만료되었습니다. 다시 로그인해 주세요.'), true);
      }
    }

    var hash = window.location.hash ? window.location.hash.slice(1) : '';
    if (hash && /(^|&)(access_token|error|error_description)=/.test(hash)) {
      handled = true;
      var hp = new URLSearchParams(hash);
      var errDesc = hp.get('error_description') || hp.get('error');
      try { history.replaceState(null, '', window.location.pathname + window.location.search); } catch (_) {}
      if (errDesc) {
        say(T('Google 로그인 오류: {v}', { v: errDesc }), true);
      } else {
        var accessToken = hp.get('access_token');
        if (accessToken) {
          say(T('Google 계정 확인 중...'), false);
          var uRes = await authFetch('/auth/v1/user', { headers: { Authorization: 'Bearer ' + accessToken } });
          if (uRes.ok && uRes.data && uRes.data.id) {
            saveSession(buildSession({
              access_token: accessToken,
              refresh_token: hp.get('refresh_token') || '',
              expires_in: hp.get('expires_in') || 3600,
              user: uRes.data
            }));
          } else {
            say((uRes && uRes.error) || T('Google 사용자 정보를 불러오지 못했습니다.'), true);
          }
        }
      }
    }
    return { session: current, handled: handled };
  }

  async function signInWithPassword(email, password, remember) {
    setRememberMe(remember !== false);
    var res = await authFetch('/auth/v1/token?grant_type=password', {
      method: 'POST',
      body: { email: email, password: password }
    });
    if (!res.ok) return { ok: false, error: res.error };
    var s = buildSession(res.data);
    saveSession(s);
    return { ok: Boolean(s), session: s, error: s ? '' : T('로그인 응답이 올바르지 않습니다.') };
  }

  async function signUp(email, password, remember) {
    setRememberMe(remember !== false);
    var res = await authFetch('/auth/v1/signup', {
      method: 'POST',
      body: { email: email, password: password }
    });
    if (!res.ok) return { ok: false, error: res.error };
    if (res.data && res.data.access_token) {
      var s = buildSession(res.data);
      saveSession(s);
      return { ok: true, session: s };
    }
    return { ok: true, session: null, needsConfirm: true };
  }

  async function signOut() {
    var s = current || loadSession();
    if (s && s.access_token) {
      await authFetch('/auth/v1/logout', {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + s.access_token }
      }).catch(function () {});
    }
    clearAuthStorage();
  }

  // user_settings 읽기-병합-쓰기를 한 페이지 안에서 한 번에 하나씩 실행 (퀴즈 로그 · 카드 설정 푸시가 겹쳐 서로 덮어쓰지 않도록)
  var settingsChain = Promise.resolve();
  function withSettingsLock(fn) {
    var run = settingsChain.then(function () { return fn(); });
    settingsChain = run.catch(function () {});
    return run;
  }

  window.OttSubAuth = {
    withSettingsLock: withSettingsLock,
    SUPABASE_URL: SUPABASE_URL,
    SUPABASE_ANON_KEY: SUPABASE_ANON_KEY,
    getRememberMe: getRememberMe,
    setRememberMe: setRememberMe,
    loadSession: loadSession,
    saveSession: saveSession,
    getSession: function () { return current || loadSession(); },
    clearAuthStorage: clearAuthStorage,
    buildSession: buildSession,
    authFetch: authFetch,
    ensureSession: ensureSession,
    restFetch: restFetch,
    startGoogleLogin: startGoogleLogin,
    handleRedirect: handleRedirect,
    signInWithPassword: signInWithPassword,
    signUp: signUp,
    signOut: signOut
  };
})();
