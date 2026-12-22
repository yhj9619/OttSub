  (function () {
    'use strict';

    // 화면 다국어 (assets/js/i18n.js — 없으면 한국어 원문)
    var I18n = window.OttSubI18n || null;
    function T(s, v) { return I18n ? I18n.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, function (m, k) { return k in v ? v[k] : m; }) : s); }

    var SUPABASE_URL = 'https://bgbdzikbteiheghagdst.supabase.co';
    var SUPABASE_ANON_KEY = 'sb_publishable_r0ZPsQA3Pg4-hvEdiT2cWw_nZz0F7_3';

    var LS_SESSION = 'ottsub_web_session';
    var LS_CACHE = 'ottsub_web_cache';
    var LS_PREFS = 'ottsub_cards_prefs';
    var LS_UID = 'ottsub_cards_uid';
    var LS_AI_KEY = 'ottsub_web_gemini_key';
    var LS_AI_MODEL = 'ottsub_web_gemini_model';
    var LS_AI_WORKING = 'ottsub_web_gemini_working_model';
    var LS_AI_SCOPE = 'ottsub_web_gemini_scope';
    var VALID_GEMINI_MODELS = ['auto', 'gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash'];

    var DEFAULT_PREFS = {
      theme: 'default',
      night: false,
      dailyNewLimit: 20,
      dailyReviewLimit: 100,
      studyMode: 'word_to_ko',
      cardFont: 'gothic',
      frontReading: 'hide',
      frontSentence: 'hint',
      exampleBox: 'card',
      highlightStyle: 'tint',
      toneMode: 'both',
      fontScale: 1,
      centerAlign: true,
      showBadge: true,
      dictLink: true,
      collapseDict: true,
      hideDict: false,
      autoTts: false,
      updatedAt: 0
    };

    var FONT_PRESETS = {
      gothic: "-apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Malgun Gothic', 'Noto Sans CJK KR', 'Noto Sans KR', 'PingFang SC', 'Hiragino Sans', Roboto, 'Segoe UI', sans-serif",
      serif: "'AppleMyungjo', 'Batang', 'Noto Serif CJK KR', 'Noto Serif KR', 'Songti SC', Georgia, 'Times New Roman', serif",
      mono: "Menlo, Consolas, 'Droid Sans Mono', 'Courier New', 'Malgun Gothic', monospace"
    };

    var DECO_DEFAULTS = {
      bgType: 'solid', bgColor: '#ffffff', bgColor2: '#dbeafe', bgDir: 'down', bgPattern: 'dots',
      box: 'none', boxColor: '#ffffff', border: 'none', borderColor: '#cbd5e1',
      divider: 'solid', dividerColor: '#cbd5e1', ornament: 'none',
      textColor: '#202124', mutedColor: '#64748b'
    };

    var STRIPE_COLORS = {
      obang: ['#1f4e9c', '#c8102e', '#f2b705', '#e3dccb', '#1a1a1a'],
      dancheong: ['#1d3f8f', '#f4efe4', '#2e7d5b', '#e8b51a', '#b8321f', '#e8b51a', '#2e7d5b', '#f4efe4', '#1d3f8f'],
      najeon: ['#e9f3f1', '#bfe3e6', '#d9c9ef', '#f3d6e4', '#c9eadb', '#f6efd9', '#c4d7f2']
    };
    var NIGHT_BLACK = '#777777';
    var BANGWI_COLORS = { top: '#1a1a1a', right: '#1f4e9c', bottom: '#c8102e', left: '#fbfaf5' };
    var BG_DIR_CSS = { down: 'to bottom', right: 'to right', diagonal: '135deg' };
    var TAEGEUK_SVG = "<svg xmlns='http://www.w3.org/2000/svg' viewBox='-50 -50 100 100'><g transform='rotate(33.7)'><circle r='50' fill='#0047a0'/><path fill='#cd2e3a' d='M-50 0A50 50 0 0 1 50 0A25 25 0 0 0 0 0A25 25 0 0 1-50 0Z'/></g></svg>";
    var TAEGEUK_DATA_URI = 'url("data:image/svg+xml,' + encodeURIComponent(TAEGEUK_SVG) + '")';
    var TRIGRAMS = [
      { bars: [1, 1, 1], x: 'left', y: 'top' },
      { bars: [0, 1, 0], x: 'right', y: 'top' },
      { bars: [1, 0, 1], x: 'left', y: 'bottom' },
      { bars: [0, 0, 0], x: 'right', y: 'bottom' }
    ];

    var THEMES = [
      { id: 'default', name: T('기본'), group: 'basic', icon: '🤍', font: 'gothic', colors: ['#202124', '#1a73e8', '#5f6368'], deco: {} },
      { id: 'flashcard', name: T('링 단어장'), group: 'basic', icon: '🏷️', font: 'gothic', colors: ['#0f172a', '#2563eb', '#64748b'], deco: { bgType: 'pattern', bgColor: '#f8f7f2', bgColor2: '#e2e8f0', bgPattern: 'lines', box: 'shadow', boxColor: '#ffffff', border: 'thin', borderColor: '#e2e8f0', divider: 'solid', dividerColor: '#cbd5e1', textColor: '#0f172a', mutedColor: '#64748b' } },
      { id: 'sticky', name: T('스티키 메모'), group: 'basic', icon: '🟨', font: 'gothic', colors: ['#292524', '#b45309', '#78716c'], deco: { bgType: 'solid', bgColor: '#f4f4f5', box: 'shadow', boxColor: '#fef9c3', border: 'none', borderColor: '#fde047', divider: 'dashed', dividerColor: '#ca8a04', textColor: '#292524', mutedColor: '#78716c' } },
      { id: 'forest', name: T('포레스트'), group: 'basic', icon: '🌿', font: 'gothic', colors: ['#1b382b', '#2d6a4f', '#52796f'], deco: { bgType: 'solid', bgColor: '#edf3ee', box: 'round', boxColor: '#ffffff', border: 'thin', borderColor: '#b7d5bf', divider: 'solid', dividerColor: '#a3c9ad', textColor: '#1b382b', mutedColor: '#52796f' } },
      { id: 'paper', name: T('종이 노트'), group: 'basic', icon: '📒', font: 'gothic', colors: ['#3a3631', '#2f6496', '#6f6658'], deco: { bgType: 'pattern', bgColor: '#fcf7ea', bgColor2: '#d3e0ec', bgPattern: 'lines', border: 'left', borderColor: '#eba9a3', divider: 'dashed', dividerColor: '#c8bba2', textColor: '#3a3631', mutedColor: '#6f6658' } },
      { id: 'pastel', name: T('파스텔'), group: 'basic', icon: '🌸', font: 'gothic', colors: ['#4a4358', '#b83d70', '#6b6480'], deco: { bgType: 'gradient', bgColor: '#fde4ec', bgColor2: '#dcebfd', bgDir: 'diagonal', box: 'shadow', boxColor: '#ffffff', divider: 'dashed', dividerColor: '#f1bfd0', textColor: '#4a4358', mutedColor: '#6b6480' } },
      { id: 'dark', name: T('고급 다크'), group: 'basic', icon: '🖤', font: 'serif', colors: ['#f2ead8', '#e2bf68', '#a9aec0'], deco: { bgType: 'gradient', bgColor: '#161c2f', bgColor2: '#0b0f1b', bgDir: 'down', box: 'shadow', boxColor: '#1c2339', border: 'thin', borderColor: '#9c8240', divider: 'double', dividerColor: '#b8954a', textColor: '#f2ead8', mutedColor: '#a9aec0' } },
      { id: 'chalk', name: T('칠판'), group: 'basic', icon: '🟩', font: 'gothic', colors: ['#f3f1e7', '#f6d76b', '#b9c8bc'], deco: { bgType: 'pattern', bgColor: '#2c4a3e', bgColor2: '#e8f0e8', bgPattern: 'fiber', border: 'thick', borderColor: '#8a5a36', divider: 'dashed', dividerColor: '#d9d6c4', textColor: '#f3f1e7', mutedColor: '#b9c8bc' } },
      { id: 'ocean', name: T('바다'), group: 'basic', icon: '🌊', font: 'gothic', colors: ['#12324a', '#0b7a8a', '#587386'], deco: { bgType: 'gradient', bgColor: '#b5e3ec', bgColor2: '#4f8fc0', bgDir: 'down', box: 'shadow', boxColor: '#ffffff', divider: 'solid', dividerColor: '#a7d3e2', textColor: '#12324a', mutedColor: '#587386' } },
      { id: 'sheet', name: T('스프레드시트'), group: 'basic', icon: '📊', font: 'gothic', colors: ['#1f1f1f', '#217346', '#595959'], deco: { bgType: 'solid', bgColor: '#ffffff', box: 'sheet', boxColor: '#ffffff', border: 'none', borderColor: '#217346', divider: 'solid', dividerColor: '#d4d4d4', textColor: '#1f1f1f', mutedColor: '#595959' } },
      { id: 'hanji', name: T('한지'), group: 'trad', icon: '📜', font: 'serif', colors: ['#1f1a16', '#9e2a2b', '#6b5d4f'], deco: { bgType: 'pattern', bgColor: '#faf6ec', bgColor2: '#a08560', bgPattern: 'fiber', border: 'thin', borderColor: '#ddd0b6', divider: 'double', dividerColor: '#9e2a2b', textColor: '#1f1a16', mutedColor: '#6b5d4f' } },
      { id: 'obang', name: T('오방색'), group: 'trad', icon: '🌈', font: 'gothic', colors: ['#1f4e9c', '#c8102e', '#6b6252'], deco: { bgType: 'solid', bgColor: '#fbf8f1', border: 'obang', borderColor: '#1f4e9c', divider: 'obang', dividerColor: '#c8102e', textColor: '#1a1a1a', mutedColor: '#6b6252' } },
      { id: 'bangwi', name: T('방위 오방색'), group: 'trad', icon: '🧭', font: 'gothic', colors: ['#1f4e9c', '#c8102e', '#6b6252'], deco: { bgType: 'solid', bgColor: '#e8e2d2', box: 'round', boxColor: '#fdf6d6', border: 'bangwi', borderColor: '#1f4e9c', divider: 'solid', dividerColor: '#e0c35a', textColor: '#1a1a1a', mutedColor: '#6b6252' } },
      { id: 'irworobong', name: T('일월오봉도'), group: 'trad', icon: '🌄', font: 'serif', colors: ['#2b2118', '#b8321f', '#6b5d4f'], deco: { bgType: 'solid', bgColor: '#23406e', box: 'shadow', boxColor: '#f8f3e6', border: 'thin', borderColor: '#c9a24a', ornament: 'irworobong', divider: 'double', dividerColor: '#c9a24a', textColor: '#2b2118', mutedColor: '#6b5d4f' } },
      { id: 'dancheong', name: T('단청'), group: 'trad', icon: '🖌️', font: 'serif', colors: ['#2b2118', '#b8321f', '#6b5d4f'], deco: { bgType: 'solid', bgColor: '#2b5547', box: 'round', boxColor: '#f6efe0', border: 'dancheong', borderColor: '#b8321f', divider: 'dancheong', dividerColor: '#b8321f', textColor: '#2b2118', mutedColor: '#6b5d4f' } },
      { id: 'taegeuk', name: T('태극'), group: 'trad', icon: '☯️', font: 'gothic', colors: ['#cd2e3a', '#0047a0', '#5f6368'], deco: { bgType: 'solid', bgColor: '#ffffff', border: 'thin', borderColor: '#d5d9e0', ornament: 'taegeuk', divider: 'solid', dividerColor: '#9fb3d1', textColor: '#1a1a1a', mutedColor: '#5f6368' } },
      { id: 'jogakbo', name: T('조각보'), group: 'trad', icon: '🧵', font: 'gothic', colors: ['#3b3330', '#b5446e', '#7a6d66'], deco: { bgType: 'pattern', bgColor: '#f7f2e8', bgColor2: '#ffffff', bgPattern: 'jogakbo', box: 'shadow', boxColor: '#fffdf8', divider: 'dashed', dividerColor: '#e7a9b4', textColor: '#3b3330', mutedColor: '#7a6d66' } },
      { id: 'celadon', name: T('청자'), group: 'trad', icon: '🏺', font: 'serif', colors: ['#1f3a31', '#2e6b5a', '#5d7a6e'], deco: { bgType: 'gradient', bgColor: '#d7e8de', bgColor2: '#a8c9b6', bgDir: 'down', box: 'shadow', boxColor: '#f3f8f3', border: 'thin', borderColor: '#86ad99', divider: 'double', dividerColor: '#86ad99', textColor: '#1f3a31', mutedColor: '#5d7a6e' } },
      { id: 'najeon', name: T('자개'), group: 'trad', icon: '🐚', font: 'serif', colors: ['#f1ece4', '#f0b7c9', '#a9a4b0'], deco: { bgType: 'solid', bgColor: '#141216', box: 'shadow', boxColor: '#1c1a1f', border: 'najeon', borderColor: '#c4d7f2', divider: 'najeon', dividerColor: '#c4d7f2', textColor: '#f1ece4', mutedColor: '#a9a4b0' } },
      { id: 'munsal', name: T('문살'), group: 'trad', icon: '🪟', font: 'serif', colors: ['#2b2118', '#8a3b1f', '#6b5d4f'], deco: { bgType: 'pattern', bgColor: '#efe3c8', bgColor2: '#8a5a36', bgPattern: 'munsal', box: 'round', boxColor: '#f8f2e4', border: 'thick', borderColor: '#7a5230', divider: 'solid', dividerColor: '#b08a5f', textColor: '#2b2118', mutedColor: '#6b5d4f' } },
      { id: 'minhwa', name: T('민화'), group: 'trad', icon: '🌺', font: 'gothic', colors: ['#3d2b2b', '#c43d6b', '#7a6a62'], deco: { bgType: 'gradient', bgColor: '#fbe1e7', bgColor2: '#e9f3d6', bgDir: 'diagonal', box: 'shadow', boxColor: '#fffaf5', divider: 'dashed', dividerColor: '#e79bb1', textColor: '#3d2b2b', mutedColor: '#7a6a62' } }
    ];

    function clearChildren(el) { if (el) while (el.firstChild) el.removeChild(el.firstChild); }
    function loadJson(key, fb) { try { var r = localStorage.getItem(key); return r ? JSON.parse(r) : fb; } catch (_) { return fb; } }
    function saveJson(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); } catch (_) {} }
    function loadSessionStore() {
      try { var ss = sessionStorage.getItem(LS_SESSION); if (ss) return JSON.parse(ss); } catch (_) {}
      return loadJson(LS_SESSION, null);
    }
    function saveSessionStore(session) {
      try {
        if (sessionStorage.getItem(LS_SESSION)) sessionStorage.setItem(LS_SESSION, JSON.stringify(session));
        else localStorage.setItem(LS_SESSION, JSON.stringify(session));
      } catch (_) {}
    }

    function normalizeHex(val) {
      var v = String(val || '').trim();
      if (/^[0-9a-f]{3}$/i.test(v) || /^[0-9a-f]{6}$/i.test(v)) v = '#' + v;
      if (/^#[0-9a-f]{3}$/i.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
      return /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : '#ffffff';
    }
    function hexToRgb(hex) { var v = normalizeHex(hex); return [parseInt(v.slice(1, 3), 16), parseInt(v.slice(3, 5), 16), parseInt(v.slice(5, 7), 16)]; }
    function getLuminance(hex) { var c = hexToRgb(hex); return 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; }
    function isDarkColor(hex) { return getLuminance(hex) < 128; }
    function mixHex(a, b, r) {
      var ca = hexToRgb(a), cb = hexToRgb(b);
      return '#' + ca.map(function (v, i) { var h = Math.round(v + (cb[i] - v) * r).toString(16); return h.length === 1 ? '0' + h : h; }).join('');
    }
    function hexToRgba(hex, a) { var c = hexToRgb(hex); return 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + a + ')'; }
    function hslToHex(h, s, l) {
      var c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2, r = 0, g = 0, b = 0;
      if (0 <= h && h < 60) { r = c; g = x; } else if (60 <= h && h < 120) { r = x; g = c; }
      else if (120 <= h && h < 180) { g = c; b = x; } else if (180 <= h && h < 240) { g = x; b = c; }
      else if (240 <= h && h < 300) { r = x; b = c; } else { r = c; b = x; }
      var toH = function (v) { var t = Math.round((v + m) * 255).toString(16); return t.length === 1 ? '0' + t : t; };
      return '#' + toH(r) + toH(g) + toH(b);
    }
    function toNightTone(hex, lightness, maxSat) {
      var satCap = maxSat == null ? 0.35 : maxSat;
      var rgb = hexToRgb(hex).map(function (v) { return v / 255; });
      var mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]), d = mx - mn, l = (mx + mn) / 2;
      var s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)), h = 0;
      if (d !== 0) {
        if (mx === rgb[0]) h = ((rgb[1] - rgb[2]) / d) % 6;
        else if (mx === rgb[1]) h = (rgb[2] - rgb[0]) / d + 2;
        else h = (rgb[0] - rgb[1]) / d + 4;
        h = Math.round(h * 60); if (h < 0) h += 360;
      }
      return hslToHex(h, Math.min(s, satCap), lightness);
    }
    function getNightFieldColor(hex) {
      if (getLuminance(hex) >= 150) return normalizeHex(hex);
      var rgb = hexToRgb(hex).map(function (v) { return v / 255; });
      var mx = Math.max(rgb[0], rgb[1], rgb[2]), mn = Math.min(rgb[0], rgb[1], rgb[2]), l = (mx + mn) / 2;
      var s = mx === mn ? 0 : (mx - mn) / (1 - Math.abs(2 * l - 1));
      return toNightTone(hex, s < 0.25 ? 0.8 : 0.72, s < 0.25 ? 0.15 : 0.85);
    }
    function ensureContrast(color, bg, minR) {
      var lum = function (hex) {
        var c = hexToRgb(hex).map(function (v) { var x = v / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
        return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      };
      var res = color;
      for (var i = 1; i <= 10; i++) {
        var la = lum(res), lb = lum(bg);
        if ((Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05) >= minR) break;
        res = mixHex(color, '#ffffff', i * 0.1);
      }
      return res;
    }

    function getDecoLook(theme, isNight) {
      var d = Object.assign({}, DECO_DEFAULTS, theme.deco || {});
      var hasBox = d.box !== 'none';
      var bgAvg = d.bgType === 'gradient' ? mixHex(d.bgColor, d.bgColor2, 0.5) : d.bgColor;
      var surfaceDark = isDarkColor(hasBox ? d.boxColor : bgAvg);
      var text = d.textColor;
      if (surfaceDark && isDarkColor(text)) text = '#f1f5f9';
      if (!surfaceDark && !isDarkColor(text)) text = '#202124';
      var look = {
        d: d, hasBox: hasBox, hasWrapper: hasBox || d.border !== 'none' || d.ornament !== 'none',
        surfaceDark: surfaceDark, text: text, accent: theme.colors[1] || '#2563eb', muted: theme.colors[2] || d.mutedColor || '#64748b',
        bgColor: d.bgColor, bgColor2: d.bgColor2, boxColor: d.boxColor, borderColor: d.borderColor, dividerColor: d.dividerColor,
        isNight: isNight, shadow: '0 8px 24px rgba(15, 23, 42, 0.11)', ornamentLine: surfaceDark ? 'rgba(255,255,255,0.45)' : 'rgba(0,0,0,0.5)'
      };
      if (!isNight) return look;
      if (!isDarkColor(bgAvg)) {
        look.bgColor = (d.bgType === 'solid' && d.bgColor === '#ffffff') ? '#23262d' : toNightTone(d.bgColor, d.bgType === 'gradient' ? 0.14 : 0.13);
        if (d.bgType === 'gradient') look.bgColor2 = toNightTone(d.bgColor2, 0.09);
        else if (d.bgType === 'pattern') look.bgColor2 = d.bgPattern === 'fiber' ? toNightTone(d.bgColor2, 0.7, 0.3) : toNightTone(d.bgColor2, 0.3, 0.3);
      }
      if (hasBox && !isDarkColor(d.boxColor)) {
        look.boxColor = d.box === 'sheet' ? toNightTone(d.boxColor, 0.12, 0.05) : toNightTone(mixHex(d.boxColor, bgAvg, 0.5), 0.18);
        look.shadow = '0 8px 26px rgba(0, 0, 0, 0.48)';
      }
      if (!surfaceDark) {
        var ns = hasBox ? look.boxColor : look.bgColor;
        look.text = '#f8fafc';
        look.accent = ensureContrast(getNightFieldColor(look.accent), ns, 4.5);
        look.muted = ensureContrast(getNightFieldColor(look.muted), ns, 3.8);
        look.ornamentLine = 'rgba(255,255,255,0.45)';
        look.borderColor = getLuminance(d.borderColor) >= 140 ? mixHex(d.borderColor, ns, 0.6) : mixHex(getNightFieldColor(d.borderColor), ns, 0.3);
        look.dividerColor = d.dividerColor === DECO_DEFAULTS.dividerColor ? '#475569' : mixHex(getNightFieldColor(d.dividerColor), ns, 0.35);
      }
      return look;
    }

    function getPatternCss(pattern, color, base) {
      if (pattern === 'jogakbo') {
        var dark = isDarkColor(base);
        var pals = ['#f3c9cf', '#cfe5da', '#f5e4ab', '#d8cfe8'].map(function (c) { return mixHex(c, base, dark ? 0.72 : 0.08); });
        return {
          image: ['linear-gradient(90deg,' + color + ' 0 2px,transparent 2px 35px,' + color + ' 35px 37px,transparent 37px)', 'linear-gradient(' + color + ' 0 2px,transparent 2px 43px,' + color + ' 43px 45px,transparent 45px)', 'conic-gradient(from 90deg at 36px 44px,' + pals[0] + ' 0 25%,' + pals[1] + ' 0 50%,' + pals[2] + ' 0 75%,' + pals[3] + ' 0)'].join(', '),
          size: '96px 72px'
        };
      }
      if (pattern === 'munsal') return { image: 'linear-gradient(' + color + ' 3px,transparent 3px),linear-gradient(90deg,' + color + ' 3px,transparent 3px)', size: '28px 40px' };
      if (pattern === 'grid') return { image: 'linear-gradient(' + color + ' 1px,transparent 1px),linear-gradient(90deg,' + color + ' 1px,transparent 1px)', size: '22px 22px' };
      if (pattern === 'lines') return { image: 'linear-gradient(transparent 31px,' + color + ' 31px)', size: '100% 32px' };
      if (pattern === 'fiber') {
        return {
          image: ['repeating-linear-gradient(115deg,' + hexToRgba(color, 0.06) + ' 0 1px,transparent 1px 7px)', 'repeating-linear-gradient(35deg,' + hexToRgba(color, 0.05) + ' 0 1px,transparent 1px 11px)', 'radial-gradient(circle at 25% 20%,' + hexToRgba(color, 0.1) + ',transparent 45%)', 'radial-gradient(circle at 80% 75%,' + hexToRgba(color, 0.08) + ',transparent 50%)'].join(', '),
          size: ''
        };
      }
      return { image: 'radial-gradient(' + color + ' 1.2px,transparent 1.6px)', size: '18px 18px' };
    }

    function getStripeImage(kind, seg, night) {
      var cols = (STRIPE_COLORS[kind] || []).map(function (c) { return (night && c === '#1a1a1a') ? NIGHT_BLACK : c; });
      if (kind === 'obang') {
        return 'linear-gradient(90deg,' + cols.map(function (c, i) { return c + ' ' + (i * (100 / cols.length)) + '% ' + ((i + 1) * (100 / cols.length)) + '%'; }).join(',') + ')';
      }
      return 'repeating-linear-gradient(90deg,' + cols.map(function (c, i) { return c + ' ' + (i * seg) + 'px ' + ((i + 1) * seg) + 'px'; }).join(',') + ')';
    }

    function getOrnamentLayers(kind, lineColor) {
      if (kind === 'irworobong') {
        var SKY = '#23406e', SUN = '#d23a2f', MOON = '#f3efe2', WATER = '#3f78ad', MOUNTAIN = '#2f7a6a';
        var pxs = function (n) { return Number((n * 0.72).toFixed(2)) + 'px'; };
        var band = '86px';
        var layers = [
          { img: 'radial-gradient(circle ' + pxs(15) + ' at 77% ' + pxs(32) + ',' + SUN + ' ' + pxs(14) + ',transparent ' + pxs(15) + ')', pos: 'left bottom', size: '100% ' + band },
          { img: 'radial-gradient(circle ' + pxs(13) + ' at 23% ' + pxs(32) + ',' + MOON + ' ' + pxs(12) + ',transparent ' + pxs(13) + ')', pos: 'left bottom', size: '100% ' + band },
          { img: 'radial-gradient(circle at 50% 100%,' + MOON + ' 0 ' + pxs(7) + ',' + WATER + ' ' + pxs(7) + ' ' + pxs(10) + ',transparent ' + pxs(10) + ')', pos: 'left 0 bottom ' + pxs(9), size: pxs(22) + ' ' + pxs(11), repeat: 'repeat-x' },
          { img: 'linear-gradient(' + WATER + ',' + WATER + ')', pos: 'left bottom', size: '100% ' + pxs(10) }
        ];
        [
          { cx: 50, w: 30, h: 88, color: mixHex(MOUNTAIN, '#000000', 0.15) },
          { cx: 27, w: 28, h: 62, color: MOUNTAIN },
          { cx: 73, w: 28, h: 62, color: MOUNTAIN },
          { cx: 8, w: 26, h: 42, color: mixHex(MOUNTAIN, '#ffffff', 0.12) },
          { cx: 92, w: 26, h: 42, color: mixHex(MOUNTAIN, '#ffffff', 0.12) }
        ].forEach(function (pk) {
          var posX = Number((((pk.cx - pk.w / 2) / (100 - pk.w)) * 100).toFixed(2)) + '%';
          layers.push({ img: 'radial-gradient(ellipse 50% 100% at 50% 100%,' + pk.color + ' 99%,transparent 100%)', pos: posX + ' bottom', size: pk.w + '% ' + pxs(pk.h) });
        });
        layers.push({ img: 'linear-gradient(' + SKY + ',' + SKY + ')', pos: 'left bottom', size: '100% ' + band });
        return layers;
      }
      if (kind === 'taegeuk') {
        var out = [{ img: TAEGEUK_DATA_URI, pos: 'center top 10px', size: '22px 22px' }];
        var W = 15, H = 3, GAP = 2, INSET = 10, HALF = 6;
        var bar = 'linear-gradient(' + lineColor + ',' + lineColor + ')';
        TRIGRAMS.forEach(function (tg) {
          tg.bars.forEach(function (solid, row) {
            var offY = tg.y === 'top' ? INSET + row * (H + GAP) : INSET + (2 - row) * (H + GAP);
            var segs = solid ? [{ off: 0, w: W }] : [{ off: 0, w: HALF }, { off: W - HALF, w: HALF }];
            segs.forEach(function (sg) {
              var offX = tg.x === 'left' ? INSET + sg.off : INSET + (W - sg.off - sg.w);
              out.push({ img: bar, pos: tg.x + ' ' + offX + 'px ' + tg.y + ' ' + offY + 'px', size: sg.w + 'px ' + H + 'px' });
            });
          });
        });
        return out;
      }
      return [];
    }

    function applyCanvasAndBoxTheme(canvasEl, boxEl, theme, isNight, cardFontKey) {
      var look = getDecoLook(theme, isNight), d = look.d;
      canvasEl.style.backgroundColor = d.bgType === 'gradient' ? look.bgColor2 : look.bgColor;
      canvasEl.style.color = look.text;
      canvasEl.style.fontFamily = FONT_PRESETS[cardFontKey] || FONT_PRESETS[theme.font] || FONT_PRESETS.gothic;
      if (d.bgType === 'gradient') {
        canvasEl.style.backgroundImage = 'linear-gradient(' + (BG_DIR_CSS[d.bgDir] || 'to bottom') + ',' + look.bgColor + ',' + look.bgColor2 + ')';
        canvasEl.style.backgroundSize = '';
      } else if (d.bgType === 'pattern') {
        var pat = getPatternCss(d.bgPattern, look.bgColor2, look.bgColor);
        canvasEl.style.backgroundImage = pat.image;
        canvasEl.style.backgroundSize = pat.size || '';
      } else {
        canvasEl.style.backgroundImage = '';
        canvasEl.style.backgroundSize = '';
      }

      boxEl.className = 'card-box';
      boxEl.removeAttribute('style');
      if (d.box === 'sheet') {
        var darkBox = isDarkColor(look.boxColor);
        var lineC = darkBox ? mixHex(look.boxColor, '#ffffff', 0.12) : mixHex(look.boxColor, '#000000', 0.12);
        var headC = darkBox ? mixHex(look.boxColor, '#ffffff', 0.07) : mixHex(look.boxColor, '#000000', 0.045);
        boxEl.classList.add('is-sheet');
        boxEl.style.setProperty('--sheet-line', lineC);
        boxEl.style.setProperty('--sheet-head', headC);
        boxEl.style.setProperty('--sheet-head-text', darkBox ? '#a3a3a3' : '#666666');
        boxEl.style.padding = '34px 12px 14px 50px';
        boxEl.style.minHeight = '170px';
        boxEl.style.overflow = 'hidden';
        boxEl.style.backgroundColor = look.boxColor;
        boxEl.style.backgroundImage = 'linear-gradient(' + lineC + ' 1px,transparent 1px),linear-gradient(90deg,' + lineC + ' 1px,transparent 1px)';
        boxEl.style.backgroundSize = '80px 24px';
        boxEl.style.backgroundPosition = '40px 24px';
        boxEl.style.border = '1px solid ' + lineC;
        boxEl.style.borderRadius = '6px';
        return look;
      }
      if (look.hasBox) {
        boxEl.style.padding = '18px 16px';
        boxEl.style.borderRadius = '15px';
        boxEl.style.backgroundColor = look.boxColor;
        if (d.box === 'shadow') boxEl.style.boxShadow = look.shadow;
      } else {
        boxEl.style.padding = '14px 12px';
        if (d.border === 'thin' || d.border === 'thick') boxEl.style.borderRadius = '10px';
      }
      if (d.border === 'thin') boxEl.style.border = '1px solid ' + look.borderColor;
      else if (d.border === 'thick') boxEl.style.border = '3px solid ' + look.borderColor;
      else if (d.border === 'left') { boxEl.style.borderLeft = '6px solid ' + look.borderColor; boxEl.style.borderRadius = look.hasBox ? '12px' : '4px'; }
      else if (d.border === 'bangwi') {
        boxEl.style.borderStyle = 'solid'; boxEl.style.borderWidth = '6px';
        boxEl.style.borderColor = (look.isNight ? NIGHT_BLACK : BANGWI_COLORS.top) + ' ' + BANGWI_COLORS.right + ' ' + BANGWI_COLORS.bottom + ' ' + BANGWI_COLORS.left;
        boxEl.style.borderRadius = '8px';
      }
      if (d.ornament === 'taegeuk') boxEl.style.paddingTop = '44px';
      if (d.ornament === 'irworobong') boxEl.style.paddingBottom = '98px';

      var layers = getOrnamentLayers(d.ornament, look.ornamentLine);
      if (STRIPE_COLORS[d.border]) {
        var stImg = getStripeImage(d.border, 12, look.isNight);
        layers.push({ img: stImg, pos: 'left top', size: '100% 6px' }, { img: stImg, pos: 'left bottom', size: '100% 6px' });
        if (!look.hasBox) { boxEl.style.paddingTop = '18px'; boxEl.style.paddingBottom = '18px'; }
      }
      if (layers.length) {
        boxEl.style.backgroundImage = layers.map(function (l) { return l.img; }).join(', ');
        boxEl.style.backgroundPosition = layers.map(function (l) { return l.pos; }).join(', ');
        boxEl.style.backgroundSize = layers.map(function (l) { return l.size; }).join(', ');
        boxEl.style.backgroundRepeat = layers.map(function (l) { return l.repeat || 'no-repeat'; }).join(', ');
      }
      return look;
    }

    function detectTone(s) {
      if (/[āēīōūǖĀĒĪŌŪǕ]/.test(s)) return 1;
      if (/[áéíóúǘÁÉÍÓÚǗ]/.test(s)) return 2;
      if (/[ǎěǐǒǔǚǍĚǏǑǓǙ]/.test(s)) return 3;
      if (/[àèìòùǜÀÈÌÒÙǛ]/.test(s)) return 4;
      var m = String(s || '').match(/([1-4])$/);
      return m ? parseInt(m[1], 10) : 5;
    }
    function appendToneReading(el, txt, on) {
      if (!on) { el.textContent = txt; return; }
      String(txt || '').split(/(\s+)/).forEach(function (part) {
        if (!part) return;
        if (/^\s+$/.test(part) || !/[A-Za-züÜāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜ:]/.test(part)) el.appendChild(document.createTextNode(part));
        else { var sp = document.createElement('span'); sp.className = 'ott-tone-' + detectTone(part); sp.textContent = part; el.appendChild(sp); }
      });
    }
    function appendToneWord(el, word, rd, on) {
      var chars = Array.from(String(word || '').trim()), syls = String(rd || '').trim().split(/\s+/).filter(Boolean);
      if (!on || !/[\u4E00-\u9FFF]/.test(word) || !syls.length || chars.length !== syls.length) { el.textContent = word; return; }
      chars.forEach(function (ch, i) { var sp = document.createElement('span'); sp.className = 'ott-tone-' + detectTone(syls[i]); sp.textContent = ch; el.appendChild(sp); });
    }
    function appendHighlighted(el, sent, word, hl) {
      var text = String(sent || ''), target = String(word || '').trim();
      if (!target || hl === 'off') { el.textContent = text; return; }
      var cls = hl === 'underline' ? 'ott-hl-underline' : (hl === 'bold' ? 'ott-hl-bold' : 'ott-hl-tint');
      var isLatin = /^[A-Za-zÀ-ÖØ-öø-ÿ][A-Za-zÀ-ÖØ-öø-ÿ0-9'’-]*$/.test(target);
      var esc = target.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = isLatin ? new RegExp('(^|[^A-Za-zÀ-ÖØ-öø-ÿ0-9])(' + esc + ')(?=[^A-Za-zÀ-ÖØ-öø-ÿ0-9]|$)', 'gi') : new RegExp(esc, 'gi');
      var last = 0, matched = false, m;
      while ((m = re.exec(text)) !== null) {
        matched = true;
        if (m.index > last) el.appendChild(document.createTextNode(text.slice(last, m.index)));
        if (isLatin && m[1]) el.appendChild(document.createTextNode(m[1]));
        var sp = document.createElement('span'); sp.className = cls; sp.textContent = isLatin ? m[2] : m[0]; el.appendChild(sp);
        last = m.index + m[0].length; if (m[0].length === 0) break;
      }
      if (!matched) { el.textContent = text; return; }
      if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
    }

    var state = {
      prefs: Object.assign({}, DEFAULT_PREFS),
      previewBack: true,
      remoteSettingsBase: null,
      pushTimer: null,
      sample: { word: '认真', pinyin: 'rèn zhēn', korean: '진지하다, 성실하다', sentenceZh: '你认真的时候其实挺好看的。', sentenceKo: '네가 진지할 때는 사실 꽤 멋있어.', showTitle: '창란결', lang: 'zh' }
    };

    function showToast(msg) {
      var el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('is-hidden');
      clearTimeout(el._t);
      el._t = setTimeout(function () { el.classList.add('is-hidden'); }, 2000);
    }

    // ===== 🔊 발음 테스트 (기기 TTS 음성 진단) =====
    var TTS_TEST_LANGS = [
      { locale: 'zh-CN', label: T('중국어 (간체)'), sample: '你好，很高兴认识你。' },
      { locale: 'zh-TW', label: T('중국어 (번체)'), sample: '你好，很高興認識你。' },
      { locale: 'ja-JP', label: T('일본어'), sample: 'こんにちは、はじめまして。' },
      { locale: 'en-US', label: T('영어'), sample: 'Hello, nice to meet you.' },
      { locale: 'es-ES', label: T('스페인어'), sample: 'Hola, mucho gusto.' },
      { locale: 'fr-FR', label: T('프랑스어'), sample: 'Bonjour, enchanté.' }
    ];

    function ttsDiagLine(parent, text, style) {
      var d = document.createElement('div');
      d.textContent = text;
      if (style) d.style.cssText = style;
      parent.appendChild(d);
      return d;
    }

    function renderTtsDiag(box, diag) {
      while (box.firstChild) box.removeChild(box.firstChild);
      box.classList.remove('is-hidden');
      var ua = diag.userAgent || '';
      var isAndroid = /Android/i.test(ua);
      var isInApp = /KAKAOTALK|NAVER\(inapp|Instagram|FBAN|FBAV|Line\//i.test(ua);

      if (!diag.supported) {
        ttsDiagLine(box, T('❌ 이 브라우저는 발음 재생(Web Speech)을 지원하지 않습니다.'), 'font-weight:700;color:var(--red);');
      } else {
        ttsDiagLine(box, T('기기 음성 {n}개 감지됨', { n: diag.voiceCount }), 'font-weight:700;margin-bottom:6px;');
      }

      var missing = 0;
      var list = document.createElement('div');
      list.style.cssText = 'display:flex;flex-direction:column;gap:6px;';
      TTS_TEST_LANGS.forEach(function (t) {
        var ok = diag.supported && diag.hasVoiceFor(t.locale);
        if (!ok) missing++;
        var row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 10px;border:1px solid var(--line);border-radius:8px;';
        var name = document.createElement('span');
        var v = ok && window.OttSubTts.pickVoice(t.locale);
        name.textContent = (ok ? '✅ ' : '❌ ') + t.label + (v ? ' · ' + v.name : T(' · 음성 없음'));
        name.style.cssText = 'font-size:13px;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';
        var play = document.createElement('button');
        play.type = 'button';
        play.className = 'btn btn-sm';
        play.textContent = T('▶ 듣기');
        play.style.flexShrink = '0';
        play.disabled = !diag.supported;
        play.addEventListener('click', function () { window.OttSubTts.speak(t.sample, t.locale); });
        row.appendChild(name);
        row.appendChild(play);
        list.appendChild(row);
      });
      box.appendChild(list);

      if (isInApp || !diag.supported || diag.voiceCount === 0 || missing > 0) {
        var help = document.createElement('div');
        help.className = 'hint-note';
        help.style.marginTop = '10px';
        ttsDiagLine(help, T('💡 발음이 안 나올 때 확인해 주세요'), 'font-weight:700;margin-bottom:4px;');
        if (isInApp) ttsDiagLine(help, T('• 카카오톡·네이버 등 앱 안에서 연 페이지는 음성이 막혀 있을 수 있어요. Chrome에서 직접 열어 주세요.'));
        if (isAndroid) {
          ttsDiagLine(help, T('• 갤럭시: 설정 → 일반 → 텍스트 음성 변환(TTS) → 기본 엔진을 “Google 음성 인식 및 음성 합성”으로 바꿔 주세요. (삼성 TTS는 웹에서 재생이 안 되거나 중국어·일본어 음성이 없는 경우가 많아요)'));
          ttsDiagLine(help, T('• 같은 화면의 엔진 설정(⚙) → 음성 데이터 설치에서 필요한 언어(중국어·일본어 등)를 내려받아 주세요.'));
          ttsDiagLine(help, T('• 바꾼 뒤에는 홈 화면 앱(또는 Chrome)을 완전히 종료했다가 다시 열어야 적용됩니다.'));
        } else {
          ttsDiagLine(help, T('• 기기 설정의 음성/접근성 메뉴에서 해당 언어 음성을 추가한 뒤 브라우저를 다시 열어 주세요.'));
        }
        ttsDiagLine(help, T('• 기기 볼륨(미디어 음량)이 켜져 있는지도 확인해 주세요.'));
        box.appendChild(help);
      }

      if (diag.voiceCount > 0) {
        var det = document.createElement('details');
        det.style.marginTop = '8px';
        var sum = document.createElement('summary');
        sum.textContent = T('전체 음성 목록 보기 ({n}개)', { n: diag.voiceCount });
        sum.style.cssText = 'cursor:pointer;font-size:12.5px;color:var(--muted);';
        det.appendChild(sum);
        diag.voices.forEach(function (v) {
          ttsDiagLine(det, v.lang + ' — ' + v.name + (v.local ? T(' (기기 내장)') : T(' (온라인)')) + (v.isDefault ? T(' · 기본') : ''),
            'font-size:12px;color:var(--muted);padding:2px 0;');
        });
        box.appendChild(det);
      }
    }

    function bindTtsDiagnostics() {
      var btn = document.getElementById('tts-diag-btn');
      var box = document.getElementById('tts-diag-result');
      if (!btn || !box) return;
      btn.addEventListener('click', function () {
        if (!window.OttSubTts) { showToast(T('발음 모듈을 불러오지 못했습니다. 새로고침해 주세요.')); return; }
        window.OttSubTts.setNotifier(showToast);
        btn.disabled = true;
        btn.textContent = T('확인 중...');
        window.OttSubTts.diagnose(2000).then(function (diag) {
          renderTtsDiag(box, diag);
          btn.disabled = false;
          btn.textContent = T('다시 테스트');
        });
      });
    }

    function buildThemeGrids() {
      var basicWrap = document.getElementById('theme-grid-basic');
      var tradWrap = document.getElementById('theme-grid-trad');
      clearChildren(basicWrap);
      clearChildren(tradWrap);
      THEMES.forEach(function (th) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theme-btn' + (state.prefs.theme === th.id ? ' is-active' : '');
        btn.setAttribute('data-theme-id', th.id);
        var sw = document.createElement('div');
        sw.className = 'theme-swatch';
        var look = getDecoLook(th, false);
        sw.style.backgroundColor = look.hasBox ? look.boxColor : look.bgColor;
        if (look.d.bgType === 'gradient' && !look.hasBox) sw.style.backgroundImage = 'linear-gradient(135deg,' + look.bgColor + ',' + look.bgColor2 + ')';
        else if (STRIPE_COLORS[look.d.border]) sw.style.backgroundImage = getStripeImage(look.d.border, 6, false);
        else if (look.d.border === 'bangwi') {
          sw.style.borderWidth = '3px'; sw.style.borderStyle = 'solid';
          sw.style.borderColor = BANGWI_COLORS.top + ' ' + BANGWI_COLORS.right + ' ' + BANGWI_COLORS.bottom + ' ' + BANGWI_COLORS.left;
        }
        var ico = (window.OttSubIcons && typeof window.OttSubIcons.theme === 'function') ? window.OttSubIcons.theme(th.id, th.icon) : document.createElement('span');
        if (!ico.getAttribute('data-oi')) ico.textContent = th.icon;
        sw.appendChild(ico);
        var lbl = document.createElement('span'); lbl.textContent = th.name;
        btn.appendChild(sw); btn.appendChild(lbl);
        btn.addEventListener('click', function () {
          state.prefs.theme = th.id;
          state.prefs.cardFont = th.font || 'gothic';
          persistPrefs(T("'{name}' 테마 적용됨", { name: th.name }));
        });
        (th.group === 'trad' ? tradWrap : basicWrap).appendChild(btn);
      });
    }

    function syncUiControls() {
      Array.prototype.slice.call(document.querySelectorAll('.theme-btn')).forEach(function (b) {
        b.classList.toggle('is-active', b.getAttribute('data-theme-id') === state.prefs.theme);
      });
      document.getElementById('opt-daily-new').value = String(state.prefs.dailyNewLimit != null ? state.prefs.dailyNewLimit : 20);
      document.getElementById('opt-daily-review').value = String(state.prefs.dailyReviewLimit != null ? state.prefs.dailyReviewLimit : 100);
      document.getElementById('opt-study-mode').value = state.prefs.studyMode;
      document.getElementById('opt-front-reading').value = state.prefs.frontReading;
      document.getElementById('opt-front-sentence').value = state.prefs.frontSentence;
      document.getElementById('opt-auto-tts').checked = Boolean(state.prefs.autoTts);
      document.getElementById('opt-card-font').value = state.prefs.cardFont;
      document.getElementById('opt-font-scale').value = String(state.prefs.fontScale || 1);
      document.getElementById('opt-example-box').value = state.prefs.exampleBox;
      document.getElementById('opt-highlight-style').value = state.prefs.highlightStyle;
      document.getElementById('opt-tone-mode').value = state.prefs.toneMode;
      document.getElementById('opt-center-align').checked = Boolean(state.prefs.centerAlign);
      document.getElementById('opt-show-badge').checked = Boolean(state.prefs.showBadge);
      document.getElementById('opt-dict-link').checked = Boolean(state.prefs.dictLink);
      document.getElementById('opt-collapse-dict').checked = Boolean(state.prefs.collapseDict);
      document.getElementById('opt-hide-dict').checked = Boolean(state.prefs.hideDict);
      var nb = document.getElementById('preview-night-btn');
      nb.textContent = state.prefs.night ? T('☀️ 라이트') : T('🌙 다크');
      nb.classList.toggle('is-active', Boolean(state.prefs.night));
      document.getElementById('preview-flip-btn').textContent = state.previewBack ? T('🔄 앞면 보기') : T('🔄 뒷면 보기');
    }

    function renderPreview() {
      var canvas = document.getElementById('preview-canvas');
      clearChildren(canvas);
      var theme = THEMES.find(function (t) { return t.id === state.prefs.theme; }) || THEMES[0];
      var box = document.createElement('div');
      var look = applyCanvasAndBoxTheme(canvas, box, theme, Boolean(state.prefs.night), state.prefs.cardFont);
      var s = state.sample;
      var scale = Number(state.prefs.fontScale) || 1;
      var toneOn = /^zh/i.test(s.lang || 'zh') ? state.prefs.toneMode : 'off';

      var top = document.createElement('div');
      top.className = 'card-top-badges';
      if (state.prefs.showBadge && s.showTitle) {
        var badge = document.createElement('span');
        badge.className = 'ott-show-badge';
        badge.style.backgroundColor = hexToRgba(look.accent, look.surfaceDark || look.isNight ? 0.24 : 0.12);
        badge.style.color = look.accent;
        badge.textContent = '🎬 ' + s.showTitle;
        top.appendChild(badge);
      } else {
        top.appendChild(document.createElement('span'));
      }
      var sideTag = document.createElement('span');
      sideTag.className = 'card-side-tag';
      sideTag.style.color = look.muted;
      sideTag.textContent = state.previewBack ? T('미리보기 · 뒷면') : T('미리보기 · 앞면');
      top.appendChild(sideTag);
      box.appendChild(top);

      var row = document.createElement('div');
      row.className = 'ott-main-row' + (state.prefs.centerAlign ? ' is-center' : '');
      var isKoFront = state.prefs.studyMode === 'ko_to_word';

      if (isKoFront) {
        var kf = document.createElement('div');
        kf.className = 'ott-ko-line';
        kf.style.fontSize = Math.round(20 * scale) + 'px';
        kf.textContent = s.korean;
        row.appendChild(kf);
      } else {
        var wf = document.createElement('div');
        wf.className = 'ott-word-line';
        wf.style.fontSize = Math.round(25 * scale) + 'px';
        appendToneWord(wf, s.word, s.pinyin, toneOn === 'both');
        row.appendChild(wf);
        if (!state.previewBack && s.pinyin && state.prefs.frontReading === 'show') {
          var rfp = document.createElement('div');
          rfp.className = 'ott-reading-line';
          rfp.style.fontSize = Math.round(14.5 * scale) + 'px';
          rfp.style.color = look.muted;
          appendToneReading(rfp, s.pinyin, toneOn !== 'off');
          row.appendChild(rfp);
        }
        if (!state.previewBack && s.sentenceZh && (state.prefs.studyMode === 'context_to_ko' || state.prefs.frontSentence === 'show')) {
          var fex = document.createElement('div');
          fex.className = 'ott-example-box is-' + state.prefs.exampleBox;
          if (state.prefs.exampleBox === 'quote') fex.style.borderLeftColor = look.accent;
          var fso = document.createElement('div'); fso.className = 'ott-sent-orig'; fso.style.fontSize = Math.round(14.5 * scale) + 'px';
          appendHighlighted(fso, s.sentenceZh, s.word, state.prefs.highlightStyle);
          fex.appendChild(fso);
          row.appendChild(fex);
        }
      }

      if (state.previewBack) {
        var hr = document.createElement('div');
        hr.className = 'card-divider';
        if (STRIPE_COLORS[look.d.divider]) {
          hr.style.height = '5px'; hr.style.backgroundImage = getStripeImage(look.d.divider, 12, look.isNight); hr.style.border = 'none';
        } else {
          var lm = { solid: '1px solid ', dashed: '2px dashed ', double: '3px double ' };
          hr.style.borderTop = (lm[look.d.divider] || '1px solid ') + look.dividerColor;
        }
        row.appendChild(hr);

        if (isKoFront) {
          var wb = document.createElement('div');
          wb.className = 'ott-word-line';
          wb.style.fontSize = Math.round(24 * scale) + 'px';
          wb.style.color = look.accent;
          appendToneWord(wb, s.word, s.pinyin, toneOn === 'both');
          row.appendChild(wb);
        }
        if (s.pinyin) {
          var rb = document.createElement('div');
          rb.className = 'ott-reading-line';
          rb.style.fontSize = Math.round(14.5 * scale) + 'px';
          rb.style.color = look.muted;
          appendToneReading(rb, s.pinyin, toneOn !== 'off');
          row.appendChild(rb);
        }
        if (!isKoFront) {
          var kb = document.createElement('div');
          kb.className = 'ott-ko-line';
          kb.style.fontSize = Math.round(19 * scale) + 'px';
          kb.style.color = look.accent;
          kb.textContent = s.korean;
          row.appendChild(kb);
        }
        if (s.sentenceZh) {
          var bex = document.createElement('div');
          bex.className = 'ott-example-box is-' + state.prefs.exampleBox;
          if (state.prefs.exampleBox === 'quote') bex.style.borderLeftColor = look.accent;
          var bso = document.createElement('div'); bso.className = 'ott-sent-orig'; bso.style.fontSize = Math.round(14.5 * scale) + 'px';
          appendHighlighted(bso, s.sentenceZh, s.word, state.prefs.highlightStyle);
          bex.appendChild(bso);
          if (s.sentenceKo) {
            var bsk = document.createElement('div'); bsk.className = 'ott-sent-ko'; bsk.style.fontSize = Math.round(13 * scale) + 'px'; bsk.style.color = look.muted;
            bsk.textContent = s.sentenceKo; bex.appendChild(bsk);
          }
          row.appendChild(bex);
        }
      }

      box.appendChild(row);
      box.addEventListener('click', function () {
        state.previewBack = !state.previewBack;
        syncUiControls();
        renderPreview();
      });
      canvas.appendChild(box);
    }

    async function ensureSession() {
      // 공통 로그인 모듈(assets/js/auth-core.js)이 있으면 같은 세션 갱신 로직을 사용
      if (window.OttSubAuth) return window.OttSubAuth.ensureSession();
      var s = loadSessionStore();
      if (!s || !s.access_token) return null;
      if (s.expires_at && Date.now() < s.expires_at - 60000) return s;
      if (!s.refresh_token) return null;
      try {
        var res = await fetch(SUPABASE_URL + '/auth/v1/token?grant_type=refresh_token', {
          method: 'POST',
          headers: { apikey: SUPABASE_ANON_KEY, 'Content-Type': 'application/json' },
          body: JSON.stringify({ refresh_token: s.refresh_token })
        });
        if (!res.ok) return null;
        var data = await res.json();
        if (!data || !data.access_token || !data.user) return null;
        var next = { access_token: data.access_token, refresh_token: data.refresh_token || '', expires_at: Date.now() + (Number(data.expires_in) || 3600) * 1000, user: { id: data.user.id, email: data.user.email || '' } };
        saveSessionStore(next);
        return next;
      } catch (_) { return null; }
    }

    // ── 👤 프로필 › 언어 수준 ── (study.js와 같은 키, 바꾼 시각이 더 최근인 쪽이 이김 — PC supabase.js mergeSettingsObjects와 같은 규칙)
    var LS_LEVELS = 'ottsub_learner_levels_v1';
    var LS_LEVELS_AT = 'ottsub_learner_levels_at_v1';
    function localLevels() { var v = loadJson(LS_LEVELS, []); return Array.isArray(v) ? v : []; }
    function localLevelsAt() { return Number(loadJson(LS_LEVELS_AT, 0)) || 0; }
    function renderProfilePanel() {
      var host = document.getElementById('profile-levels');
      if (!host || !window.OttSubLearnerProfile) return;
      window.OttSubLearnerProfile.render(host, {
        get: localLevels,
        save: function (list) {
          saveJson(LS_LEVELS, list);
          saveJson(LS_LEVELS_AT, Date.now());
          return pushLevelsToCloud().then(function (r) {
            if (r === 'nologin') showToast(T('이 기기에 저장했어요. 로그인하면 PC 확장과 함께 씁니다.'));
            else if (!r) showToast(T('클라우드에 올리지 못했어요. 다음에 다시 올립니다.'));
          });
        }
      });
    }
    // 👤 프로필 › 랭킹: 닉네임 · 캐릭터 · 랭킹 공개 (공용 ranking-ui.js의 편집기 — 랭킹 화면에는 순위만 있고 여기로 보냄)
    // 저장하는 곳은 study.js getRankingApi와 같은 user_profiles 행
    var rankSession = null;
    var rankReady = false;
    async function rankRest(path, opts) {
      var s = await ensureSession();
      if (!s || !s.user || !s.user.id) return { ok: false, error: T('로그인 필요') };
      var o = opts || {};
      var headers = Object.assign({ apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token }, o.headers || {});
      if (o.body) headers['Content-Type'] = 'application/json';
      try {
        var res = await fetch(SUPABASE_URL + '/rest/v1/' + path, { method: o.method || 'GET', headers: headers, body: o.body ? JSON.stringify(o.body) : undefined });
        if (!res.ok) return { ok: false, error: 'HTTP ' + res.status };
        var txt = await res.text();
        return { ok: true, uid: s.user.id, data: txt ? JSON.parse(txt) : null };
      } catch (err) {
        return { ok: false, error: (err && err.message) || T('저장 실패') };
      }
    }
    function renderRankProfile() {
      var host = document.getElementById('rank-profile');
      if (!host || !window.OttSubRanking || typeof window.OttSubRanking.renderProfileInto !== 'function') return;
      rankReady = true;
      window.OttSubRanking.renderProfileInto(host, {
        isSignedIn: function () { return Boolean(rankSession && rankSession.user && rankSession.user.id); },
        getProfile: async function () {
          var uid = rankSession && rankSession.user ? rankSession.user.id : '';
          var r = await rankRest('user_profiles?user_id=eq.' + encodeURIComponent(uid) + '&limit=1');
          if (!r.ok) return r;
          var row = Array.isArray(r.data) && r.data[0] ? r.data[0] : null;
          return { ok: true, profile: row ? { nickname: row.nickname || '', avatar: row.avatar || '🐳', showInRanking: row.show_in_ranking === true } : null };
        },
        saveProfile: async function (prof) {
          var uid = rankSession && rankSession.user ? rankSession.user.id : '';
          if (!uid) return { ok: false, error: T('로그인 필요') };
          var r = await rankRest('user_profiles?on_conflict=user_id', {
            method: 'POST',
            headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
            body: [{
              user_id: uid,
              nickname: String(prof.nickname || '').trim().slice(0, 16),
              avatar: String(prof.avatar || '🐳'),
              show_in_ranking: prof.showInRanking === true,
              updated_at: new Date().toISOString()
            }]
          });
          return r.ok ? { ok: true } : { ok: false, error: r.error };
        }
      });
    }

    // 클라우드 값이 더 최근이면 받기, 이 기기 값이 더 최근이면 올리기
    function adoptRemoteLevels(remote) {
      if (!remote || typeof remote !== 'object') return;
      var rAt = Number(remote.learnerLevelsAt) || 0;
      var lAt = localLevelsAt();
      if (Array.isArray(remote.learnerLevels) && (rAt > lAt || (!lAt && !localLevels().length))) {
        saveJson(LS_LEVELS, remote.learnerLevels.filter(function (x) { return x && typeof x.lang === 'string'; }).slice(0, 20));
        saveJson(LS_LEVELS_AT, rAt);
        renderProfilePanel();
      } else if (lAt > rAt) {
        pushLevelsToCloud();
      }
    }
    function pushLevelsToCloud() {
      var A = window.OttSubAuth;
      return (A && A.withSettingsLock) ? A.withSettingsLock(pushLevelsNow) : pushLevelsNow();
    }
    async function pushLevelsNow() {
      var s = await ensureSession();
      if (!s || !s.user || !s.user.id) return 'nologin';
      try {
        var auth = { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token };
        var gRes = await fetch(SUPABASE_URL + '/rest/v1/user_settings?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1', { headers: auth });
        if (!gRes.ok) return false;
        var arr = await gRes.json();
        var remote = (Array.isArray(arr) && arr[0] && arr[0].settings && typeof arr[0].settings === 'object') ? arr[0].settings : {};
        var lAt = localLevelsAt();
        if ((Number(remote.learnerLevelsAt) || 0) > lAt) { adoptRemoteLevels(remote); return true; } // 그사이 다른 기기에서 바꿈
        var base = Object.assign({}, remote);
        delete base.geminiApiKey;
        delete base.deeplApiKey;
        base.learnerLevels = localLevels();
        base.learnerLevelsAt = lAt;
        var pRes = await fetch(SUPABASE_URL + '/rest/v1/user_settings?on_conflict=user_id', {
          method: 'POST',
          headers: Object.assign({ 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' }, auth),
          body: JSON.stringify([{ user_id: s.user.id, settings: base, updated_at: new Date().toISOString() }])
        });
        return pRes.ok;
      } catch (_) { return false; }
    }

    async function pushPrefsToCloud() {
      var s = await ensureSession();
      if (!s || !s.user || !s.user.id) return;
      try {
        var gRes = await fetch(SUPABASE_URL + '/rest/v1/user_settings?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1', {
          headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token }
        });
        if (!gRes.ok) return;
        var arr = await gRes.json();
        var remote = (Array.isArray(arr) && arr[0] && arr[0].settings && typeof arr[0].settings === 'object') ? arr[0].settings : {};
        var base = Object.assign({}, remote);
        delete base.geminiApiKey;
        delete base.deeplApiKey;
        if (remote.webCardsPrefs && (Number(remote.webCardsPrefs.updatedAt) || 0) > (Number(state.prefs.updatedAt) || 0)) {
          state.prefs = Object.assign({}, DEFAULT_PREFS, remote.webCardsPrefs);
          saveJson(LS_PREFS, state.prefs);
          syncUiControls();
          renderPreview();
        }
        base.webCardsPrefs = state.prefs;
        state.remoteSettingsBase = base;
        var pRes = await fetch(SUPABASE_URL + '/rest/v1/user_settings?on_conflict=user_id', {
          method: 'POST',
          headers: {
            apikey: SUPABASE_ANON_KEY,
            Authorization: 'Bearer ' + s.access_token,
            'Content-Type': 'application/json',
            Prefer: 'resolution=merge-duplicates,return=minimal'
          },
          body: JSON.stringify([{ user_id: s.user.id, settings: base, updated_at: new Date().toISOString() }])
        });
        if (pRes.ok) document.getElementById('sync-status-sub').textContent = T('클라우드 설정 동기화됨');
      } catch (_) {}
    }

    function persistPrefs(toastMsg) {
      state.prefs.updatedAt = Date.now();
      saveJson(LS_PREFS, state.prefs);
      syncUiControls();
      renderPreview();
      clearTimeout(state.pushTimer);
      state.pushTimer = setTimeout(pushPrefsToCloud, 700);
      if (toastMsg) showToast(toastMsg);
    }

    function bindPref(id, key, transform) {
      var el = document.getElementById(id);
      el.addEventListener('change', function () {
        var raw = el.type === 'checkbox' ? el.checked : el.value;
        state.prefs[key] = transform ? transform(raw) : raw;
        persistPrefs(T('설정 저장됨'));
      });
    }

    bindPref('opt-daily-new', 'dailyNewLimit', function (v) { return parseInt(v, 10) || 0; });
    bindPref('opt-daily-review', 'dailyReviewLimit', function (v) { return parseInt(v, 10) || 0; });
    bindPref('opt-study-mode', 'studyMode');
    bindPref('opt-front-reading', 'frontReading');
    bindPref('opt-front-sentence', 'frontSentence');
    bindPref('opt-auto-tts', 'autoTts', Boolean);
    if (window.OttSubSfx) {
      window.OttSubSfx.bindToggle(document.getElementById('opt-quiz-sfx'));
      window.OttSubSfx.bindPrefToggle(document.getElementById('opt-dictation-autoplay'), 'dictationAutoPlay');
      window.OttSubSfx.bindPrefToggle(document.getElementById('opt-speak-autoplay'), 'speakAutoPlay');
      window.OttSubSfx.bindPrefToggle(document.getElementById('opt-scramble-read'), 'scrambleReadAnswer');
      window.OttSubSfx.bindPrefToggle(document.getElementById('opt-mc-read'), 'mcReadAnswer');
    }
    bindTtsDiagnostics();
    // 🎤 마이크 권한 상태 · 차단 되돌리기 안내 (assets/js/mic-permission.js)
    function renderMicPerm() {
      if (window.OttSubMicPerm) window.OttSubMicPerm.renderInto(document.getElementById('mic-perm'));
    }
    renderMicPerm();
    // 내 언어: 저장된 언어로 정적 글자 바꾸기 + 선택 칸
    if (I18n) {
      I18n.init({ reloadOnMismatch: true }).then(function (lang) {
        if (lang !== 'ko') { I18n.applyDom(document); renderMicPerm(); if (rankReady) renderRankProfile(); }
      });
      bindAppLang();
    }
    function bindAppLang() {
      var box = document.getElementById('app-lang-box');
      var sel = document.getElementById('app-lang-select');
      if (!box || !sel || !I18n.devEnabled()) return;
      box.classList.remove('is-hidden');
      I18n.ready().then(function (lang) {
        I18n.LANGS.forEach(function (code) {
          var o = document.createElement('option');
          o.value = code;
          o.textContent = I18n.NAMES[code];
          sel.appendChild(o);
        });
        sel.value = lang;
      });
      sel.addEventListener('change', function () {
        // 화면 전체를 새 언어로 다시 그리는 가장 확실한 방법 = 새로고침
        I18n.setLang(sel.value).then(function () { location.reload(); });
      });
    }
    bindPref('opt-card-font', 'cardFont');
    bindPref('opt-font-scale', 'fontScale', parseFloat);
    bindPref('opt-example-box', 'exampleBox');
    bindPref('opt-highlight-style', 'highlightStyle');
    bindPref('opt-tone-mode', 'toneMode');
    bindPref('opt-center-align', 'centerAlign', Boolean);
    bindPref('opt-show-badge', 'showBadge', Boolean);
    bindPref('opt-dict-link', 'dictLink', Boolean);
    bindPref('opt-collapse-dict', 'collapseDict', Boolean);
    bindPref('opt-hide-dict', 'hideDict', Boolean);

    document.getElementById('preview-flip-btn').addEventListener('click', function () {
      state.previewBack = !state.previewBack;
      syncUiControls();
      renderPreview();
    });
    document.getElementById('preview-night-btn').addEventListener('click', function () {
      if (window.OttSubTheme) {
        var isD = window.OttSubTheme.toggle();
        state.prefs.night = isD;
        persistPrefs(isD ? T('전체 다크 모드 켜짐') : T('전체 라이트 모드 켜짐'));
      } else {
        state.prefs.night = !state.prefs.night;
        persistPrefs(state.prefs.night ? T('다크 카드 켜짐') : T('라이트 카드 켜짐'));
      }
    });
    window.addEventListener('ottsub-theme-change', function (e) {
      state.prefs.night = Boolean(e && e.detail && e.detail.dark);
      syncUiControls();
      renderPreview();
    });
    document.getElementById('reset-all-btn').addEventListener('click', function () {
      state.prefs = Object.assign({}, DEFAULT_PREFS);
      persistPrefs(T('모든 설정을 기본값으로 되돌렸습니다'));
    });

    // Local-only Gemini API Key Management (never uploaded to Supabase)
    function getStoredGeminiKey() {
      try {
        var sk = sessionStorage.getItem(LS_AI_KEY);
        if (sk) return { key: sk, scope: 'session' };
      } catch (_) {}
      try {
        var lk = localStorage.getItem(LS_AI_KEY);
        if (lk) return { key: lk, scope: 'local' };
      } catch (_) {}
      return { key: '', scope: 'local' };
    }

    function setAiKeyStatus(msg, mode) {
      var el = document.getElementById('ai-key-status');
      if (!el) return;
      el.textContent = msg;
      el.classList.remove('is-ok', 'is-err');
      if (mode === 'ok') el.classList.add('is-ok');
      else if (mode === 'err') el.classList.add('is-err');
    }

    function isModelUnavailableErr(status, msg) {
      if (status === 404) return true;
      return /(no longer available|not found|not supported|deprecated|model.*unavailable)/i.test(String(msg || ''));
    }

    function scoreDiscoveredModel(name) {
      var n = String(name || '').toLowerCase();
      var s = 0;
      if (n.indexOf('flash-lite') !== -1) s += 60;
      else if (n.indexOf('flash') !== -1) s += 45;
      var m = /gemini-(\d+(?:\.\d+)?)/.exec(n);
      if (m) s += parseFloat(m[1]) * 20;
      if (n.indexOf('latest') !== -1) s += 15;
      if (n.indexOf('preview') !== -1 || n.indexOf('exp') !== -1) s -= 40;
      return s;
    }

    async function discoverWebGeminiModels(key) {
      try {
        var res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', {
          headers: { 'x-goog-api-key': key }
        });
        if (!res.ok) return [];
        var data = await res.json();
        var list = Array.isArray(data && data.models) ? data.models : [];
        var usable = list.filter(function (m) {
          return m && typeof m.name === 'string' &&
            Array.isArray(m.supportedGenerationMethods) &&
            m.supportedGenerationMethods.indexOf('generateContent') !== -1 &&
            /gemini/i.test(m.name) &&
            !/embedding|imagen|veo|tts|audio|image|robotics|computer-use|vision|aqa/i.test(m.name);
        }).map(function (m) { return m.name.replace(/^models\//, ''); });
        usable.sort(function (a, b) { return scoreDiscoveredModel(b) - scoreDiscoveredModel(a); });
        return usable.slice(0, 6);
      } catch (_) {
        return [];
      }
    }

    function buildGeminiTestQueue(selectedModel) {
      var defaults = ['gemini-3.5-flash-lite', 'gemini-flash-lite-latest', 'gemini-flash-latest', 'gemini-2.5-flash'];
      var q = [];
      if (selectedModel && selectedModel !== 'auto' && selectedModel !== 'gemini-2.5-flash-lite') {
        q.push(selectedModel);
      }
      defaults.forEach(function (m) {
        if (q.indexOf(m) === -1) q.push(m);
      });
      return q;
    }

    function syncAiKeyUi() {
      var info = getStoredGeminiKey();
      var model = 'auto';
      var scopePref = info.key ? info.scope : 'local';
      try {
        model = localStorage.getItem(LS_AI_MODEL) || sessionStorage.getItem(LS_AI_MODEL) || model;
        if (!info.key) scopePref = localStorage.getItem(LS_AI_SCOPE) || 'local';
      } catch (_) {}
      if (model === 'gemini-2.5-flash-lite' || VALID_GEMINI_MODELS.indexOf(model) === -1) {
        model = 'auto';
      }
      var keyInp = document.getElementById('ai-gemini-key');
      var modelSel = document.getElementById('ai-gemini-model');
      var scopeSel = document.getElementById('ai-key-storage');
      if (keyInp) keyInp.value = info.key;
      if (modelSel) modelSel.value = model;
      if (scopeSel) scopeSel.value = scopePref === 'session' ? 'session' : 'local';
      if (info.key) {
        setAiKeyStatus(info.scope === 'session' ? T('로컬 키 저장됨 (이번 세션 전용 · 클라우드 미전송)') : T('로컬 키 저장됨 (이 브라우저 유지 · 클라우드 미전송)'), 'ok');
      } else {
        setAiKeyStatus(T('등록된 로컬 API 키가 없습니다. (없어도 일반 복습·퀴즈는 모두 동작합니다)'), '');
      }
    }

    document.getElementById('ai-key-toggle-btn').addEventListener('click', function () {
      var inp = document.getElementById('ai-gemini-key');
      if (!inp) return;
      var show = inp.type === 'password';
      inp.type = show ? 'text' : 'password';
      this.textContent = show ? T('🙈 숨김') : T('👁 보기');
    });

    document.getElementById('ai-key-save-btn').addEventListener('click', function () {
      var key = (document.getElementById('ai-gemini-key').value || '').trim();
      var model = document.getElementById('ai-gemini-model').value || 'auto';
      var scope = document.getElementById('ai-key-storage').value === 'session' ? 'session' : 'local';
      if (!key) {
        setAiKeyStatus(T('저장할 API 키를 먼저 입력해 주세요.'), 'err');
        return;
      }
      try {
        localStorage.removeItem(LS_AI_KEY);
        sessionStorage.removeItem(LS_AI_KEY);
        localStorage.removeItem(LS_AI_WORKING);
        sessionStorage.removeItem(LS_AI_WORKING);
        if (scope === 'session') sessionStorage.setItem(LS_AI_KEY, key);
        else localStorage.setItem(LS_AI_KEY, key);
        localStorage.setItem(LS_AI_MODEL, model);
        localStorage.setItem(LS_AI_SCOPE, scope);
      } catch (_) {
        setAiKeyStatus(T('브라우저 저장소 접근에 실패했습니다.'), 'err');
        return;
      }
      syncAiKeyUi();
      showToast(T('로컬 Gemini API 키가 저장되었습니다'));
    });

    document.getElementById('ai-key-clear-btn').addEventListener('click', function () {
      try {
        localStorage.removeItem(LS_AI_KEY);
        sessionStorage.removeItem(LS_AI_KEY);
        localStorage.removeItem(LS_AI_WORKING);
        sessionStorage.removeItem(LS_AI_WORKING);
      } catch (_) {}
      syncAiKeyUi();
      showToast(T('로컬 API 키가 삭제되었습니다'));
    });

    document.getElementById('ai-key-test-btn').addEventListener('click', async function () {
      var btn = this;
      var typedKey = (document.getElementById('ai-gemini-key').value || '').trim();
      var key = typedKey || getStoredGeminiKey().key;
      var selectedModel = document.getElementById('ai-gemini-model').value || 'auto';
      var scope = document.getElementById('ai-key-storage').value === 'session' ? 'session' : 'local';
      if (!key) {
        setAiKeyStatus(T('테스트할 API 키를 입력하거나 먼저 저장해 주세요.'), 'err');
        return;
      }
      btn.disabled = true;
      setAiKeyStatus(T('Gemini API 연결 테스트 중...'), '');
      try {
        var queue = buildGeminiTestQueue(selectedModel);
        var discoveredTried = false;
        var lastErr = T('연결에 실패했습니다.');
        var okModel = '';
        for (var i = 0; i < queue.length; i++) {
          var model = queue[i];
          var url = 'https://generativelanguage.googleapis.com/v1beta/models/' + encodeURIComponent(model) + ':generateContent';
          var useThinking = true;
          var tCfg = /^gemini-3/i.test(String(model || '')) ? { thinkingLevel: 'minimal' } : { thinkingBudget: 0 };
          var res = await fetch(url, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'x-goog-api-key': key
            },
            body: JSON.stringify({
              contents: [{ parts: [{ text: 'Reply with OK only.' }] }],
              generationConfig: { maxOutputTokens: 32, thinkingConfig: tCfg }
            })
          });
          if (res.status === 400 && useThinking) {
            var pErr = '';
            try {
              var ej0 = await res.clone().json();
              if (ej0 && ej0.error && ej0.error.message) pErr = ej0.error.message;
            } catch (_) {}
            if (!isModelUnavailableErr(400, pErr)) {
              res = await fetch(url, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  'x-goog-api-key': key
                },
                body: JSON.stringify({
                  contents: [{ parts: [{ text: 'Reply with OK only.' }] }],
                  generationConfig: { maxOutputTokens: 64 }
                })
              });
            }
          }
          if (res.ok) {
            okModel = model;
            break;
          }
          var errMsg = 'HTTP ' + res.status;
          try {
            var ej = await res.json();
            if (ej && ej.error && ej.error.message) errMsg = ej.error.message;
          } catch (_) {}
          lastErr = errMsg;
          if (isModelUnavailableErr(res.status, errMsg) || res.status === 503) {
            if (!discoveredTried && isModelUnavailableErr(res.status, errMsg)) {
              discoveredTried = true;
              var found = await discoverWebGeminiModels(key);
              found.forEach(function (fm) {
                if (queue.indexOf(fm) === -1) queue.push(fm);
              });
            }
            continue;
          }
          break;
        }
        if (!okModel) {
          setAiKeyStatus(T('연결 실패: {v}', { v: lastErr }), 'err');
        } else {
          try {
            if (scope === 'session') sessionStorage.setItem(LS_AI_WORKING, okModel);
            else localStorage.setItem(LS_AI_WORKING, okModel);
            localStorage.setItem(LS_AI_MODEL, selectedModel);
          } catch (_) {}
          setAiKeyStatus(T('✓ Gemini API 연결 성공! (사용 모델: {model})', { model: okModel }), 'ok');
        }
      } catch (_) {
        setAiKeyStatus(T('네트워크 오류로 연결 테스트에 실패했습니다.'), 'err');
      } finally {
        btn.disabled = false;
      }
    });
    syncAiKeyUi();

    // Hamburger drawer
    var menuToggle = document.getElementById('menu-toggle');
    var mobileDrawer = document.getElementById('mobile-drawer');
    function closeDrawer() {
      mobileDrawer.classList.add('is-hidden');
      menuToggle.setAttribute('aria-expanded', 'false');
      menuToggle.textContent = '☰';
    }
    menuToggle.addEventListener('click', function (e) {
      e.stopPropagation();
      var open = mobileDrawer.classList.contains('is-hidden');
      mobileDrawer.classList.toggle('is-hidden', !open);
      menuToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      menuToggle.textContent = open ? '✕' : '☰';
    });
    document.addEventListener('click', function (e) {
      if (!mobileDrawer.classList.contains('is-hidden') && !mobileDrawer.contains(e.target) && e.target !== menuToggle) closeDrawer();
    });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeDrawer(); });

    // Settings Tab Switcher (#study | #theme | #sound | #ai)
    // 화면 두 가지: 카드 설정(카드 탭의 ⚙️, ?from=cards 또는 #study·#theme) = 카드 학습 · 카드 디자인
    //             설정(하단 메뉴) = 소리 · AI API 키
    var cardMode = /[?&]from=cards\b/.test(window.location.search) || /^#(study|theme)$/.test(window.location.hash);
    var modeTabs = cardMode ? ['study', 'theme'] : ['profile', 'sound', 'ai'];
    (function applySettingsMode() {
      function hide(sel) {
        var el = document.querySelector(sel);
        if (el) el.classList.add('is-hidden');
      }
      (cardMode ? ['profile', 'sound', 'ai'] : ['study', 'theme']).forEach(function (k) { hide('#settings-tabs [data-stab="' + k + '"]'); });
      // 보이는 탭 수만큼 한 줄로 (카드 설정 2개 · 메뉴 설정 3개)
      var tabsEl = document.getElementById('settings-tabs');
      if (tabsEl) tabsEl.style.gridTemplateColumns = 'repeat(' + modeTabs.length + ', minmax(0, 1fr))';
      if (!cardMode) {
        hide('#back-to-cards-btn');
        hide('.action-bar');
        return;
      }
      var title = document.querySelector('.brand-title');
      if (title) title.textContent = T('카드 설정');
      document.title = T('OttSub 카드 설정');
      // 카드 설정은 공부 탭에서 들어오므로 하단 메뉴도 '공부'를 표시
      Array.prototype.slice.call(document.querySelectorAll('.bottom-nav .nav-tab')).forEach(function (a) {
        var on = /#study$/.test(a.getAttribute('href') || '');
        a.classList.toggle('is-active', on);
        a.removeAttribute('aria-current');
      });
    })();
    function normalizeSettingsTab(raw) {
      var k = String(raw || '').replace(/^#/, '').trim();
      return modeTabs.indexOf(k) >= 0 ? k : modeTabs[0];
    }

    function switchSettingsTab(tabKey, updateHash) {
      var key = normalizeSettingsTab(tabKey);
      Array.prototype.slice.call(document.querySelectorAll('#settings-tabs .settings-tab-btn')).forEach(function (btn) {
        var active = btn.getAttribute('data-stab') === key;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', active ? 'true' : 'false');
      });
      Array.prototype.slice.call(document.querySelectorAll('[data-spanel]')).forEach(function (p) {
        p.classList.toggle('is-hidden', p.getAttribute('data-spanel') !== key);
      });
      var resetBtn = document.getElementById('reset-all-btn');
      // 초기화는 카드 학습·디자인 설정 대상이므로 소리 · AI 키 탭에서는 숨김
      if (resetBtn) resetBtn.classList.toggle('is-hidden', key === 'ai' || key === 'sound' || key === 'profile');
      if (key === 'theme') renderPreview();
      if (updateHash) {
        try { history.replaceState(null, '', '#' + key); } catch (_) {}
      }
    }

    Array.prototype.slice.call(document.querySelectorAll('#settings-tabs .settings-tab-btn')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchSettingsTab(btn.getAttribute('data-stab'), true);
      });
    });
    window.addEventListener('hashchange', function () {
      switchSettingsTab(window.location.hash, false);
    });
    switchSettingsTab(window.location.hash, false);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () {});
    }

    // Boot
    (async function init() {
      state.prefs = Object.assign({}, DEFAULT_PREFS, loadJson(LS_PREFS, {}));
      var cached = loadJson(LS_CACHE, null);
      if (cached && Array.isArray(cached.vocab)) {
        var hit = cached.vocab.find(function (x) { return x && x.word && x.korean && x.sentenceZh; }) || cached.vocab[0];
        if (hit && hit.word) state.sample = hit;
      }
      buildThemeGrids();
      syncUiControls();
      renderPreview();
      renderProfilePanel();

      var s = await ensureSession();
      rankSession = s && s.user && s.user.id ? s : null;
      renderRankProfile();
      if (s && s.user && s.user.id) {
        var prevUid = '';
        try { prevUid = localStorage.getItem(LS_UID) || ''; } catch (_) {}
        if (prevUid && prevUid !== s.user.id) {
          ['ottsub_cards_prefs', 'ottsub_cards_srs', 'ottsub_cards_daily', 'ottsub_web_srs', 'ottsub_web_cache', LS_LEVELS, LS_LEVELS_AT].forEach(function (k) {
            try { localStorage.removeItem(k); } catch (_) {}
          });
          state.prefs = Object.assign({}, DEFAULT_PREFS);
          state.remoteSettingsBase = null;
          syncUiControls();
          renderPreview();
        }
        try { localStorage.setItem(LS_UID, s.user.id); } catch (_) {}
        document.getElementById('sync-status-sub').textContent = T('☁️ 로그인됨 · 클라우드 자동 반영'); // 이메일은 화면에 표시하지 않음
        try {
          var res = await fetch(SUPABASE_URL + '/rest/v1/user_settings?user_id=eq.' + encodeURIComponent(s.user.id) + '&limit=1', {
            headers: { apikey: SUPABASE_ANON_KEY, Authorization: 'Bearer ' + s.access_token }
          });
          if (res.ok) {
            var arr = await res.json();
            if (Array.isArray(arr) && arr[0] && arr[0].settings && typeof arr[0].settings === 'object') {
              state.remoteSettingsBase = arr[0].settings;
              adoptRemoteLevels(arr[0].settings);
              var rp = arr[0].settings.webCardsPrefs;
              if (rp && (!state.prefs.updatedAt || (Number(rp.updatedAt) || 0) > (Number(state.prefs.updatedAt) || 0))) {
                state.prefs = Object.assign({}, DEFAULT_PREFS, rp);
                saveJson(LS_PREFS, state.prefs);
                syncUiControls();
                renderPreview();
              }
            }
          }
        } catch (_) {}
      }
    })();
  })();
