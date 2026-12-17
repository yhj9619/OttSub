/*
 * 스페인어 경량 활용형 원형 복원기 (Deinflector)
 *
 * 내장 사전(data/esko.json)에 자막 빈도 상위 활용형이 이미 들어 있으므로,
 * 이 모듈은 사전에 없는 형태(예: dígamelo, hablaríamos, casitas)를 위한 보조 수단이다.
 * 규칙으로 후보를 넉넉히 만들고, 실제로 사전에 있는 후보만 채택한다(background.js).
 * depth <= 3 BFS로 제한한다.
 */
(function (root) {
  const StudySub = (root.StudySub = root.StudySub || {});

  const CLITIC_RE = /(me|te|se|nos|os|lo|la|los|las|le|les)$/;

  function stripAccents(s) {
    return s
      .replace(/á/g, 'a')
      .replace(/é/g, 'e')
      .replace(/í/g, 'i')
      .replace(/ó/g, 'o')
      .replace(/ú/g, 'u');
  }

  // [어미, 바꿀 어미, 설명] — 긴(구체적인) 어미부터.
  const INF = ['ar', 'er', 'ir'];
  const RULES = [];
  const add = (from, tos, reason) => {
    for (let i = 0; i < tos.length; i++) RULES.push([from, tos[i], reason]);
  };

  // 미래·가정(원형 + 어미)
  ['íamos', 'íais', 'ías', 'ían', 'ía'].forEach((e) => {
    INF.forEach((inf) => RULES.push([inf + e, inf, '가정']));
  });
  ['éis', 'emos', 'án', 'ás', 'é', 'á'].forEach((e) => {
    INF.forEach((inf) => RULES.push([inf + e, inf, '미래']));
  });

  // 접속법 과거
  add('áramos', ['ar'], '접속법 과거');
  add('iéramos', ['er', 'ir'], '접속법 과거');
  add('ásemos', ['ar'], '접속법 과거');
  add('iésemos', ['er', 'ir'], '접속법 과거');
  ['aras', 'aran', 'ara', 'arais', 'ases', 'asen', 'ase'].forEach((e) => add(e, ['ar'], '접속법 과거'));
  ['ieras', 'ieran', 'iera', 'ierais', 'ieses', 'iesen', 'iese'].forEach((e) =>
    add(e, ['er', 'ir'], '접속법 과거')
  );

  // 불완료 과거
  add('ábamos', ['ar'], '불완료 과거');
  ['abas', 'aban', 'aba', 'abais'].forEach((e) => add(e, ['ar'], '불완료 과거'));
  ['íamos', 'íais', 'ías', 'ían', 'ía'].forEach((e) => add(e, ['er', 'ir'], '불완료 과거'));

  // 단순 과거
  ['asteis', 'aste', 'aron'].forEach((e) => add(e, ['ar'], '과거'));
  ['isteis', 'iste', 'ieron', 'ió'].forEach((e) => add(e, ['er', 'ir'], '과거'));
  add('yeron', ['er', 'ir'], '과거');
  add('yó', ['er', 'ir'], '과거');
  add('é', ['ar'], '과거');
  add('ó', ['ar'], '과거');
  add('í', ['er', 'ir'], '과거');

  // 현재분사·과거분사
  add('ando', ['ar'], '현재분사');
  add('iendo', ['er', 'ir'], '현재분사');
  add('yendo', ['er', 'ir'], '현재분사');
  ['ados', 'adas', 'ado', 'ada'].forEach((e) => add(e, ['ar'], '과거분사'));
  ['idos', 'idas', 'ido', 'ida'].forEach((e) => add(e, ['er', 'ir'], '과거분사'));

  // 현재·접속법 현재
  add('amos', ['ar'], '현재');
  add('áis', ['ar'], '현재');
  add('emos', ['er', 'ar'], '현재');
  add('éis', ['er', 'ar'], '현재');
  add('imos', ['ir'], '현재');
  add('ís', ['ir'], '현재');
  ['as', 'an', 'a'].forEach((e) => add(e, ['ar', 'er', 'ir'], '현재'));
  ['es', 'en', 'e'].forEach((e) => add(e, ['er', 'ir', 'ar'], '현재'));
  add('o', ['ar', 'er', 'ir'], '현재 1인칭');

  // 명사·형용사: 축소형, 복수, 여성형
  ['itos', 'itas', 'ito', 'ita', 'cito', 'cita', 'citos', 'citas'].forEach((e) => {
    const g = /as?$/.test(e) ? 'a' : 'o';
    RULES.push([e, g, '축소형']);
    RULES.push([e, '', '축소형']);
  });
  RULES.push(['ces', 'z', '복수']);
  RULES.push(['es', '', '복수']);
  RULES.push(['s', '', '복수']);
  RULES.push(['a', 'o', '여성형']);

  function deinflect(word) {
    const clean = String(word || '').trim().toLowerCase().normalize('NFC');
    const out = [];
    if (!clean || clean.length < 2) return out;
    const seen = new Set([clean]);
    const queue = [{ text: clean, reason: '', depth: 0 }];

    const enqueue = (cand, reason, depth) => {
      if (!cand || cand.length < 2 || seen.has(cand) || depth > 3) return;
      seen.add(cand);
      out.push({ base: cand, reason });
      queue.push({ text: cand, reason, depth });
    };

    let head = 0;
    while (head < queue.length && out.length < 64) {
      const cur = queue[head++];
      if (cur.depth >= 3) continue;
      const t = cur.text;
      const next = cur.depth + 1;

      // 붙은 대명사(최대 2개): dímelo -> di, hacerlo -> hacer, dándole -> dando
      let stem = t;
      for (let k = 0; k < 2; k++) {
        const m = CLITIC_RE.exec(stem);
        if (!m || stem.length - m[1].length < 2) break;
        stem = stem.slice(0, stem.length - m[1].length);
        const reason = cur.reason || '대명사 결합';
        enqueue(stem, reason, next);
        const plain = stripAccents(stem);
        if (plain !== stem) enqueue(plain, reason, next);
      }

      for (let i = 0; i < RULES.length; i++) {
        const from = RULES[i][0];
        if (t.length <= from.length || !t.endsWith(from)) continue;
        const cand = t.slice(0, t.length - from.length) + RULES[i][1];
        enqueue(cand, cur.reason || RULES[i][2], next);
      }
    }
    return out;
  }

  StudySub.EsDeinflect = { deinflect, stripAccents };
})(typeof globalThis !== 'undefined' ? globalThis : self);
