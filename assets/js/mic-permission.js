// 🎤 마이크 권한 확인 · 되돌리는 방법 안내 (설정 › 소리) — Pages assets/와 확장 extension/src/lib/에 같은 파일
// - 브라우저는 한 번 '차단'한 사이트에 권한 요청 창을 다시 띄우지 못함 → 상태를 보여 주고, 아직 안 물어봤으면 버튼으로 요청,
//   차단이면 지금 브라우저 · 기기에 맞는 되돌리는 순서를 안내 (사용자가 주소창 자물쇠 · 기기 설정에서 직접 허용)
// - 상태: navigator.permissions.query({name:'microphone'}) (지원 안 하면 '알 수 없음' — 버튼을 눌러 확인)
// - 영상 사이트(넷플릭스 등) 채팅의 마이크 권한은 그 사이트 몫이라 여기서는 안내만 함 (opts.videoNote)
// window.OttSubMicPerm.renderInto(host, { cls?: 접두어(기본 'mp'), videoNote?: bool })
// 순수 DOM (innerHTML 없음). 문구는 OttSubI18n.t (i18n.js — 없으면 한국어 원문).
(function () {
  'use strict';
  if (window.OttSubMicPerm) return;

  function T(s, v) {
    var I = window.OttSubI18n;
    if (I) return I.t(s, v);
    return v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return v[k] != null ? String(v[k]) : m; }) : s;
  }

  // 번역할 문구 표시만 (바꾸는 건 쓸 때 T) — scripts/i18n-check.mjs가 키로 모음
  function N_(s) { return s; }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function platform() {
    var ua = navigator.userAgent || '';
    var iOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    return {
      ios: iOS,
      android: /Android/i.test(ua),
      samsung: /SamsungBrowser/i.test(ua),
      edge: /Edg\//.test(ua),
      standalone: standalone,
      ext: location.protocol === 'chrome-extension:' || location.protocol === 'moz-extension:'
    };
  }

  // 차단을 되돌리는 순서 (지금 브라우저 · 기기에 맞는 것만)
  function fixSteps(p) {
    if (p.ios) {
      var s = [
        T('Safari 주소창 왼쪽의 가가(ᴀA) 버튼 › 웹 사이트 설정 › 마이크를 허용으로 바꿉니다.'),
        T('그래도 안 되면 iPhone 설정 › 앱 › Safari › 마이크에서 허용으로 바꿉니다.'),
        T('페이지를 새로고침한 뒤 다시 마이크 버튼을 누릅니다.')
      ];
      if (p.standalone) s.unshift(T('홈 화면에 추가한 앱에서는 마이크가 막힐 수 있어요. Safari에서 이 페이지를 열어 주세요.'));
      return s;
    }
    if (p.android) {
      return [
        T('{icon} › 권한(또는 사이트 설정) › 마이크를 허용으로 바꿉니다.', { icon: p.samsung ? T('주소창 왼쪽 자물쇠') : T('주소창 왼쪽 아이콘(자물쇠 또는 설정 모양)') }),
        T('그래도 안 되면 휴대폰 설정 › 애플리케이션 › {app} › 권한 › 마이크를 허용으로 바꿉니다.', { app: p.samsung ? T('삼성 인터넷') : T('이 브라우저(Chrome 등)') }),
        T('페이지를 새로고침한 뒤 다시 마이크 버튼을 누릅니다.')
      ];
    }
    if (p.ext) {
      return [
        T('주소창 왼쪽 자물쇠(또는 퍼즐 · 사이트 정보 아이콘)를 누르고 마이크를 허용으로 바꿉니다.'),
        T('목록에 마이크가 없으면 {url} 에서 차단 목록의 OttSub을 지웁니다.', { url: (p.edge ? 'edge' : 'chrome') + '://settings/content/microphone' }),
        T('이 페이지를 새로고침한 뒤 다시 마이크 버튼을 누릅니다.')
      ];
    }
    return [
      T('주소창 왼쪽 자물쇠(사이트 정보) 아이콘 › 마이크를 허용으로 바꿉니다.'),
      T('Windows에서는 설정 › 개인 정보 및 보안 › 마이크에서 브라우저의 마이크 사용이 켜져 있는지도 확인합니다.'),
      T('페이지를 새로고침한 뒤 다시 마이크 버튼을 누릅니다.')
    ];
  }

  // 표의 원문은 show()에서 T()로 바꿈 (언어를 바꾼 뒤에도 맞게)
  var STATE_TEXT = {
    granted: [N_('허용됨'), N_('마이크를 쓸 수 있어요. 말하기 퀴즈와 채팅 마이크가 바로 동작합니다.')],
    prompt: [N_('아직 안 물어봄'), N_('처음 마이크 버튼을 누르면 브라우저가 마이크를 허용할지 묻습니다. 아래 버튼으로 미리 허용해 둘 수 있어요.')],
    denied: [N_('차단됨'), N_('예전에 차단을 눌러서 브라우저가 다시 묻지 않아요. 아래 순서대로 직접 허용해 주세요.')],
    unknown: [N_('확인 필요'), N_('이 브라우저는 권한 상태를 알려 주지 않아요. 아래 버튼을 눌러 확인해 보세요.')],
    dismissed: [N_('허용 안 됨'), N_('권한 창이 닫혔어요. 버튼을 다시 누르고 창에서 허용을 눌러 주세요. 여러 번 닫으면 브라우저가 자동으로 차단할 수 있어요.')],
    nodevice: [N_('마이크 없음'), N_('이 기기에서 마이크를 찾지 못했어요. 마이크(이어폰 마이크 포함)를 연결했는지 확인해 주세요.')],
    unsupported: [N_('지원 안 함'), N_('이 브라우저는 마이크를 쓸 수 없어요. 최신 Chrome · Edge · Safari를 써 주세요.')]
  };

  function renderInto(host, opts) {
    if (!host) return;
    var o = opts || {};
    var pre = o.cls || 'mp';
    var p = platform();
    host.textContent = '';
    var box = el('div', pre + '-box');
    var row = el('div', pre + '-row');
    var badge = el('span', pre + '-badge');
    var desc = el('span', pre + '-desc');
    row.appendChild(badge);
    row.appendChild(desc);
    box.appendChild(row);
    var actions = el('div', pre + '-actions');
    var btn = el('button', 'btn btn-sm ' + pre + '-btn', T('🎤 마이크 권한 확인'));
    btn.type = 'button';
    actions.appendChild(btn);
    box.appendChild(actions);
    var steps = el('ol', pre + '-steps');
    steps.hidden = true;
    fixSteps(p).forEach(function (t) { steps.appendChild(el('li', '', t)); });
    box.appendChild(steps);
    if (o.videoNote) {
      box.appendChild(el('p', pre + '-note', T('영상 화면(넷플릭스 · 유튜브 등) 채팅의 마이크는 그 사이트의 권한을 따로 씁니다. 그 사이트 주소창 자물쇠 › 마이크에서 허용해 주세요.')));
    }
    host.appendChild(box);

    function show(state) {
      var t = STATE_TEXT[state] || STATE_TEXT.unknown;
      badge.textContent = T(t[0]);
      badge.className = pre + '-badge is-' + state;
      desc.textContent = T(t[1]);
      steps.hidden = state !== 'denied';
      btn.textContent = state === 'granted' || state === 'nodevice' ? T('🎤 다시 확인') : state === 'denied' ? T('🎤 허용했으면 다시 확인') : T('🎤 마이크 허용하기');
      btn.disabled = state === 'unsupported';
    }

    var canAsk = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
    var status = null;
    // 권한 상태 읽기 → state 문자열 (못 읽으면 '')
    function readState() {
      if (!navigator.permissions || !navigator.permissions.query) return Promise.resolve('');
      return navigator.permissions.query({ name: 'microphone' }).then(function (st) {
        if (!status) {
          status = st;
          st.onchange = function () { show(st.state); };
        }
        return st.state || '';
      }).catch(function () { return ''; });
    }
    function query() {
      if (!canAsk) { show('unsupported'); return Promise.resolve(); }
      return readState().then(function (s) { show(s || 'unknown'); });
    }

    // 실제로 마이크를 한 번 열어 봄 (아직 안 물어봤으면 브라우저가 묻고, 허용되면 바로 닫음)
    btn.addEventListener('click', function () {
      if (!canAsk) return;
      btn.disabled = true;
      // 결과는 이 시도에서 정함 (뒤에 상태를 다시 읽어 덮어쓰지 않음 — 허용 · 마이크 없음이 사라짐)
      navigator.mediaDevices.getUserMedia({ audio: true }).then(function (stream) {
        stream.getTracks().forEach(function (t) { t.stop(); });
        show('granted');
      }).catch(function (err) {
        var name = err && err.name;
        if (name === 'NotFoundError' || name === 'OverconstrainedError') { show('nodevice'); return; }
        if (name !== 'NotAllowedError' && name !== 'SecurityError') { show('unknown'); return; }
        // 거절: 창을 그냥 닫은 것이면 상태가 아직 'prompt'로 남음 (Chrome)
        return readState().then(function (s) { show(s === 'prompt' ? 'dismissed' : 'denied'); });
      }).then(function () { btn.disabled = false; });
    });

    query();
  }

  window.OttSubMicPerm = { renderInto: renderInto };
})();
