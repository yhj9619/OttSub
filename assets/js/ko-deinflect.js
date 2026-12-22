/*
 * 한국어 원형 찾기 (외국인 한국어 학습 — 자막 어절 → 사전 표제어 후보)
 * 공용: 확장 extension/src/lib/ko-deinflect.js = Pages OttSub/assets/js/ko-deinflect.js (같은 파일)
 *
 * 자막 한 어절(띄어쓰기 단위)을 받아 사전에서 찾을 원형 후보를 돌려준다.
 *   학교에서 → 학교 (명사 + 에서)      먹었어요 → 먹다 (-었- 과거 + -어요)
 *   갔어 → 가다 (갔 = 가+았)          추워요 → 춥다 (ㅂ 불규칙)      몰라 → 모르다 (르 불규칙)
 *   사는 → 살다 (ㄹ 탈락)             그래 → 그렇다 (ㅎ 불규칙)      공부했어 → 공부하다 · 공부(+하다)
 *   학생이에요 → 학생 (+이다)         친구였어 → 친구 (+이다)        해줘 → 하다 (+ -어 주다)
 * 사전 없이 규칙만으로 만든 '후보'라 틀린 것도 섞여 있다 — 사전에 있는 첫 후보를 고를 것(lookup).
 *
 * 방법: 글자를 자모로 풀어(먹었어 → ㅁㅓㄱㅇㅓㅆㅇㅓ) 끝에서부터 어미 · 조사를 떼고 다시 글자로 모은다.
 *   어미는 붙는 자리에 따라 셋: S(줄기에 바로: -고 -지 -는) · E(받침 뒤 '으': -면 -니까 -ㄴ -ㄹ) · A(-어/-아 꼴 뒤: -요 -서 -도).
 *   -었-(과거) · -겠- · -시-는 어미를 뗀 뒤 한 번 더 살펴본다.
 * 후보: { base, pos: 'verb' | 'noun', tags: [문법 이름…], score } — score가 작을수록 그럴듯함.
 * tags는 한국어 문법 이름(N_ — 화면에서 T()로 번역). 이 파일은 background에서도 쓰므로 DOM · T 없이 동작.
 */
(function (root) {
  'use strict';
  var StudySub = (root.StudySub = root.StudySub || {});
  var N_ = function (s) { return s; };

  // ── 자모 ──
  var CHO = ['ㄱ', 'ㄲ', 'ㄴ', 'ㄷ', 'ㄸ', 'ㄹ', 'ㅁ', 'ㅂ', 'ㅃ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅉ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  var JUNG = ['ㅏ', 'ㅐ', 'ㅑ', 'ㅒ', 'ㅓ', 'ㅔ', 'ㅕ', 'ㅖ', 'ㅗ', 'ㅘ', 'ㅙ', 'ㅚ', 'ㅛ', 'ㅜ', 'ㅝ', 'ㅞ', 'ㅟ', 'ㅠ', 'ㅡ', 'ㅢ', 'ㅣ'];
  var JONG = ['', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ', 'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'];
  // 겹받침은 두 자모로 풀어 둠(않 → ㅇㅏㄴㅎ) — 끝 자모만 떼어도 되게
  var SPLIT = { 'ㄳ': 'ㄱㅅ', 'ㄵ': 'ㄴㅈ', 'ㄶ': 'ㄴㅎ', 'ㄺ': 'ㄹㄱ', 'ㄻ': 'ㄹㅁ', 'ㄼ': 'ㄹㅂ', 'ㄽ': 'ㄹㅅ', 'ㄾ': 'ㄹㅌ', 'ㄿ': 'ㄹㅍ', 'ㅀ': 'ㄹㅎ', 'ㅄ': 'ㅂㅅ' };
  var JOIN = {};
  Object.keys(SPLIT).forEach(function (k) { JOIN[SPLIT[k]] = k; });
  var IS_V = {};
  JUNG.forEach(function (v) { IS_V[v] = true; });
  var isV = function (c) { return !!IS_V[c]; };

  function toJamo(s) {
    var out = '';
    for (var i = 0; i < s.length; i++) {
      var code = s.charCodeAt(i) - 0xac00;
      if (code >= 0 && code < 11172) {
        out += CHO[Math.floor(code / 588)] + JUNG[Math.floor((code % 588) / 28)];
        var j = JONG[code % 28];
        if (j) out += SPLIT[j] || j;
      } else out += s[i];
    }
    return out;
  }
  // 자모 → 글자. 모을 수 없으면 null
  function fromJamo(j) {
    var out = '';
    var i = 0;
    while (i < j.length) {
      var c = j[i];
      var ci = CHO.indexOf(c);
      if (ci < 0 || !isV(j[i + 1])) return null;
      var vi = JUNG.indexOf(j[i + 1]);
      i += 2;
      var k = i;
      while (k < j.length && !isV(j[k])) k++;
      var cons = j.slice(i, k);
      var fin = k < j.length ? cons.slice(0, -1) : cons; // 다음 글자가 있으면 마지막 자음은 그 글자의 첫소리
      var ji = fin ? JONG.indexOf(JOIN[fin] || fin) : 0;
      if (fin && ji <= 0) return null;
      out += String.fromCharCode(0xac00 + ci * 588 + vi * 28 + ji);
      i += fin.length;
    }
    return out;
  }
  // 자모 문자열이 글자로 끝나는지(받침까지 온전히) — 줄기 · 명사 후보 확인용
  function wellFormed(j) { return !!j && fromJamo(j) != null; }
  var endsV = function (j) { return isV(j[j.length - 1]); };

  // ── 문법 이름 (화면에서 T()) ──
  var L = {
    past: N_('-었- (과거)'), fut: N_('-겠- (추측 · 의지)'), hon: N_('-시- (높임)'),
    yo: N_('-어요 (존댓말)'), eo: N_('-어 (반말)'), formal: N_('-습니다 (격식)'), formalQ: N_('-습니까 (격식 질문)'),
    da: N_('-다 (기본형 · 평서)'), nda: N_('-ㄴ다 (평서)'), go: N_('-고 (그리고)'), ji: N_('-지 (확인)'), jiman: N_('-지만 (하지만)'),
    ge: N_('-게 (~하게)'), gi: N_('-기 (명사형)'), ne: N_('-네 (감탄)'), neun: N_('-는 (꾸밈 · 현재)'), neunde: N_('-는데 (배경 · 대조)'),
    neunji: N_('-는지 (~는지)'), guna: N_('-구나 (감탄)'), q: N_('-니 · -냐 (질문)'), nayo: N_('-나요 (질문)'), deora: N_('-더라 (회상)'),
    deon: N_('-던 (회상 꾸밈)'), dorok: N_('-도록 (~하도록)'), ja: N_('-자 (같이 하자)'), janha: N_('-잖아 (알잖아)'), geodeun: N_('-거든 (이유 · 조건)'),
    geona: N_('-거나 (또는)'), daga: N_('-다가 (하다가)'), dae: N_('-대 (전해 들음)'), deunji: N_('-든지 (아무거나)'), quote: N_('-다고 (인용)'),
    myeon: N_('-면 (~하면)'), myeonseo: N_('-면서 (하면서)'), nikka: N_('-니까 (이유)'), seyo: N_('-세요 (부탁 · 높임)'), sipsio: N_('-십시오 (격식 명령)'),
    ryeogo: N_('-려고 (~하려고)'), ryeomyeon: N_('-려면 (~하려면)'), reo: N_('-러 (목적)'), myeo: N_('-며 (그리고)'), n: N_('-ㄴ (꾸밈 · 과거/상태)'),
    l: N_('-ㄹ (꾸밈 · 앞으로)'), lge: N_('-ㄹ게 (약속)'), lkka: N_('-ㄹ까 (제안 · 궁금)'), llae: N_('-ㄹ래 (의향)'), lgeol: N_('-ㄹ걸 (추측 · 아쉬움)'),
    lji: N_('-ㄹ지 (~할지)'), lsurok: N_('-ㄹ수록 (~할수록)'), lgeoya: N_('-ㄹ 거야 (앞으로 · 추측)'), nde: N_('-ㄴ데 (배경 · 대조)'), nga: N_('-ㄴ가 (질문)'),
    bsida: N_('-ㅂ시다 (같이 합시다)'), eoseo: N_('-어서 (이유 · 순서)'), eodo: N_('-어도 (~해도)'), eoya: N_('-어야 (~해야)'), eora: N_('-어라 (명령)'),
    aux_ju: N_('-어 주다 (해 주다)'), aux_bo: N_('-어 보다 (해 보다)'), aux_beori: N_('-어 버리다 (해 버리다)'), aux_no: N_('-어 놓다 (해 놓다)'), aux_du: N_('-어 두다 (해 두다)'),
    aux_deuri: N_('-어 드리다 (해 드리다)'), aux_sip: N_('-고 싶다 (하고 싶다)'), jima: N_('-지 마 (하지 마)'), aux_iss: N_('-고 있다 (하는 중)'),
    hada: N_('+하다 (동사 · 형용사)'), doeda: N_('+되다'), sikida: N_('+시키다'), ida: N_('+이다 (~이다)'),
    irr_b: N_('ㅂ 불규칙'), irr_d: N_('ㄷ 불규칙'), irr_s: N_('ㅅ 불규칙'), irr_reu: N_('르 불규칙'), irr_h: N_('ㅎ 불규칙'), irr_l: N_('ㄹ 탈락'), irr_eu: N_('ㅡ 탈락'),
    p_top: N_('은/는 (주제)'), p_subj: N_('이/가 (주어)'), p_obj: N_('을/를 (목적어)'), p_gen: N_('의 (~의)'), p_e: N_('에 (장소 · 시간)'),
    p_eseo: N_('에서 (장소 · 출발)'), p_ege: N_('에게 · 한테 (~에게)'), p_egeseo: N_('에게서 · 한테서 (~에게서)'), p_kke: N_('께 · 께서 (높임)'), p_ro: N_('으로/로 (방향 · 수단)'),
    p_with: N_('와/과 · 하고 · 이랑 (~와 함께)'), p_do: N_('도 (~도)'), p_man: N_('만 (~만)'), p_kkaji: N_('까지 (~까지)'), p_buteo: N_('부터 (~부터)'),
    p_boda: N_('보다 (비교)'), p_cheoreom: N_('처럼 · 같이 (~처럼)'), p_mada: N_('마다 (~마다)'), p_bakke: N_('밖에 (~밖에)'), p_na: N_('이나/나 (~이나)'),
    p_rado: N_('이라도/라도 (~라도)'), p_jocha: N_('조차 · 마저 (~조차)'), p_yo: N_('요 (높임)'), p_voc: N_('아/야 (부름)'), p_deul: N_('들 (여럿)'),
    p_daero: N_('대로 (~대로)'), p_mankeum: N_('만큼 (~만큼)'), p_ppun: N_('뿐 (~뿐)'), p_jjeum: N_('쯤 · 씩 (~쯤 · ~씩)'), p_short: N_('ㄴ · ㄹ (는 · 를 줄임)'), p_nim: N_('님 · 씨 (높여 부름)'), p_ge: N_('게 (거 + 이/가 줄임)'),
    damun: N_('-다는 (~라는)'), geoya: N_('-는 거야 (~하는 거야)'), myeongsa: N_('-ㅁ (명사형)'), so: N_('-소 (예스러운 말투)'),
    eoda: N_('-어다 (가져다 · 데려다)'), dusi: N_('-듯이 (~하듯이)'), dasipi: N_('-다시피 (~다시피)'), jamyeon: N_('-자면 (~하자면)'),
    aux_ga: N_('-어 가다 (해 가다)'), aux_eoiss: N_('-어 있다 (상태)'), aux_ji: N_('-어지다 (되다 · 변함)'), aux_eoha: N_('-어하다 (마음을 드러냄)')
  };

  // ── 조사 (명사 뒤) — [글자, 이름, 받침 조건: C 받침 뒤 · V 모음 뒤 · VL 모음 · ㄹ 뒤 · '' 아무 데나] ──
  var PARTICLES = [
    ['에게서', L.p_egeseo, ''], ['한테서', L.p_egeseo, ''], ['으로부터', L.p_ro, 'C'], ['로부터', L.p_ro, 'VL'], ['께서', L.p_kke, ''],
    ['에서', L.p_eseo, ''], ['서', L.p_eseo, 'V'], ['에게', L.p_ege, ''], ['한테', L.p_ege, ''], ['으로', L.p_ro, 'C'], ['로', L.p_ro, 'VL'], ['께', L.p_kke, ''],
    ['까지', L.p_kkaji, ''], ['부터', L.p_buteo, ''], ['보다', L.p_boda, ''], ['처럼', L.p_cheoreom, ''], ['같이', L.p_cheoreom, ''], ['마다', L.p_mada, ''],
    ['밖에', L.p_bakke, ''], ['조차', L.p_jocha, ''], ['마저', L.p_jocha, ''], ['하고', L.p_with, ''], ['이랑', L.p_with, 'C'], ['랑', L.p_with, 'V'],
    ['이라도', L.p_rado, 'C'], ['라도', L.p_rado, 'V'], ['이나', L.p_na, 'C'], ['나', L.p_na, 'V'], ['대로', L.p_daero, ''], ['만큼', L.p_mankeum, ''],
    ['에선', L.p_eseo, ''], ['선', L.p_eseo, 'V'], ['까진', L.p_kkaji, ''], ['엔', L.p_e, ''], ['에겐', L.p_ege, ''], ['한텐', L.p_ege, ''], ['께선', L.p_kke, ''], ['이든지', L.p_na, 'C'], ['든지', L.p_na, 'V'], ['이든', L.p_na, 'C'], ['든', L.p_na, 'V'],
    ['님', L.p_nim, ''], ['씨', L.p_nim, ''], ['뿐', L.p_ppun, ''], ['쯤', L.p_jjeum, ''], ['씩', L.p_jjeum, ''], ['들', L.p_deul, ''],
    ['은', L.p_top, 'C'], ['는', L.p_top, 'V'], ['이', L.p_subj, 'C'], ['가', L.p_subj, 'V'], ['을', L.p_obj, 'C'], ['를', L.p_obj, 'V'],
    ['의', L.p_gen, ''], ['에', L.p_e, ''], ['과', L.p_with, 'C'], ['와', L.p_with, 'V'], ['도', L.p_do, ''], ['만', L.p_man, ''],
    ['요', L.p_yo, ''], ['아', L.p_voc, 'C'], ['야', L.p_voc, 'V']
  ].map(function (p) { return { j: toJamo(p[0]), tag: p[1], cond: p[2] }; });

  // ── 이다 (명사 뒤): 받침 뒤엔 '이'가 그대로, 모음 뒤엔 줄거나 빠짐(친구야 · 친구예요 · 친구였어 · 친군데) ──
  var COPULA_C = ['이에요', '이에요?', '이야', '이었어', '이었어요', '이었다', '이었는데', '이었고', '이었지', '이었으면', '입니다', '입니까', '이다', '이고', '이지', '이지만', '이죠',
    '인데', '인데요', '인지', '인가', '인가요', '이라서', '이라고', '이라면', '이라는', '이란', '이면', '이니까', '이네', '이네요', '일까', '일까요', '이래', '이래요', '이잖아', '인', '일', '이라', '이에', '이요', '이라고요', '이래도', '이라니', '이든', '이었던', '이던', '이라구요', '이냐', '이니', '이세요', '이셨어요',
    '이오', '일세', '이란다', '이라곤', '이라구', '이잖아요', '이겠지', '이겠죠', '이고요', '이거든', '이랄까'];
  var COPULA_V = ['예요', '야', '였어', '였어요', '였다', '였는데', '였고', '였지', '였으면', '다', '고', '지', '지만', '죠', 'ㄴ데', 'ㄴ데요', 'ㄴ지', 'ㄴ가', 'ㄴ가요',
    '라서', '라고', '라면', '라는', '란', '면', '니까', '네', '네요', 'ㄹ까', 'ㄹ까요', '래', '래요', '잖아', '라', '입니다', '입니까', '인데', '인데요', '이에요', '이야', '라고요', '래도', '라니', '였던', '던', '라구요', 'ㅂ니다', 'ㅂ니까', '냐', '니', '냐고', '세요', '시죠', '셨어요',
    'ㄹ세', '란다', '라곤', '라구', '잖아요', '겠지', '겠죠', '고요', '거든', '랄까'];

  // ── 어미 — [글자, 이름, 붙는 자리 S · E · A] ──
  var ENDINGS = [
    // S: 줄기에 바로
    ['습니다', L.formal, 'S'], ['습니까', L.formalQ, 'S'], ['ㅂ니다', L.formal, 'S'], ['ㅂ니까', L.formalQ, 'S'], ['ㅂ시다', L.bsida, 'E'],
    ['는다고', L.quote, 'S'], ['ㄴ다고', L.quote, 'S'], ['다고', L.quote, 'S'], ['냐고', L.quote, 'S'], ['자고', L.quote, 'S'], ['라고', L.quote, 'S'],
    ['는다면', L.myeon, 'S'], ['ㄴ다면', L.myeon, 'S'], ['다면', L.myeon, 'S'], ['는대', L.dae, 'S'], ['ㄴ대', L.dae, 'S'], ['대요', L.dae, 'S'], ['대', L.dae, 'S'],
    ['는다는', L.damun, 'S'], ['ㄴ다는', L.damun, 'S'], ['다는', L.damun, 'S'], ['냐는', L.damun, 'S'], ['자는', L.damun, 'S'],
    ['는거야', L.geoya, 'S'], ['는거예요', L.geoya, 'S'], ['는거지', L.geoya, 'S'], ['는거', L.geoya, 'S'], ['는게', L.geoya, 'S'], ['는걸', L.geoya, 'S'],
    ['군', L.guna, 'S'], ['소', L.so, 'S'], ['더군요', L.deora, 'S'], ['더군', L.deora, 'S'], ['다니', L.ne, 'S'], ['길', L.gi, 'S'], ['긴', L.gi, 'S'], ['진', L.ji, 'S'],
    ['다구요', L.quote, 'S'], ['다구', L.quote, 'S'], ['구요', L.go, 'S'], ['단다', L.quote, 'S'], ['단', L.damun, 'S'], ['는거에요', L.geoya, 'S'],
    ['는다고요', L.quote, 'S'], ['ㄴ다고요', L.quote, 'S'], ['다고요', L.quote, 'S'], ['라고요', L.quote, 'S'],
    ['는다니까', L.quote, 'S'], ['ㄴ다니까', L.quote, 'S'], ['다니까', L.quote, 'S'], ['라니까', L.quote, 'S'], ['ㄴ단다', L.quote, 'S'], ['ㄴ단', L.damun, 'S'],
    ['잖니', L.janha, 'S'], ['는군', L.guna, 'S'], ['는건', L.geoya, 'S'], ['는거죠', L.geoya, 'S'], ['는것', L.geoya, 'S'], ['는지도', L.neunji, 'S'],
    ['는다니', L.quote, 'S'], ['다니', L.quote, 'S'], ['는다네', L.quote, 'S'], ['다네', L.quote, 'S'], ['는답니다', L.quote, 'S'], ['답니다', L.quote, 'S'],
    ['는건데', L.geoya, 'S'], ['는건지', L.geoya, 'S'], ['는건가', L.geoya, 'S'], ['는거니', L.geoya, 'S'], ['거라', L.eora, 'S'], ['자꾸나', L.ja, 'S'],
    ['자구', L.ja, 'S'], ['듯이', L.dusi, 'S'], ['듯', L.dusi, 'S'], ['다시피', L.dasipi, 'S'], ['자면', L.jamyeon, 'S'], ['기를', L.gi, 'S'], ['고는', L.go, 'S'], ['곤', L.go, 'S'],
    ['는다', L.nda, 'S'], ['ㄴ다', L.nda, 'S'], ['다', L.da, 'S'],
    ['고요', L.go, 'S'], ['고', L.go, 'S'], ['지요', L.ji, 'S'], ['죠', L.ji, 'S'], ['지만', L.jiman, 'S'], ['지', L.ji, 'S'],
    ['게요', L.lge, 'S'], ['게', L.ge, 'S'], ['기에', L.gi, 'S'], ['기로', L.gi, 'S'], ['기는', L.gi, 'S'], ['기', L.gi, 'S'], ['길래', L.geodeun, 'S'],
    ['네요', L.ne, 'S'], ['네', L.ne, 'S'], ['는데요', L.neunde, 'S'], ['는데도', L.neunde, 'S'], ['는데', L.neunde, 'S'], ['는지요', L.neunji, 'S'], ['는지', L.neunji, 'S'],
    ['는구나', L.guna, 'S'], ['는군요', L.guna, 'S'], ['구나', L.guna, 'S'], ['군요', L.guna, 'S'], ['는', L.neun, 'S'],
    ['느냐', L.q, 'S'], ['냐', L.q, 'S'], ['니', L.q, 'S'], ['나요', L.nayo, 'S'], ['나', L.nayo, 'S'],
    ['더라고요', L.deora, 'S'], ['더라고', L.deora, 'S'], ['더라', L.deora, 'S'], ['던데', L.deora, 'S'], ['던', L.deon, 'S'],
    ['도록', L.dorok, 'S'], ['자', L.ja, 'S'], ['잖아요', L.janha, 'S'], ['잖아', L.janha, 'S'], ['거든요', L.geodeun, 'S'], ['거든', L.geodeun, 'S'],
    ['거나', L.geona, 'S'], ['다가', L.daga, 'S'], ['든지', L.deunji, 'S'], ['든가', L.deunji, 'S'], ['고서', L.go, 'S'],
    // E: 받침 뒤 '으'
    ['면서', L.myeonseo, 'E'], ['면', L.myeon, 'E'], ['니까요', L.nikka, 'E'], ['니까', L.nikka, 'E'], ['세요', L.seyo, 'E'], ['셔요', L.seyo, 'E'],
    ['십시오', L.sipsio, 'E'], ['시죠', L.seyo, 'E'], ['려고요', L.ryeogo, 'E'], ['려고', L.ryeogo, 'E'], ['려면', L.ryeomyeon, 'E'], ['러', L.reo, 'E'], ['며', L.myeo, 'E'],
    ['ㄹ게요', L.lge, 'E'], ['ㄹ게', L.lge, 'E'], ['ㄹ께', L.lge, 'E'], ['ㄹ까요', L.lkka, 'E'], ['ㄹ까', L.lkka, 'E'], ['ㄹ래요', L.llae, 'E'], ['ㄹ래', L.llae, 'E'],
    ['ㄹ걸', L.lgeol, 'E'], ['ㄹ지', L.lji, 'E'], ['ㄹ수록', L.lsurok, 'E'], ['ㄹ거야', L.lgeoya, 'E'], ['ㄹ거예요', L.lgeoya, 'E'], ['ㄹ꺼야', L.lgeoya, 'E'],
    ['ㄹ거다', L.lgeoya, 'E'], ['ㄹ테니까', L.lgeoya, 'E'], ['ㄴ데요', L.nde, 'E'], ['ㄴ데', L.nde, 'E'], ['ㄴ지', L.neunji, 'E'], ['ㄴ가요', L.nga, 'E'], ['ㄴ가', L.nga, 'E'],
    ['ㄴ거야', L.geoya, 'E'], ['ㄴ거예요', L.geoya, 'E'], ['ㄴ거지', L.geoya, 'E'], ['ㄴ거', L.geoya, 'E'], ['ㄴ게', L.geoya, 'E'], ['ㄴ걸', L.geoya, 'E'], ['ㄹ거', L.lgeoya, 'E'], ['ㄹ거에요', L.lgeoya, 'E'], ['ㄴ거에요', L.geoya, 'E'], ['려는', L.ryeogo, 'E'], ['려던', L.ryeogo, 'E'],
    ['ㄹ지도요', L.lji, 'E'], ['ㄹ지도', L.lji, 'E'], ['ㄴ지도', L.neunji, 'E'], ['ㄴ건', L.geoya, 'E'], ['ㄹ건', L.lgeoya, 'E'], ['ㄹ겁니다', L.lgeoya, 'E'], ['ㄹ거라고', L.lgeoya, 'E'], ['ㄹ거라', L.lgeoya, 'E'],
    ['ㄴ다니', L.quote, 'E'], ['ㄴ다네', L.quote, 'E'], ['ㄴ답니다', L.quote, 'E'], ['ㄴ건데', L.geoya, 'E'], ['ㄴ건지', L.geoya, 'E'], ['ㄴ거죠', L.geoya, 'E'], ['ㄴ것', L.geoya, 'E'],
    ['ㄹ건데', L.lgeoya, 'E'], ['ㄹ건지', L.lgeoya, 'E'], ['ㄹ거요', L.lgeoya, 'E'], ['ㄹ거고', L.lgeoya, 'E'], ['ㄹ거지', L.lgeoya, 'E'], ['ㄹ수', L.l, 'E'],
    ['렴', L.eora, 'E'], ['려무나', L.eora, 'E'], ['시오', L.sipsio, 'E'], ['려', L.ryeogo, 'E'],
    ['ㅁ', L.myeongsa, 'E'], ['ㄴ', L.n, 'E'], ['ㄹ', L.l, 'E'],
    // A: -어/-아 꼴 뒤
    ['야', L.eo, 'I'], ['에요', L.yo, 'I'], ['예요', L.yo, 'I'], ['어요', L.yo, 'I'], ['었어', L.past, 'I'], ['라', L.eo, 'I'], ['라서', L.eoseo, 'I'],
    ['지마요', L.jima, 'S'], ['지마', L.jima, 'S'], ['지말고', L.jima, 'S'],
    ['다가', L.eoda, 'A'], ['다', L.eoda, 'A'], ['선', L.eoseo, 'A'], ['야죠', L.eoya, 'A'], ['란다', L.quote, 'I'],
    ['서요', L.eoseo, 'A'], ['서', L.eoseo, 'A'], ['도', L.eodo, 'A'], ['야지', L.eoya, 'A'], ['야', L.eoya, 'A'], ['라', L.eora, 'A'], ['요', L.yo, 'A'], ['', L.eo, 'A']
  ].map(function (e) { return { j: toJamo(e[0]), tag: e[1], type: e[2] }; });

  // 붙여 쓴 보조 용언: 해줘 · 가봐 · 먹어버렸어 · 먹고싶어 · 하고있어
  var AUX = [
    ['주', L.aux_ju, 'A'], ['보', L.aux_bo, 'A'], ['버리', L.aux_beori, 'A'], ['놓', L.aux_no, 'A'], ['두', L.aux_du, 'A'], ['드리', L.aux_deuri, 'A'],
    ['고싶', L.aux_sip, 'S'], ['고있', L.aux_iss, 'S'], ['지말', L.jima, 'S'],
    ['가', L.aux_ga, 'A'], ['있', L.aux_eoiss, 'A'], ['지', L.aux_ji, 'A'], ['하', L.aux_eoha, 'A'], ['야하', L.eoya, 'A']
  ].map(function (a) { return { j: toJamo(a[0]), tag: a[1], type: a[2] }; });

  // ── 분석 ──
  // -어/-아 꼴(먹어 · 가 · 봐 · 해 · 추워 · 몰라 …) → 줄기 후보 [{ j, tags, cost }]
  function aStems(af) {
    var out = [];
    if (!af || !endsV(af)) return out;
    var add = function (j, tag, cost) { if (wellFormed(j)) out.push({ j: j, tags: tag ? [tag] : [], cost: cost || 0 }); };
    var v = af[af.length - 1];
    var head = af.slice(0, -1); // 마지막 글자의 첫소리까지
    var init = head[head.length - 1];
    var before = head.slice(0, -1); // 마지막 글자 앞까지
    // 어/아/여가 따로 쓰인 꼴: 먹어 · 잡아 · 하여
    if (init === 'ㅇ' && (v === 'ㅓ' || v === 'ㅏ' || v === 'ㅕ') && before.length) {
      if (!endsV(before) && v !== 'ㅕ') {
        add(before, '', 0);
        if (before[before.length - 1] === 'ㄹ') add(before.slice(0, -1) + 'ㄷ', L.irr_d, 1); // 들어 → 듣
      } else {
        if (v !== 'ㅕ' || before.slice(-2) === 'ㅎㅏ') add(before, '', 1); // 하여 · 되어 · 이어
        if (v !== 'ㅕ') add(before + 'ㅅ', L.irr_s, 1); // 나아 → 낫 · 지어 → 짓
      }
    }
    // ㅂ 불규칙: 추워 · 고마워 · 도와
    if (init === 'ㅇ' && (v === 'ㅝ' || v === 'ㅘ') && before.length && endsV(before)) add(before + 'ㅂ', L.irr_b, 0);
    // 르 불규칙: 몰라 · 불러 · 달라
    if (init === 'ㄹ' && (v === 'ㅏ' || v === 'ㅓ') && before[before.length - 1] === 'ㄹ') add(before.slice(0, -1) + 'ㄹㅡ', L.irr_reu, 0);
    // 줄어든 꼴
    switch (v) {
      case 'ㅏ': case 'ㅓ':
        add(af, '', 0); // 가 · 서 · 만나
        add(head + 'ㅡ', L.irr_eu, 1); // 써 → 쓰 · 바빠 → 바쁘
        break;
      case 'ㅕ': add(head + 'ㅣ', '', 0); break; // 마셔 → 마시 · 기다려 → 기다리
      case 'ㅘ': add(head + 'ㅗ', '', 0); add(head + 'ㅗㅎ', '', 1); break; // 봐 → 보 · 와 → 오 · 놔 → 놓
      case 'ㅝ': add(head + 'ㅜ', '', 0); break; // 줘 → 주 · 배워 → 배우
      case 'ㅙ': add(head + 'ㅚ', '', 0); break; // 돼 → 되
      case 'ㅐ':
        if (init === 'ㅎ') add(head + 'ㅏ', '', 0); // 해 → 하
        add(af, '', 1); // 보내 · 내
        add(head + 'ㅓㅎ', L.irr_h, 1); // 그래 → 그렇
        add(head + 'ㅏㅎ', L.irr_h, 1); // 빨개 → 빨갛
        break;
      case 'ㅒ': add(head + 'ㅑㅎ', L.irr_h, 1); break; // 하얘 → 하얗
      case 'ㅔ': add(af, '', 1); break; // 세 · 메
      default: break;
    }
    return out;
  }

  // 어미 하나를 뗀 줄기 후보들
  function stripEnding(j, final) {
    var out = [];
    var add = function (s, tags, cost) { if (wellFormed(s)) out.push({ j: s, tags: tags, cost: cost }); };
    ENDINGS.forEach(function (e) {
      var ej = e.j;
      if (e.type === 'A') {
        if (j.length <= ej.length || j.slice(j.length - ej.length) !== ej) return;
        aStems(j.slice(0, j.length - ej.length)).forEach(function (s) { add(s.j, s.tags.concat(e.tag), (ej ? 0 : 1) + s.cost); });
        return;
      }
      if (e.type === 'I') { // 아니다: 아니야 · 아니에요
        if (j.length > ej.length && j.slice(j.length - ej.length) === ej && j.slice(0, j.length - ej.length).slice(-1) === 'ㅣ') add(j.slice(0, j.length - ej.length), [e.tag], 0);
        return;
      }
      var lDrop = /^[ㄴㅂㅅㄹ]/.test(ej) || ej.indexOf('ㄴㅣ') === 0;
      if (e.type === 'E' && j.length > ej.length + 2 && j.slice(j.length - ej.length - 2) === 'ㅇㅡ' + ej) {
        var p = j.slice(0, j.length - ej.length - 2);
        if (!endsV(p) && p[p.length - 1] !== 'ㄹ') add(p, [e.tag], 0); // 먹으면
        if (p[p.length - 1] === 'ㄹ') add(p.slice(0, -1) + 'ㄷ', [L.irr_d, e.tag], 1); // 들으면 → 듣
        if (endsV(p)) add(p + 'ㅅ', [L.irr_s, e.tag], 1); // 나으면 → 낫
      }
      if (e.type === 'E' && j.length > ej.length + 2 && j.slice(j.length - ej.length - 2) === 'ㅇㅜ' + ej) {
        var pb = j.slice(0, j.length - ej.length - 2);
        if (endsV(pb)) add(pb + 'ㅂ', [L.irr_b, e.tag], 0); // 추우면 → 춥 · 도우면 → 돕
      }
      if (j.length <= ej.length || j.slice(j.length - ej.length) !== ej) return;
      var q = j.slice(0, j.length - ej.length);
      if (!q) return;
      if (e.type === 'S') {
        // 문장 끝 갈게 · 할게: '갈 + -게(~하게)'보다 '가 + -ㄹ게(약속)'가 훨씬 흔함 → ㄹ 받침 줄기 + 게는 한 단계 뒤로
        // (문장 가운데 길게 · 멀게는 -게 그대로)
        add(q, [e.tag], final && e.tag === L.ge && q[q.length - 1] === 'ㄹ' && endsV(q.slice(0, -1)) ? 1 : 0);
      } else {
        if (endsV(q) || q[q.length - 1] === 'ㄹ') add(q, [e.tag], 0); // 가면 · 살면
        if (/^ㅅ[ㅔㅕ]/.test(ej)) add(q + 'ㅅㅣ', [e.tag], 1); // 계세요 → 계시 (시 + 어요)
      }
      if (lDrop && endsV(q)) add(q + 'ㄹ', [L.irr_l, e.tag], 1); // 사는 · 사세요 · 압니다 → 살 · 알
      if (e.type === 'E' && /^[ㄴㄹㅁㅅ]/.test(ej) && /[ㅏㅓㅑ]$/.test(q)) add(q + 'ㅎ', [L.irr_h, e.tag], 1); // 그런 · 빨간 · 그러면 → 그렇 · 빨갛
    });
    return out;
  }

  // 선어말 어미(-었- · -겠- · -시-)를 떼어 더 깊은 줄기 후보
  function stripPrefinal(j) {
    var out = [];
    var add = function (s, tags, cost) { if (wellFormed(s)) out.push({ j: s, tags: tags, cost: cost }); };
    if (j[j.length - 1] === 'ㅆ' && j.length > 2) {
      aStems(j.slice(0, -1)).forEach(function (s) { add(s.j, s.tags.concat(L.past), s.cost); }); // 갔 · 먹었 · 했 · 셨
    }
    var gess = toJamo('겠');
    if (j.slice(-gess.length) === gess && j.length > gess.length) {
      var g = j.slice(0, -gess.length);
      add(g, [L.fut], 0);
      if (g.slice(-2) === 'ㅇㅑ') aStems(g.slice(0, -2)).forEach(function (s) { add(s.j, s.tags.concat(L.eoya, L.fut), s.cost + 1); }); // 해야겠 → 하
    }
    var si = toJamo('시');
    if (j.slice(-si.length) === si && j.length > si.length) {
      var p = j.slice(0, -si.length);
      if (p.slice(-2) === 'ㅇㅡ' && p.length > 2 && !endsV(p.slice(0, -2))) add(p.slice(0, -2), [L.hon], 1); // 읽으시
      else if (endsV(p) || p[p.length - 1] === 'ㄹ') add(p, [L.hon], 1); // 가시 · 사시(살)
      if (endsV(p)) add(p + 'ㄹ', [L.irr_l, L.hon], 2);
    }
    return out;
  }

  // 한 어절 → 후보 목록
  // opts.final: 문장 끝 어절(뒤에 . ? ! 등) — 용언일 가능성이 높아 용언 후보를 앞으로 (나와 · 나가: 나 + 조사보다 나오다 · 나가다)
  function deinflect(word, opts) {
    var raw = String(word == null ? '' : word).normalize('NFC');
    var w = raw.replace(/^[^가-힣]+|[^가-힣]+$/g, '');
    var final = !!(opts && opts.final) || /[가-힣][.?!…~]+[\s"'”’)]*$/.test(raw);
    if (!w || /[^가-힣]/.test(w)) return [];
    var J = toJamo(w);
    var best = {};
    var order = [];
    var push = function (baseJ, pos, tags, score) {
      var base = fromJamo(baseJ);
      if (!base) return;
      if (pos === 'verb') base += '다';
      if (base === w && !tags.length) return;
      var key = pos + ':' + base;
      if (best[key]) {
        if (score < best[key].score) { best[key].score = score; best[key].tags = tags; }
        return;
      }
      best[key] = { base: base, pos: pos, tags: tags, score: score };
      order.push(key);
    };

    // 1) 명사 + 조사 (겹쳐 붙은 것도: 에서는 · 들이 · 까지만)
    var nouns = [];
    (function strip(j, tags, depth) {
      if (depth >= 3) return;
      PARTICLES.forEach(function (p) {
        if (j.length <= p.j.length || j.slice(j.length - p.j.length) !== p.j) return;
        var n = j.slice(0, j.length - p.j.length);
        if (!wellFormed(n)) return;
        var last = n[n.length - 1];
        var ok = !p.cond || (p.cond === 'C' && !endsV(n)) || (p.cond === 'V' && endsV(n)) || (p.cond === 'VL' && (endsV(n) || last === 'ㄹ'));
        if (!ok) return;
        var t = [p.tag].concat(tags);
        nouns.push({ j: n, tags: t, score: depth + (p.j.length <= 2 ? 1 : 0) });
        strip(n, t, depth + 1);
      });
      // 거 + 이/가 → 게: 그게 · 이게 · 저게 · 모든게(모든 것이)
      if (j.slice(-2) === 'ㄱㅔ' && j.length > 2) nouns.push({ j: j.slice(0, -2) + 'ㄱㅓ', tags: [L.p_ge].concat(tags), score: depth + 1 });
      // 줄인 는 · 를: 난 · 넌 · 이건 · 날 · 그걸
      var lc = j[j.length - 1];
      if ((lc === 'ㄴ' || lc === 'ㄹ') && endsV(j.slice(0, -1)) && j.length > 2) nouns.push({ j: j.slice(0, -1), tags: [L.p_short].concat(tags), score: depth + 2 });
    })(J, [], 0);
    nouns.forEach(function (n) { push(n.j, 'noun', n.tags, n.score); });

    // 2) 명사 + 이다
    COPULA_C.forEach(function (c) {
      var cj = toJamo(c);
      if (J.length > cj.length && J.slice(-cj.length) === cj) {
        var n = J.slice(0, -cj.length);
        if (wellFormed(n)) push(n, 'noun', [L.ida], endsV(n) ? 3 : 1);
      }
    });
    COPULA_V.forEach(function (c) {
      var cj = toJamo(c);
      if (J.length > cj.length && J.slice(-cj.length) === cj) {
        var n = J.slice(0, -cj.length);
        if (wellFormed(n) && endsV(n)) push(n, 'noun', [L.ida], cj.length >= 3 ? 2 : 4);
      }
    });

    // 3) 용언: 어미 → (선어말 어미 최대 3번)
    var seen = {};
    var stems = [];
    var walk = function (s, depth) {
      var k = s.j + '|' + s.tags.join(',');
      if (seen[k] || depth > 3) return;
      seen[k] = 1;
      stems.push({ j: s.j, tags: s.tags, score: s.cost + depth });
      stripPrefinal(s.j).forEach(function (p) { walk({ j: p.j, tags: p.tags.concat(s.tags), cost: s.cost + p.cost }, depth + 1); });
    };
    stripEnding(J, final).forEach(function (s) { walk(s, 0); });
    var vb = final ? -1 : 1;
    stems.forEach(function (s) {
      push(s.j, 'verb', s.tags, s.score + vb);
      // 공부하 · 시작되 · 연습시키 → 명사 + 하다 · 되다 · 시키다
      [['ㅎㅏ', L.hada], ['ㄷㅚ', L.doeda], ['ㅅㅣㅋㅣ', L.sikida]].forEach(function (x) {
        if (s.j.length > x[0].length + 1 && s.j.slice(-x[0].length) === x[0]) push(s.j.slice(0, -x[0].length), 'noun', [x[1]].concat(s.tags), s.score + 2);
      });
      // 명사 + 이 (학생이었어 → 학생이 → 학생)
      if (s.j.slice(-2) === 'ㅇㅣ' && s.j.length > 3 && !endsV(s.j.slice(0, -2))) push(s.j.slice(0, -2), 'noun', [L.ida].concat(s.tags), s.score + 2);
      // 붙여 쓴 보조 용언
      AUX.forEach(function (a) {
        if (s.j.length <= a.j.length || s.j.slice(-a.j.length) !== a.j) return;
        var rest = s.j.slice(0, -a.j.length);
        if (a.type === 'A') aStems(rest).forEach(function (m) { push(m.j, 'verb', m.tags.concat(a.tag, s.tags), s.score + 2 + m.cost); });
        else if (wellFormed(rest)) push(rest, 'verb', [a.tag].concat(s.tags), s.score + 2);
      });
    });

    // 하지 → 치 줄임: 원치 · 편치 · 만만치 → 원하다 · 편하다 · 만만하다
    if (J.slice(-2) === 'ㅊㅣ' && J.length > 2) push(J.slice(0, -2) + 'ㅎㅏ', 'verb', [L.ji], 3);

    var list = order.map(function (k) { return best[k]; });
    list.sort(function (a, b) { return a.score - b.score; }); // 같은 점수는 넣은 순서(명사 → 용언) 유지
    return list.slice(0, 60);
  }

  // has(base, pos) → 사전에 있으면 true. 그대로 있으면 그것, 아니면 사전에 있는 첫 후보.
  function lookupOne(word, has, opts) {
    var w = String(word == null ? '' : word).normalize('NFC').replace(/^[^가-힣]+|[^가-힣]+$/g, '');
    if (!w) return null;
    if (has(w, 'any')) return { base: w, pos: 'any', tags: [], score: -1 };
    var list = deinflect(word, opts);
    for (var i = 0; i < list.length; i++) if (has(list[i].base, list[i].pos)) return list[i];
    return null;
  }

  // 자막에서 띄어 쓰지 않은 두 낱말(무슨일이야 · 바보같은 · 여기있어 · 정신차려)을 나눠 찾음 — 다른 방법으로 못 찾을 때만.
  // 이름(그레이스 · 바이올린)이 엉뚱하게 잡히지 않도록 쓰임이 뻔한 짝만 받는다.
  // ① 앞이 꾸미는 말(무슨 · 두 · 안 · 못 …)이면 뒤 낱말 ② 뒤가 가벼운 말(같다 · 있다 · 없다 · 좀 · 수 · 거)이면 앞 낱말
  // ③ 앞이 이름씨이고 뒤가 자주 붙는 용언(차리다 · 나다 · 쓰다 · 받다 …)이면 앞 낱말
  var SPLIT_PRE = { '무슨': 1, '또': 1, '두': 3, '세': 3, '네': 3, '한': 3, '어느': 1, '아무': 1, '그런': 1, '이런': 1, '저런': 1, '다른': 1, '안': 1, '못': 1, '잘': 1, '더': 1, '왜': 1, '첫': 3, '몇': 3, '모든': 1, '너무': 1, '어떤': 1, '이': 2, '그': 2, '저': 2 };
  var SPLIT_ONE = '번날말일명개시분곳때데쪽집살잔달해년밤식장권병층차짓배';
  var SPLIT_DEM = { '사람': 1, '애': 1, '여자': 1, '남자': 1, '놈': 1, '날': 1, '때': 1, '일': 1, '말': 1, '시간': 1, '집': 1, '쪽': 1, '곳': 1, '친구': 1, '아이': 1, '정도': 1, '동안': 1, '얘기': 1, '이야기': 1, '자식': 1, '새끼': 1, '년': 1, '분': 1 };
  var SPLIT_COUNT = { '시간': 1, '번째': 1, '가지': 1, '사람': 1, '주일': 1, '군데': 1, '마디': 1, '시': 1 };
  var SPLIT_LIGHT = { '같다': 1, '있다': 1, '없다': 1, '좀': 1, '수': 1 };
  var SPLIT_VERB = { '차리다': 1, '나다': 1, '쓰다': 1, '받다': 1, '끼치다': 1, '지르다': 1, '치다': 1, '내다': 1, '말다': 1, '들다': 1, '시키다': 1, '드리다': 1, '되다': 1, '하다': 1, '보다': 1 };
  var PARTICLE1 = '의이을를은는도가씩에만';
  function verbFirst(w, has, opts) { // 안 · 못 · 잘 뒤는 용언(잘가요 → 가다, 노래 '가요'가 아니라)
    var list = deinflect(w, opts);
    for (var i = 0; i < list.length; i++) if (list[i].pos === 'verb' && has(list[i].base, 'verb')) return list[i];
    return null;
  }
  function splitLookup(w, has, opts) {
    var i, a, b, ha, hb;
    for (i = 1; i < w.length; i++) {
      a = w.slice(0, i); b = w.slice(i);
      if (!SPLIT_PRE[a]) continue;
      if (b.length === 2 && SPLIT_ONE.indexOf(b.charAt(0)) >= 0 && PARTICLE1.indexOf(b.charAt(1)) >= 0 && has(b.charAt(0), 'noun')) return { base: b.charAt(0), pos: 'noun', tags: [], score: 9 };
      if (b.length < 2 && SPLIT_ONE.indexOf(b) < 0) continue;
      hb = (a === '안' || a === '못' || a === '잘') ? verbFirst(b, has, opts) : lookupOne(b, has, opts);
      if (!hb) continue;
      if (SPLIT_PRE[a] === 2 && !SPLIT_DEM[hb.base]) continue; // 이 · 그 · 저 + 사람 · 애 … 만
      if (SPLIT_PRE[a] === 3 && !SPLIT_COUNT[hb.base] && (hb.base.length > 1 || SPLIT_ONE.indexOf(hb.base) < 0)) continue; // 두 · 한 · 몇 + 셈 단위만(네이단 ✕)
      return hb;
    }
    for (i = w.length - 1; i >= 2; i--) {
      a = w.slice(0, i); b = w.slice(i);
      if (/^[거건걸것겁](야|죠|요|지|고|든|니|데|가|을|이|은|도|만)?(요)?$/.test(b)) { // 할거 · 아닌것 — 앞은 꾸밈꼴 용언만
        ha = lookupOne(a, has, opts);
        if (ha && ha.pos === 'verb') return ha;
        continue;
      }
      hb = SPLIT_LIGHT[b] ? { base: b } : lookupOne(b, has, opts);
      if (!hb) continue;
      if (SPLIT_LIGHT[hb.base]) {
        ha = lookupOne(a, has, opts);
        if (!ha && /[수것거]$/.test(a) && a.length > 2) ha = lookupOne(a.slice(0, -1), has, opts); // 할수있어
        if (ha) return ha;
      } else if (SPLIT_VERB[hb.base] && has(a, 'noun')) return { base: a, pos: 'noun', tags: [], score: 9 };
    }
    return null;
  }

  function lookup(word, has, opts) {
    var hit = lookupOne(word, has, opts);
    if (hit) return hit;
    var w = String(word == null ? '' : word).normalize('NFC').replace(/^[^가-힣]+|[^가-힣]+$/g, '');
    return w.length >= 2 && w.length <= 8 ? splitLookup(w, has, opts) : null;
  }

  // 사전의 활용형 표(forms: 보인 꼴 → 원형)와 원형 찾기를 함께. forms는 기초사전 활용 목록이라 흔한 말을 드문 말로 보낼 때가 있어
  // (가는 → 가늘다 · 너는 → 널다 · 갑니다 → 갈다) FORMS_FIX의 원형을 먼저 씀.
  // 목록은 자막 빈도(ko_50k) 기준으로 원형별 빈도 합을 비교해 사람이 고른 것 — 등급 · 빈도만으로 정하면
  // 펴 → 피다 · 들러 → 들다 · 신나 → 신다처럼 틀리는 말이 더 생겨서 일괄 규칙으로 하지 않음.
  // 원형을 정하면 같은 원형으로 풀린 후보의 꼬리표를 빌려 씀(말투 · 발음 판정용). opts: { final, forms }
  var FORMS_FIX = {
    '가는': '가다', '가니': '가다', '갑니다': '가다', '너는': '너', '쓰는': '쓰다', '씁니다': '쓰다', '되잖아': '되다',
    '같잖아': '같다', '길어': '길다', '나니': '나다', '납니다': '나다', '줍니다': '주다', '자니': '자다', '잡니다': '자다', '멀게': '멀다'
  };
  function resolve(word, has, opts) {
    var o = opts || {};
    var w = String(word == null ? '' : word).normalize('NFC').replace(/^[^가-힣]+|[^가-힣]+$/g, '');
    if (!w) return null;
    var fl = Object.prototype.hasOwnProperty.call(FORMS_FIX, w) ? FORMS_FIX[w]
      : o.forms && Object.prototype.hasOwnProperty.call(o.forms, w) ? o.forms[w] : '';
    if (fl && !has(fl, 'any')) fl = '';
    if (!fl) return lookup(word, has, o);
    var list = deinflect(word, o);
    for (var i = 0; i < list.length; i++) {
      if (list[i].base === fl) return { base: fl, pos: list[i].pos, tags: list[i].tags, score: list[i].score };
    }
    return { base: fl, pos: /다$/.test(fl) ? 'verb' : 'any', tags: [], score: 0 };
  }

  // ── 로마자 표기 (국어의 로마자 표기법 · 개정 표기법 — 단어 창의 발음 칸) ──
  // 소리 나는 대로: 연음(먹어 → meogeo) · 콧소리되기(국물 → gungmul) · 유음화(신라 → silla · 설날 → seollal) ·
  // ㄹ → ㄴ(종로 → jongno) · 구개음화(같이 → gachi) · ㅎ 거센소리(좋고 → joko · 축하 → chuka). 된소리는 적지 않음(표기법대로).
  // 한글이 아닌 글자는 그대로, 띄어쓰기 단위로 따로 옮김.
  var R_CHO = { 'ㄱ': 'g', 'ㄲ': 'kk', 'ㄴ': 'n', 'ㄷ': 'd', 'ㄸ': 'tt', 'ㄹ': 'r', 'ㅁ': 'm', 'ㅂ': 'b', 'ㅃ': 'pp', 'ㅅ': 's', 'ㅆ': 'ss', 'ㅇ': '', 'ㅈ': 'j', 'ㅉ': 'jj', 'ㅊ': 'ch', 'ㅋ': 'k', 'ㅌ': 't', 'ㅍ': 'p', 'ㅎ': 'h' };
  var R_JUNG = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
  var R_JONG = { '': '', 'ㄱ': 'k', 'ㄲ': 'k', 'ㅋ': 'k', 'ㄳ': 'k', 'ㄺ': 'k', 'ㄴ': 'n', 'ㄵ': 'n', 'ㄶ': 'n', 'ㄷ': 't', 'ㅅ': 't', 'ㅆ': 't', 'ㅈ': 't', 'ㅊ': 't', 'ㅌ': 't', 'ㅎ': 't',
    'ㄹ': 'l', 'ㄼ': 'l', 'ㄽ': 'l', 'ㄾ': 'l', 'ㅀ': 'l', 'ㅁ': 'm', 'ㄻ': 'm', 'ㅂ': 'p', 'ㅍ': 'p', 'ㅄ': 'p', 'ㄿ': 'p', 'ㅇ': 'ng' };
  var K_CLASS = 'ㄱㄲㅋㄳㄺ';
  var T_CLASS = 'ㄷㅅㅆㅈㅊㅌㅎ';
  var P_CLASS = 'ㅂㅍㅄㄿ';
  // 소리 바뀜을 적용한 음절 목록 [{ c: 첫소리, v: 가운뎃소리 번호, f: 받침 }] — 로마자 · 발음 표시가 함께 씀
  function soundSyllables(w) {
    var s = [];
    for (var i = 0; i < w.length; i++) {
      var code = w.charCodeAt(i) - 0xac00;
      s.push({ c: CHO[Math.floor(code / 588)], v: Math.floor((code % 588) / 28), f: JONG[code % 28] });
    }
    for (var k = 0; k + 1 < s.length; k++) {
      var a = s[k];
      var b = s[k + 1];
      var F = a.f;
      var N = b.c;
      if (!F) continue;
      if (N === 'ㅇ') {
        if (F === 'ㅇ') continue;
        if (F === 'ㅎ') { a.f = ''; continue; }
        if (F === 'ㄶ') { a.f = ''; b.c = 'ㄴ'; continue; }
        if (F === 'ㅀ') { a.f = ''; b.c = 'ㄹ'; continue; }
        if (SPLIT[F]) { a.f = SPLIT[F].charAt(0); b.c = SPLIT[F].charAt(1); continue; }
        if (b.v === 20 && (F === 'ㄷ' || F === 'ㅌ')) { a.f = ''; b.c = F === 'ㄷ' ? 'ㅈ' : 'ㅊ'; continue; } // 굳이 · 같이
        a.f = '';
        b.c = F;
        continue;
      }
      if (N === 'ㅎ') {
        if (F === 'ㄺ') { a.f = 'ㄹ'; b.c = 'ㅋ'; continue; }
        if (F === 'ㄼ') { a.f = 'ㄹ'; b.c = 'ㅍ'; continue; }
        if (K_CLASS.indexOf(F) >= 0) { a.f = ''; b.c = 'ㅋ'; continue; }
        if (F === 'ㅈ') { a.f = ''; b.c = 'ㅊ'; continue; }
        if ('ㄷㅅㅌ'.indexOf(F) >= 0) { a.f = ''; b.c = 'ㅌ'; continue; }
        if (P_CLASS.indexOf(F) >= 0) { a.f = ''; b.c = 'ㅍ'; continue; }
        continue;
      }
      if (F === 'ㅎ' || F === 'ㄶ' || F === 'ㅀ') {
        var rest = F === 'ㅎ' ? '' : F === 'ㄶ' ? 'ㄴ' : 'ㄹ';
        var asp = { 'ㄱ': 'ㅋ', 'ㄷ': 'ㅌ', 'ㅈ': 'ㅊ' }[N];
        if (asp) { a.f = rest; b.c = asp; continue; } // 좋고 · 많다 · 싫지
        if (N === 'ㅅ') { a.f = rest; b.c = 'ㅆ'; continue; }
        if (N === 'ㄴ') { a.f = rest || 'ㄴ'; if (rest === 'ㄹ') b.c = 'ㄹ'; continue; } // 놓는 · 싫네
        continue;
      }
      if (N === 'ㄴ' || N === 'ㅁ') {
        if (F === 'ㄹ' || F === 'ㄾ' || F === 'ㄽ') { if (N === 'ㄴ') b.c = 'ㄹ'; continue; } // 설날
        if (F === 'ㄼ') { a.f = 'ㅁ'; continue; } // 밟는
        if (K_CLASS.indexOf(F) >= 0) a.f = 'ㅇ';
        else if (T_CLASS.indexOf(F) >= 0) a.f = 'ㄴ';
        else if (P_CLASS.indexOf(F) >= 0) a.f = 'ㅁ';
        continue;
      }
      if (N === 'ㄹ') {
        if (F === 'ㄴ' || F === 'ㄹ') { a.f = 'ㄹ'; continue; } // 신라 · 빨리
        if (F === 'ㅁ' || F === 'ㅇ') { b.c = 'ㄴ'; continue; } // 심리 · 종로
        if (K_CLASS.indexOf(F) >= 0) { a.f = 'ㅇ'; b.c = 'ㄴ'; continue; } // 국립
        if (P_CLASS.indexOf(F) >= 0) { a.f = 'ㅁ'; b.c = 'ㄴ'; continue; } // 협력
        if (T_CLASS.indexOf(F) >= 0) { a.f = 'ㄴ'; b.c = 'ㄴ'; continue; }
      }
    }
    return s;
  }
  function romanizeWord(w) {
    var s = soundSyllables(w);
    var out = '';
    s.forEach(function (x, idx) {
      var c = R_CHO[x.c];
      if (x.c === 'ㄹ' && idx > 0 && s[idx - 1].f === 'ㄹ') c = 'l'; // ㄹㄹ → ll
      var f = x.f === 'ㄼ' && x.c === 'ㅂ' && x.v === 0 ? 'ㅂ' : x.f; // 밟다 → bapda (발음 [밥따])
      out += c + R_JUNG[x.v] + R_JONG[f];
    });
    return out;
  }

  // ── 발음 (소리 나는 대로 한글 — 표준 발음법의 큰 규칙만) ──
  // 로마자와 같은 소리 바뀜 + 받침 대표음(옷 → 옫 · 닭 → 닥 · 앉 → 안) + 된소리(학교 → 학꾜 · 먹고 → 먹꼬 · 있다 → 읻따).
  // 사이시옷 · ㄴ 덧남(꽃잎 → 꼰닙) · 용언 줄기 ㄴ · ㅁ 뒤 된소리(신고 → 신꼬)처럼 낱말을 알아야 하는 규칙은 하지 않음.
  var NEUTRAL = { 'ㄲ': 'ㄱ', 'ㅋ': 'ㄱ', 'ㄳ': 'ㄱ', 'ㄺ': 'ㄱ', 'ㅅ': 'ㄷ', 'ㅆ': 'ㄷ', 'ㅈ': 'ㄷ', 'ㅊ': 'ㄷ', 'ㅌ': 'ㄷ', 'ㅎ': 'ㄷ',
    'ㅍ': 'ㅂ', 'ㅄ': 'ㅂ', 'ㄿ': 'ㅂ', 'ㄵ': 'ㄴ', 'ㄶ': 'ㄴ', 'ㄼ': 'ㄹ', 'ㄽ': 'ㄹ', 'ㄾ': 'ㄹ', 'ㅀ': 'ㄹ', 'ㄻ': 'ㅁ' };
  var TENSE = { 'ㄱ': 'ㄲ', 'ㄷ': 'ㄸ', 'ㅂ': 'ㅃ', 'ㅅ': 'ㅆ', 'ㅈ': 'ㅉ' };
  function pronounceWord(w, lTense) {
    var s = soundSyllables(w);
    var orig = s.map(function (x) { return x.f; });
    s.forEach(function (x) {
      if (x.f === 'ㄼ' && x.c === 'ㅂ' && x.v === 0) x.f = 'ㅂ'; // 밟다 → 밥따 (ㄼ인데 ㅂ으로 나는 낱말)
      else if (NEUTRAL[x.f]) x.f = NEUTRAL[x.f];
    });
    for (var k = 0; k + 1 < s.length; k++) {
      var tense = s[k].f === 'ㄱ' || s[k].f === 'ㄷ' || s[k].f === 'ㅂ' ||
        orig[k] === 'ㄼ' || orig[k] === 'ㄾ' || // 넓다 → 널따 · 핥고 → 할꼬
        (lTense && orig[k] === 'ㄹ'); // -ㄹ게 · -ㄹ지 · -ㄹ걸: 갈게 → 갈께 (부르는 쪽이 어미를 알 때만)
      if (tense && TENSE[s[k + 1].c]) s[k + 1].c = TENSE[s[k + 1].c];
    }
    var out = '';
    s.forEach(function (x) { out += String.fromCharCode(0xac00 + CHO.indexOf(x.c) * 588 + x.v * 28 + JONG.indexOf(x.f)); });
    return out;
  }
  // 글 전체(띄어쓰기 단위) → 소리 나는 대로. 글자와 같으면 그대로 돌려줌(화면은 다를 때만 보여 줄 것)
  // opts.tags(원형 찾기 꼬리표)에 -ㄹ게 · -ㄹ지 · -ㄹ걸 · -ㄹ 거야 · -ㄹ수록이 있으면 ㄹ 뒤 된소리도(갈게 → 갈께)
  function pronounce(text, opts) {
    var tg = opts && Array.isArray(opts.tags) ? opts.tags : [];
    var lTense = [L.lge, L.lji, L.lgeol, L.lgeoya, L.lsurok].some(function (t) { return tg.indexOf(t) >= 0; });
    return String(text == null ? '' : text).normalize('NFC').replace(/[가-힣]+/g, function (m) { return pronounceWord(m, lTense); });
  }

  // ── 말투 (문장 끝 어미로 판정 — 단어 창 꼬리표) ──
  // speechLevel(어절, lookup 결과, { final }) → N_ 키 하나 또는 ''. final = 문장 · 줄 끝 어절(이음 어미와 헷갈리는 끝은 이때만 판정).
  var SPEECH = {
    formal: N_('합니다체 (격식 존댓말)'), polite: N_('해요체 (존댓말)'), casual: N_('반말'), plain: N_('해라체 (반말 · 글말)')
  };
  var SPEECH_HINT = {};
  SPEECH_HINT[SPEECH.formal] = N_('뉴스 · 회사 · 발표에서, 처음 만난 어른에게 쓰는 가장 공손한 말투');
  SPEECH_HINT[SPEECH.polite] = N_('모르는 사람 · 윗사람에게 쓰는 보통 존댓말 — 처음엔 이 말투로 말하면 안전해요');
  SPEECH_HINT[SPEECH.casual] = N_('친한 친구 · 가족 · 아랫사람에게 쓰는 편한 말투 — 모르는 사람에게 쓰면 무례해요');
  SPEECH_HINT[SPEECH.plain] = N_('책 · 일기 · 혼잣말, 또는 친구 · 아랫사람에게 쓰는 반말');
  var CASUAL_ANY = [L.janha, L.lkka, L.llae, L.lge, L.guna, L.eora, L.dae, L.q, L.ne];
  var CASUAL_END = [L.eo, L.ji, L.neunde, L.nde, L.geodeun, L.nayo, L.neunji, L.lji, L.nga, L.eoya, L.ja, L.deora, L.lgeoya, L.geoya, L.lgeol, L.jima];
  function speechLevel(word, hit, opts) {
    var w = String(word == null ? '' : word).normalize('NFC').replace(/^[^가-힣]+|[^가-힣]+$/g, '');
    if (!w || !hit) return '';
    var final = !!(opts && opts.final);
    var J = toJamo(w);
    // 합니다체 끝(-ㅂ니다 · -ㅂ니까 · -십시오 · -ㅂ시다)은 사전 활용형 표로 바로 찾아 꼬리표가 없어도 판정
    if (((hit.tags && hit.tags.length) || /다$/.test(hit.base || '')) && (/ㅂㄴㅣ(ㄷㅏ|ㄲㅏ)$/.test(J) || /ㅅㅣㅂㅅㅣㅇ[ㅗㅛ]$/.test(J) || /ㅂㅅㅣㄷㅏ$/.test(J))) return SPEECH.formal;
    if (!Array.isArray(hit.tags) || hit.tags.length === 0) {
      // 문장 끝에 원형 그대로(날씨 좋다.) = 해라체 — 부르는 쪽이 용언인지 알려 줄 때만(hit.verb)
      return final && hit.verb && w === hit.base && /다$/.test(w) ? SPEECH.plain : '';
    }
    if (/[요죠]$/.test(w)) return SPEECH.polite;
    var tags = hit.tags;
    var last = tags[tags.length - 1];
    if (last === L.ida && tags.length === 1) {
      if (/야$/.test(w)) return SPEECH.casual;
      if (!final) return '';
      return /다$/.test(w) ? SPEECH.plain : SPEECH.casual;
    }
    if (last === L.p_voc) return SPEECH.casual; // 지민아 · 철수야 (부를 때)
    if (CASUAL_ANY.indexOf(last) >= 0) return SPEECH.casual;
    if (!final) return '';
    if (last === L.da || last === L.nda) return SPEECH.plain;
    if (CASUAL_END.indexOf(last) >= 0) return SPEECH.casual;
    return '';
  }

  function romanize(text) {
    return String(text == null ? '' : text).normalize('NFC').replace(/[가-힣]+/g, romanizeWord);
  }

  StudySub.KoDeinflect = {
    deinflect: deinflect, lookup: lookup, resolve: resolve, toJamo: toJamo, fromJamo: fromJamo, romanize: romanize,
    pronounce: pronounce, speechLevel: speechLevel, SPEECH: SPEECH, SPEECH_HINT: SPEECH_HINT, LABELS: L
  };
})(typeof globalThis !== 'undefined' ? globalThis : self);
