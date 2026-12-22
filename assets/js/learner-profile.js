// 설정 › 👤 내 프로필 — 언어 수준 (여러 언어, 자격증 급수 기준)
// 시험 · 급수 목록은 Mecha Wanzi Anki 프롬프트 생성기(StudyWithWanzi)의 언어별 시험 프리셋을 바탕으로,
// 회화 연습 난이도를 맞출 수 있게 각 급수에 대략의 CEFR 단계를 붙였다.
// 저장: chrome.storage.local settings.learnerLevels = [{ lang, exam, level, cefr }]
// (API 키가 아니므로 클라우드 설정 동기화 대상이어도 괜찮음)
(function () {
  'use strict';
  // 화면 글만 번역(lib/i18n.js). 시험 · 급수 이름은 저장 · 동기화되는 값이라 원문 그대로 두고 보여 줄 때만 T().
  const T = (s, v) => (window.OttSubI18n ? window.OttSubI18n.t(s, v) : (v ? String(s).replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s));
  const N_ = (s) => s; // 표에만 올릴 값 (쓸 때 T)

  // 한국어(ko)는 한국어 학습자('내 언어'가 한국어가 아님 — I18n.learnsKorean)에게만 추가 목록에 보이고 맨 앞
  const LANGS = [
    ['ko', N_('한국어')],
    ['zh', N_('중국어')], ['ja', N_('일본어')], ['en', N_('영어')], ['es', N_('스페인어')], ['fr', N_('프랑스어')],
    ['de', N_('독일어')], ['pt', N_('포르투갈어')], ['ar', N_('아랍어')], ['ms', N_('인도네시아어·말레이어')],
    ['vi', N_('베트남어')], ['ru', N_('러시아어')], ['it', N_('이탈리아어')], ['th', N_('태국어')]
  ];

  // [급수 이름, CEFR]
  const CEFR = [[N_('A1 (입문)'), 'A1'], [N_('A2 (초급)'), 'A2'], [N_('B1 (중급)'), 'B1'], [N_('B2 (중상급)'), 'B2'], [N_('C1 (고급)'), 'C1'], [N_('C2 (최상급)'), 'C2']];
  const GENERAL = [[N_('입문'), 'A1'], [N_('초급'), 'A2'], [N_('중급'), 'B1'], [N_('중상급'), 'B2'], [N_('고급'), 'C1'], [N_('원어민 수준'), 'C2']];
  const EXAMS = {
    // TOPIK I 1 · 2급, TOPIK II 3 ~ 6급 (급수 이름은 다른 시험과 같은 키)
    ko: [['TOPIK', [[N_('1급'), 'A1'], [N_('2급'), 'A2'], [N_('3급'), 'B1'], [N_('4급'), 'B2'], [N_('5급'), 'C1'], [N_('6급'), 'C2']]]],
    en: [
      [N_('토익'), [[N_('600점'), 'A2'], [N_('700점'), 'B1'], [N_('760점'), 'B1'], [N_('800점'), 'B2'], [N_('850점'), 'B2'], [N_('900점 이상'), 'C1']]],
      [N_('오픽(OPIc)'), [['NL·NM', 'A1'], ['NH·IL', 'A2'], ['IM1', 'B1'], ['IM2', 'B1'], ['IM3', 'B2'], ['IH', 'B2'], ['AL', 'C1']]],
      [N_('토플 iBT'), [[N_('60점'), 'B1'], [N_('71점'), 'B1'], [N_('81점'), 'B2'], [N_('90점'), 'B2'], [N_('100점 이상'), 'C1']]],
      [N_('아이엘츠'), [['4.5', 'B1'], ['5.0', 'B1'], ['5.5', 'B1'], ['6.0', 'B2'], ['6.5', 'B2'], [N_('7.0 이상'), 'C1']]],
      [N_('텝스'), [[N_('300점'), 'A2'], [N_('340점'), 'B1'], [N_('372점'), 'B1'], [N_('400점'), 'B2'], [N_('450점 이상'), 'C1']]]
    ],
    ja: [
      ['JLPT', [['N5', 'A1'], ['N4', 'A2'], ['N3', 'B1'], ['N2', 'B2'], ['N1', 'C1']]],
      ['JPT', [[N_('550점'), 'A2'], [N_('650점'), 'B1'], [N_('740점'), 'B1'], [N_('800점'), 'B2'], [N_('900점 이상'), 'C1']]]
    ],
    zh: [
      ['HSK', [[N_('1급'), 'A1'], [N_('2급'), 'A1'], [N_('3급'), 'A2'], [N_('4급'), 'B1'], [N_('5급'), 'B2'], [N_('6급'), 'C1']]],
      [N_('신HSK'), [[N_('1급'), 'A1'], [N_('2급'), 'A1'], [N_('3급'), 'A2'], [N_('4급'), 'B1'], [N_('5급'), 'B2'], [N_('6급'), 'B2'], [N_('7-9급'), 'C1']]],
      ['HSKK', [[N_('초급'), 'A2'], [N_('중급'), 'B1'], [N_('고급'), 'C1']]],
      ['TOCFL', [[N_('1급'), 'A1'], [N_('2급'), 'A2'], [N_('3급'), 'B1'], [N_('4급'), 'B2'], [N_('5급'), 'C1'], [N_('6급'), 'C2']]]
    ],
    fr: [
      ['DELF', [['A1', 'A1'], ['A2', 'A2'], ['B1', 'B1'], ['B2', 'B2']]],
      ['DALF', [['C1', 'C1'], ['C2', 'C2']]]
    ],
    de: [[N_('괴테어학검정(Goethe)'), [['A1', 'A1'], ['A2', 'A2'], ['B1(ZD)', 'B1'], ['B2', 'B2'], ['C1', 'C1'], ['C2', 'C2']]]],
    es: [['DELE', [['A1', 'A1'], ['A2', 'A2'], ['B1', 'B1'], ['B2', 'B2'], ['C1', 'C1'], ['C2', 'C2']]]],
    ru: [[N_('토르플(TORFL)'), [[N_('기초'), 'A1'], [N_('기본'), 'A2'], [N_('1단계'), 'B1'], [N_('2단계'), 'B2'], [N_('3단계'), 'C1'], [N_('4단계'), 'C2']]]],
    it: [
      [N_('칠스(CILS)'), [['A1', 'A1'], ['A2', 'A2'], ['B1(Uno)', 'B1'], ['B2(Due)', 'B2'], ['C1(Tre)', 'C1'], ['C2(Quattro)', 'C2']]],
      [N_('첼리(CELI)'), [['1', 'A2'], ['2', 'B1'], ['3', 'B2'], ['4', 'C1'], ['5', 'C2']]]
    ],
    pt: [['CELPE-Bras', [['Intermediário', 'B1'], ['Intermediário Superior', 'B2'], ['Avançado', 'C1'], ['Avançado Superior', 'C2']]]]
  };
  // 처음 고를 때 기본값 (Anki 프롬프트 생성기의 언어별 기본 시험)
  const DEFAULT_EXAM = { ko: 'TOPIK', en: N_('토익'), ja: 'JLPT', zh: 'HSK', fr: 'DELF', de: N_('괴테어학검정(Goethe)'), es: 'DELE', ru: N_('토르플(TORFL)'), it: N_('칠스(CILS)'), pt: 'CELPE-Bras' };

  function learnsKorean() {
    const I = window.OttSubI18n;
    return Boolean(I && I.learnsKorean && I.learnsKorean());
  }

  function examsFor(lang) {
    return (EXAMS[lang] || []).concat([['CEFR', CEFR], [N_('일반 난이도'), GENERAL]]);
  }

  function levelsFor(lang, exam) {
    const e = examsFor(lang).filter((x) => x[0] === exam)[0];
    return e ? e[1] : GENERAL;
  }

  function langName(code) {
    const l = LANGS.filter((x) => x[0] === code)[0];
    return l ? l[1] : code;
  }

  function normalize(list) {
    const out = [];
    const seen = new Set();
    (Array.isArray(list) ? list : []).forEach((x) => {
      if (!x || typeof x !== 'object') return;
      const lang = String(x.lang || '');
      if (!LANGS.some((l) => l[0] === lang) || seen.has(lang)) return;
      const exams = examsFor(lang);
      const exam = exams.some((e) => e[0] === x.exam) ? x.exam : N_('일반 난이도');
      const levels = levelsFor(lang, exam);
      const lv = levels.filter((l) => l[0] === x.level)[0] || levels[Math.min(2, levels.length - 1)];
      seen.add(lang);
      out.push({ lang, exam, level: lv[0], cefr: lv[1] });
    });
    return out;
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  // host 안에 편집기를 그림. opts: { get(): list, save(list): Promise }
  function render(host, opts) {
    if (!host || !opts) return;
    let list = normalize(opts.get());
    let msgTimer = null;
    const msg = el('span', 'lp-msg');

    function commit() {
      list = normalize(list);
      Promise.resolve(opts.save(list)).then(() => {
        msg.textContent = T('저장됨 ✓');
        clearTimeout(msgTimer);
        msgTimer = setTimeout(() => { msg.textContent = ''; }, 1600);
      }).catch(() => { msg.textContent = T('저장하지 못했습니다'); });
      draw();
    }

    function draw() {
      host.textContent = '';
      if (!list.length) {
        host.appendChild(el('div', 'lp-empty', T('아직 고른 언어가 없습니다. 공부하는 언어를 추가하면 Gemini 회화 연습 · 퀴즈 · 설명이 그 수준에 맞춰집니다.')));
      }
      list.forEach((item, idx) => {
        const row = el('div', 'lp-row');
        const head = el('div', 'lp-row-head');
        head.appendChild(el('span', 'lp-lang', T(langName(item.lang))));
        const examSel = el('select', 'filter-select lp-exam');
        examsFor(item.lang).forEach(([name]) => {
          const o = el('option', '', T(name));
          o.value = name;
          examSel.appendChild(o);
        });
        examSel.value = item.exam;
        examSel.addEventListener('change', () => {
          const levels = levelsFor(item.lang, examSel.value);
          // 시험을 바꾸면 비슷한 CEFR 급수로 옮김
          const same = levels.filter((l) => l[1] === item.cefr)[0] || levels[Math.min(2, levels.length - 1)];
          list[idx] = { lang: item.lang, exam: examSel.value, level: same[0], cefr: same[1] };
          commit();
        });
        head.appendChild(examSel);
        const cefr = el('span', 'lp-cefr', `≈ CEFR ${item.cefr}`);
        cefr.title = T('유럽 공통 기준(A1 입문 ~ C2 최상급)으로 본 대략의 수준');
        head.appendChild(cefr);
        const del = el('button', 'lp-del', '✕');
        del.type = 'button';
        del.title = T('이 언어 빼기');
        del.addEventListener('click', () => {
          list.splice(idx, 1);
          commit();
        });
        head.appendChild(del);
        row.appendChild(head);

        const chips = el('div', 'lp-chips');
        levelsFor(item.lang, item.exam).forEach(([name, c]) => {
          const b = el('button', `lp-chip${name === item.level ? ' is-active' : ''}`, T(name));
          b.type = 'button';
          b.title = `≈ CEFR ${c}`;
          b.addEventListener('click', () => {
            list[idx] = { lang: item.lang, exam: item.exam, level: name, cefr: c };
            commit();
          });
          chips.appendChild(b);
        });
        row.appendChild(chips);
        host.appendChild(row);
      });

      const addRow = el('div', 'lp-add-row');
      const addSel = el('select', 'filter-select lp-add');
      const ph = el('option', '', T('+ 언어 추가'));
      ph.value = '';
      addSel.appendChild(ph);
      LANGS.filter((l) => !list.some((x) => x.lang === l[0]) && (l[0] !== 'ko' || learnsKorean())).forEach(([code, name]) => {
        const o = el('option', '', T(name));
        o.value = code;
        addSel.appendChild(o);
      });
      addSel.addEventListener('change', () => {
        const code = addSel.value;
        if (!code) return;
        const exam = DEFAULT_EXAM[code] || N_('일반 난이도');
        const levels = levelsFor(code, exam);
        const lv = levels[Math.min(2, levels.length - 1)];
        list.push({ lang: code, exam, level: lv[0], cefr: lv[1] });
        commit();
      });
      addRow.appendChild(addSel);
      addRow.appendChild(msg);
      host.appendChild(addRow);
    }

    draw();
  }

  window.OttSubLearnerProfile = { render, normalize, langName, LANGS };
})();
