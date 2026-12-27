/* OttSub 사전 레지스트리 — 언어 조합(배우는 언어 × 내 언어)마다 열 수 있는 외부 사전 링크 목록.
 *
 * ■ 한 곳에서만 관리
 * - 확장 extension/src/lib/dict-registry.js 와 Pages OttSub/assets/js/dict-registry.js 는 바이트 동일하게 유지.
 * - 쓰는 곳: 확장 languages.js getDictionaryLink(호버 팝업 · 단어장 · 카드) · Pages study-cards.js dictUrl.
 * - 설계: OttSubApp/docs/06-multilingual-design.md 3장.
 *
 * ■ 항목
 * - study: 배우는 언어(주 자막) 기본 코드 목록. '*' = 아무 언어(대체용).
 * - native: 내 언어 목록. '*' = 아무 언어.
 * - provider: 사전 이름표(naver · jisho · wordreference …). label: 화면에 보일 이름(고유명사라 번역 안 함).
 * - url: {q} 자리에 단어(encodeURIComponent)를 넣음. https만 허용.
 * - priority: 작을수록 먼저. 같은 값이면 study가 딱 맞는 항목이 '*'보다 먼저.
 *
 * ■ 내용
 * - 내 언어 ko: 네이버 언어별 사전 46종 + 그 밖의 언어는 네이버 통합 검색(예전과 같음).
 * - 내 언어 en · ja · zh-Hans · zh-Hant(설계 4단계, 2026-12-23): 한국어는 국립국어원 한국어기초사전(그 언어판) → 네이버,
 *   그 밖은 조합마다 1~2개(Jisho · MDBG · WordReference · Weblio · 有道 · Cambridge). 맞는 게 없으면 내 언어판 위키낱말사전
 *   (Wiktionary, 2026-12-25 추가, 우선순위 100 = 맨 뒤). 내 언어가 en · ja · zh-Hans · zh-Hant가 아니면 링크 없음 → 사전 버튼을 숨김.
 * - URL은 2026-12-23에 실제로 열어 확인(WordReference는 자동 요청을 막아 fren 형식으로 확인, 네이버 #/search는 한국어 사용자용과 같은 형식).
 * - native를 넘기지 않으면 지금 화면 언어(OttSubI18n.lang(), 없으면 ko).
 */
(function (root) {
  'use strict';

  var ns = (root.StudySub = root.StudySub || {});

  var NK = 'https://dict.naver.com/';
  var NQ = '/#/search?query={q}';

  // [study 코드들, 사전 이름(네이버 ○○사전), 검색 주소]
  var NAVER = [
    [['en'], '영어', 'https://en.dict.naver.com' + NQ],
    [['ja'], '일본어', 'https://ja.dict.naver.com' + NQ],
    [['zh', 'yue'], '중국어', 'https://zh.dict.naver.com' + NQ],
    [['fr'], '프랑스어', NK + 'frkodict' + NQ],
    [['de'], '독일어', NK + 'dekodict' + NQ],
    [['es'], '스페인어', NK + 'eskodict' + NQ],
    [['ru'], '러시아어', NK + 'rukodict' + NQ],
    [['it'], '이탈리아어', NK + 'itkodict' + NQ],
    [['pt'], '포르투갈어', 'https://ptdic.naver.com' + NQ],
    [['th'], '태국어', NK + 'thkodict' + NQ],
    [['vi'], '베트남어', NK + 'vikodict' + NQ],
    [['id'], '인도네시아어', NK + 'idkodict' + NQ],
    [['ms'], '말레이·인도네시아어', NK + 'idkodict' + NQ],
    [['ar'], '아랍어', NK + 'arkodict' + NQ],
    [['ne'], '네팔어', NK + 'nekodict' + NQ],
    [['lo'], '라오어', NK + 'lokodict' + NQ],
    [['mn'], '몽골어', NK + 'mnkodict' + NQ],
    [['my'], '미얀마어', NK + 'mykodict' + NQ],
    [['sw'], '스와힐리어', NK + 'swkodict' + NQ],
    [['ur'], '우르두어', NK + 'urkodict' + NQ],
    [['uz'], '우즈베크어', NK + 'uzkodict' + NQ],
    [['kk'], '카자흐어', NK + 'kkkodict' + NQ],
    [['km'], '캄보디아어', NK + 'kmkodict' + NQ],
    [['tl'], '타갈로그어', NK + 'tlkodict' + NQ],
    [['tet'], '테툼어', NK + 'tetkodict' + NQ],
    [['fa'], '페르시아어', NK + 'fakodict' + NQ],
    [['ha'], '하우사어', NK + 'hakodict' + NQ],
    [['he'], '히브리어', NK + 'hekodict' + NQ],
    [['hbo'], '고대 히브리어', NK + 'hbokodict' + NQ],
    [['hi'], '힌디어', NK + 'hikodict' + NQ],
    [['el'], '그리스어', NK + 'elkodict' + NQ],
    [['grc'], '고대 그리스어', NK + 'elkodict' + NQ],
    [['nl'], '네덜란드어', NK + 'nlkodict' + NQ],
    [['no'], '노르웨이어', NK + 'nokodict' + NQ],
    [['da'], '덴마크어', NK + 'dakodict' + NQ],
    [['la'], '라틴어', NK + 'lakodict' + NQ],
    [['ro'], '루마니아어', NK + 'rokodict' + NQ],
    [['sv'], '스웨덴어', 'https://svdic.naver.com' + NQ],
    [['sq'], '알바니아어', 'https://sqdic.naver.com' + NQ],
    [['uk'], '우크라이나어', NK + 'ukkodict' + NQ],
    [['ka'], '조지아어', NK + 'kakodict' + NQ],
    [['cs'], '체코어', 'https://csdic.naver.com' + NQ],
    [['hr'], '크로아티아어', 'https://hrdic.naver.com' + NQ],
    [['tr'], '튀르키예어', 'https://trdic.naver.com' + NQ],
    [['pl'], '폴란드어', 'https://pldic.naver.com' + NQ],
    [['fi'], '핀란드어', 'https://fidic.naver.com' + NQ],
    [['hu'], '헝가리어', 'https://hudic.naver.com' + NQ]
  ];

  var LINKS = NAVER.map(function (n) {
    return {
      id: 'naver-' + n[0][0],
      study: n[0],
      native: ['ko'],
      provider: 'naver',
      label: '네이버 ' + n[1] + '사전',
      url: n[2],
      priority: 10
    };
  }).concat([
    {
      id: 'naver-search',
      study: ['*'],
      native: ['ko'],
      provider: 'naver',
      label: '네이버 사전',
      url: 'https://dict.naver.com/search.dict?query={q}',
      priority: 100
    }
  ]);

  // 내 언어가 한국어가 아닌 사용자(en · ja · zh-Hans · zh-Hant)
  var KR = 'https://krdict.korean.go.kr/';
  var KRQ = '&ParaWordNo=&mainSearchWord={q}';
  var WR = function (pair) { return 'https://www.wordreference.com/' + pair + '/{q}'; };
  var CAM = 'https://dictionary.cambridge.org/dictionary/';
  LINKS = LINKS.concat([
    // 한국어를 배우는 사람
    { id: 'krdict-en', study: ['ko'], native: ['en'], provider: 'krdict', label: 'KRDict (Korean-English)', url: KR + 'eng/dicMarinerSearch/search?nation=eng&nationCode=6' + KRQ, priority: 10 },
    { id: 'naver-en-ko', study: ['ko'], native: ['en'], provider: 'naver', label: 'Naver Korean-English', url: 'https://en.dict.naver.com/#/search?query={q}', priority: 20 },
    { id: 'krdict-ja', study: ['ko'], native: ['ja'], provider: 'krdict', label: '韓国語基礎辞典', url: KR + 'jpn/dicMarinerSearch/search?nation=jpn&nationCode=7' + KRQ, priority: 10 },
    { id: 'naver-ja-ko', study: ['ko'], native: ['ja'], provider: 'naver', label: 'NAVER 韓国語辞書', url: 'https://ja.dict.naver.com/#/search?query={q}', priority: 20 },
    { id: 'krdict-zh-hans', study: ['ko'], native: ['zh-Hans'], provider: 'krdict', label: '韩国语基础词典', url: KR + 'chn/dicMarinerSearch/search?nation=chn&nationCode=11' + KRQ, priority: 10 },
    { id: 'krdict-zh-hant', study: ['ko'], native: ['zh-Hant'], provider: 'krdict', label: '韓國語基礎詞典', url: KR + 'chn/dicMarinerSearch/search?nation=chn&nationCode=11' + KRQ, priority: 10 },
    { id: 'naver-zh-ko-hans', study: ['ko'], native: ['zh-Hans'], provider: 'naver', label: 'NAVER 韩语词典', url: 'https://zh.dict.naver.com/#/search?query={q}', priority: 20 },
    { id: 'naver-zh-ko-hant', study: ['ko'], native: ['zh-Hant'], provider: 'naver', label: 'NAVER 韓語詞典', url: 'https://zh.dict.naver.com/#/search?query={q}', priority: 20 },
    // 영어 사용자
    { id: 'jisho', study: ['ja'], native: ['en'], provider: 'jisho', label: 'Jisho', url: 'https://jisho.org/search/{q}', priority: 10 },
    { id: 'mdbg', study: ['zh', 'yue'], native: ['en'], provider: 'mdbg', label: 'MDBG', url: 'https://www.mdbg.net/chinese/dictionary?wdqb={q}', priority: 10 },
    { id: 'wr-es', study: ['es'], native: ['en'], provider: 'wordreference', label: 'WordReference', url: WR('esen'), priority: 10 },
    { id: 'wr-fr', study: ['fr'], native: ['en'], provider: 'wordreference', label: 'WordReference', url: WR('fren'), priority: 10 },
    { id: 'wr-de', study: ['de'], native: ['en'], provider: 'wordreference', label: 'WordReference', url: WR('deen'), priority: 10 },
    { id: 'wr-it', study: ['it'], native: ['en'], provider: 'wordreference', label: 'WordReference', url: WR('iten'), priority: 10 },
    { id: 'wr-pt', study: ['pt'], native: ['en'], provider: 'wordreference', label: 'WordReference', url: WR('pten'), priority: 10 },
    // 일본어 사용자
    { id: 'weblio-en-ja', study: ['en'], native: ['ja'], provider: 'weblio', label: 'Weblio 英和辞典', url: 'https://ejje.weblio.jp/content/{q}', priority: 10 },
    { id: 'cambridge-en-ja', study: ['en'], native: ['ja'], provider: 'cambridge', label: 'Cambridge 英和', url: CAM + 'english-japanese/{q}', priority: 20 },
    { id: 'weblio-zh-ja', study: ['zh', 'yue'], native: ['ja'], provider: 'weblio', label: 'Weblio 中国語辞典', url: 'https://cjjc.weblio.jp/content/{q}', priority: 10 },
    // 중국어 사용자
    { id: 'youdao-en', study: ['en'], native: ['zh-Hans'], provider: 'youdao', label: '有道词典', url: 'https://dict.youdao.com/result?word={q}&lang=en', priority: 10 },
    { id: 'cambridge-en-zh-hans', study: ['en'], native: ['zh-Hans'], provider: 'cambridge', label: 'Cambridge 英汉', url: CAM + 'english-chinese-simplified/{q}', priority: 20 },
    { id: 'cambridge-en-zh-hant', study: ['en'], native: ['zh-Hant'], provider: 'cambridge', label: 'Cambridge 英漢', url: CAM + 'english-chinese-traditional/{q}', priority: 10 },
    // 맞는 사전이 없는 조합의 마지막 대체: 내 언어판 위키낱말사전 검색(표제어가 있으면 바로 그 쪽으로 감). 중국어판은 간체 · 번체를 브라우저 설정대로 보여 줌
    { id: 'wiktionary-en', study: ['*'], native: ['en'], provider: 'wiktionary', label: 'Wiktionary', url: 'https://en.wiktionary.org/wiki/Special:Search?search={q}', priority: 100 },
    { id: 'wiktionary-ja', study: ['*'], native: ['ja'], provider: 'wiktionary', label: 'ウィクショナリー', url: 'https://ja.wiktionary.org/wiki/Special:Search?search={q}', priority: 100 },
    { id: 'wiktionary-zh-hans', study: ['*'], native: ['zh-Hans'], provider: 'wiktionary', label: '维基词典', url: 'https://zh.wiktionary.org/w/index.php?search={q}&variant=zh-hans', priority: 100 },
    { id: 'wiktionary-zh-hant', study: ['*'], native: ['zh-Hant'], provider: 'wiktionary', label: '維基詞典', url: 'https://zh.wiktionary.org/w/index.php?search={q}&variant=zh-tw', priority: 100 }
  ]);

  // 예전 코드 · 다른 표기 · 3글자 코드 → 목록의 코드 (YouTube 'iw', Netflix 'nb', 'fil' 등)
  var ALIAS = {
    iw: 'he', 'in': 'id', nb: 'no', nn: 'no', fil: 'tl', tgl: 'tl', zsm: 'ms', msa: 'ms', may: 'ms',
    cmn: 'zh', zho: 'zh', chi: 'zh', kor: 'ko',
    eng: 'en', jpn: 'ja', spa: 'es', fra: 'fr', fre: 'fr', deu: 'de', ger: 'de', ita: 'it', por: 'pt', rus: 'ru',
    tha: 'th', vie: 'vi', ind: 'id', ara: 'ar', hin: 'hi', tur: 'tr', nld: 'nl', dut: 'nl', pol: 'pl', swe: 'sv',
    dan: 'da', nor: 'no', nob: 'no', fin: 'fi', ces: 'cs', cze: 'cs', hun: 'hu', ell: 'el', gre: 'el', heb: 'he',
    ukr: 'uk', fas: 'fa', per: 'fa', urd: 'ur', ron: 'ro', rum: 'ro', hrv: 'hr', sqi: 'sq', alb: 'sq', kat: 'ka',
    geo: 'ka', mon: 'mn', mya: 'my', bur: 'my', khm: 'km', lao: 'lo', nep: 'ne', swa: 'sw', uzb: 'uz', kaz: 'kk',
    hau: 'ha', lat: 'la'
  };

  var has = function (o, k) { return Object.prototype.hasOwnProperty.call(o, k); };

  // 배우는 언어 → 목록의 기본 코드 ('zh-TW' → 'zh', 'iw' → 'he', 'per' → 'fa')
  function studyKey(code) {
    var raw = String(code || '').trim().toLowerCase().replace(/_/g, '-').split('-')[0];
    if (!raw) return '';
    var key = has(ALIAS, raw) ? ALIAS[raw] : raw;
    return has(ALIAS, key) ? ALIAS[key] : key;
  }

  // 내 언어 → 목록의 코드 (중국어는 간체 · 번체 구분)
  function nativeKey(code) {
    var low = String(code || '').trim().toLowerCase().replace(/_/g, '-');
    if (!low) return '';
    if (low === 'zh-hant' || low === 'zh-tw' || low === 'zh-hk' || low === 'zh-mo') return 'zh-Hant';
    if (low.split('-')[0] === 'zh') return 'zh-Hans';
    return studyKey(low);
  }

  function safeUrl(u) {
    return typeof u === 'string' && /^https:\/\/[^\s"'<>]+$/.test(u) && u.indexOf('{q}') !== -1;
  }

  // 배우는 언어 × 내 언어에 맞는 링크들 (우선순위 순). 없으면 빈 배열 → 사전 버튼을 그리지 않음.
  // 지금 화면 언어 = 내 언어 (i18n.js가 없으면 ko)
  function currentNative() {
    var I = root.OttSubI18n;
    var l = I && typeof I.lang === 'function' ? I.lang() : '';
    return l || 'ko';
  }

  function linksFor(study, native) {
    var s = studyKey(study);
    var n = nativeKey(native || currentNative());
    var out = [];
    LINKS.forEach(function (e, i) {
      if (!safeUrl(e.url)) return;
      var exact = s && e.study.indexOf(s) !== -1;
      if (!exact && e.study.indexOf('*') === -1) return;
      if (e.native.indexOf(n) === -1 && e.native.indexOf('*') === -1) return;
      out.push({ e: e, rank: e.priority * 2 + (exact ? 0 : 1), i: i });
    });
    out.sort(function (a, b) { return a.rank - b.rank || a.i - b.i; });
    return out.map(function (x) {
      return { id: x.e.id, provider: x.e.provider, label: x.e.label, url: x.e.url };
    });
  }

  // 1순위 링크에 단어를 넣어 돌려줌 { id, provider, label, url } · 없으면 null
  function link(word, study, native) {
    var first = linksFor(study, native)[0];
    if (!first) return null;
    first.url = first.url.split('{q}').join(encodeURIComponent(String(word || '')));
    return first;
  }

  ns.DictRegistry = {
    version: 1,
    studyKey: studyKey,
    currentNative: currentNative,
    nativeKey: nativeKey,
    linksFor: linksFor,
    link: link
  };
})(typeof globalThis !== 'undefined' ? globalThis : window);
