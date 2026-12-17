/*
 * 일본어 동사·형용사 경량 활용형 원형 복원기 (Deinflector)
 *
 * 자막 토큰(예: 知ってる, 食べちゃった, 分からなかった, 行きました, 高かった)을
 * 사전 표제어 후보(知る, 食べる, 分かる, 行く, 高い)로 역추적한다.
 * 재귀/사이클을 막기 위해 depth <= 4 BFS로 제한한다.
 */
(function (root) {
  const StudySub = (root.StudySub = root.StudySub || {});

  const GODAN_I_TO_U = [
    ['き', 'く'], ['ぎ', 'ぐ'], ['し', 'す'], ['ち', 'つ'],
    ['に', 'ぬ'], ['び', 'ぶ'], ['み', 'む'], ['り', 'る'], ['い', 'う']
  ];
  const GODAN_A_TO_U = [
    ['わ', 'う'], ['か', 'く'], ['が', 'ぐ'], ['さ', 'す'],
    ['た', 'つ'], ['な', 'ぬ'], ['ば', 'ぶ'], ['ま', 'む'], ['ら', 'る']
  ];
  const GODAN_E_TO_U = [
    ['え', 'う'], ['け', 'く'], ['げ', 'ぐ'], ['せ', 'す'],
    ['て', 'つ'], ['ね', 'ぬ'], ['べ', 'ぶ'], ['め', 'む'], ['れ', 'る']
  ];
  const GODAN_O_TO_U = [
    ['お', 'う'], ['こ', 'く'], ['ご', 'ぐ'], ['そ', 'す'],
    ['と', 'つ'], ['の', 'ぬ'], ['ぼ', 'ぶ'], ['も', 'む'], ['ろ', 'る']
  ];

  function addSuffixRules(list, suffix, pairs, reason) {
    for (let i = 0; i < pairs.length; i++) {
      list.push([pairs[i][0] + suffix, pairs[i][1], reason]);
    }
  }

  // Ordered from most specific (longest / colloquial contractions / irregulars) to general endings.
  const EXACT_IRREGULARS = [
    ['行って', '行く', '연결'],
    ['行った', '行く', '과거'],
    ['行ったら', '行く', '가정'],
    ['行ったり', '行く', '열거'],
    ['よかった', 'いい', '과거'],
    ['よかった', '良い', '과거'],
    ['よくない', 'いい', '부정'],
    ['よくない', '良い', '부정'],
    ['よくなかった', 'いい', '과거부정'],
    ['よくなかった', '良い', '과거부정'],
    ['よくて', 'いい', '연결'],
    ['よくて', '良い', '연결'],
    ['よければ', 'いい', '가정'],
    ['よければ', '良い', '가정'],
    ['よさそう', 'いい', '양태'],
    ['よく', 'いい', '부사'],
    ['よく', '良い', '부사']
  ];

  const RULES = [];

  // 1. Irregular する / くる / 来る endings
  const IRREG_SUFFIXES = [
    ['しませんでした', 'する', '정중과거부정'],
    ['させられる', 'する', '사역수동'],
    ['しません', 'する', '정중부정'],
    ['しました', 'する', '정중과거'],
    ['しましょう', 'する', '권유'],
    ['します', 'する', '정중'],
    ['しなかった', 'する', '과거부정'],
    ['したかった', 'する', '과거희망'],
    ['したくない', 'する', '희망부정'],
    ['したい', 'する', '희망'],
    ['しない', 'する', '부정'],
    ['しなくて', 'する', '부정연결'],
    ['しなければ', 'する', '가정'],
    ['したら', 'する', '가정'],
    ['したり', 'する', '열거'],
    ['した', 'する', '과거'],
    ['して', 'する', '연결'],
    ['しよう', 'する', '의지'],
    ['すれば', 'する', '가정'],
    ['される', 'する', '수동'],
    ['させる', 'する', '사역'],
    ['しろ', 'する', '명령'],
    ['せず', 'する', '부정'],
    ['きませんでした', 'くる', '정중과거부정'],
    ['きませんでした', '来る', '정중과거부정'],
    ['きません', 'くる', '정중부정'],
    ['きません', '来る', '정중부정'],
    ['きました', 'くる', '정중과거'],
    ['きました', '来る', '정중과거'],
    ['きます', 'くる', '정중'],
    ['きます', '来る', '정중'],
    ['こなかった', 'くる', '과거부정'],
    ['こなかった', '来る', '과거부정'],
    ['こない', 'くる', '부정'],
    ['こない', '来る', '부정'],
    ['きたい', 'くる', '희망'],
    ['きたい', '来る', '희망'],
    ['きた', 'くる', '과거'],
    ['きた', '来る', '과거'],
    ['きて', 'くる', '연결'],
    ['きて', '来る', '연결'],
    ['こられる', 'くる', '가능·수동'],
    ['こられる', '来る', '가능·수동'],
    ['これる', 'くる', '가능'],
    ['これる', '来る', '가능'],
    ['こよう', 'くる', '의지'],
    ['こよう', '来る', '의지'],
    ['くれば', 'くる', '가정'],
    ['くれば', '来る', '가정'],
    ['来ませんでした', '来る', '정중과거부정'],
    ['来ません', '来る', '정중부정'],
    ['来ました', '来る', '정중과거'],
    ['来ます', '来る', '정중'],
    ['来なかった', '来る', '과거부정'],
    ['来ない', '来る', '부정'],
    ['来たい', '来る', '희망'],
    ['来た', '来る', '과거'],
    ['来て', '来る', '연결'],
    ['来られる', '来る', '가능·수동'],
    ['来れる', '来る', '가능'],
    ['来よう', '来る', '의지'],
    ['来れば', '来る', '가정']
  ];
  for (let i = 0; i < IRREG_SUFFIXES.length; i++) RULES.push(IRREG_SUFFIXES[i]);

  // 2. Colloquial contractions -> て/で/ない form
  const COLLOQUIAL_TE = [
    ['っちゃう', 'って', '완료'], ['っちゃった', 'って', '완료과거'], ['っちゃって', 'って', '완료'],
    ['っちゃい', 'って', '완료'], ['っちゃえ', 'って', '완료'],
    ['じゃう', 'で', '완료'], ['じゃった', 'で', '완료과거'], ['じゃって', 'で', '완료'],
    ['ちゃう', 'て', '완료'], ['ちゃった', 'て', '완료과거'], ['ちゃって', 'て', '완료'],
    ['ちゃい', 'て', '완료'], ['ちゃえ', 'て', '완료'],
    ['ちまう', 'て', '완료'], ['ちまった', 'て', '완료과거'],
    ['ってく', 'って', '진행'], ['ってった', 'って', '진행과거'],
    ['てく', 'て', '진행'], ['てった', 'て', '진행과거'],
    ['っとく', 'って', '준비'], ['っといた', 'って', '준비과거'], ['っといて', 'って', '준비'],
    ['とく', 'て', '준비'], ['といた', 'て', '준비과거'], ['といて', 'て', '준비'], ['ときます', 'て', '준비'],
    ['どく', 'で', '준비'], ['どいた', 'で', '준비과거'], ['どいて', 'で', '준비'],
    ['てます', 'て', '진행'], ['てました', 'て', '진행과거'], ['てません', 'て', '진행부정'],
    ['てない', 'て', '진행부정'], ['てなかった', 'て', '진행과거부정'], ['てて', 'て', '진행'],
    ['てた', 'て', '진행과거'], ['てる', 'て', '진행'],
    ['でます', 'で', '진행'], ['でました', 'で', '진행과거'], ['でません', 'で', '진행부정'],
    ['でない', 'で', '진행부정'], ['でなかった', 'で', '진행과거부정'], ['でて', 'で', '진행'],
    ['でた', 'で', '진행과거'], ['でる', 'で', '진행'],
    ['なきゃ', 'ない', '의무'], ['なくちゃ', 'ない', '의무']
  ];
  for (let i = 0; i < COLLOQUIAL_TE.length; i++) RULES.push(COLLOQUIAL_TE[i]);

  // 3. Compound て/で + auxiliary verb
  const TE_AUX = [
    ['いる', '진행'], ['いた', '진행과거'], ['いない', '진행부정'], ['います', '진행'], ['いました', '진행과거'],
    ['しまう', '완료'], ['しまった', '완료과거'], ['しまいます', '완료'], ['しまいました', '완료과거'],
    ['おく', '준비'], ['おいた', '준비과거'], ['おきます', '준비'], ['おいて', '준비'],
    ['みる', '시도'], ['みた', '시도과거'], ['みます', '시도'], ['みて', '시도'],
    ['くる', '변화'], ['きた', '변화과거'], ['きます', '변화'], ['きて', '변화'], ['来る', '변화'], ['来た', '변화과거'],
    ['いく', '지속'], ['いった', '지속과거'], ['いきます', '지속'], ['行く', '지속'], ['行った', '지속과거'],
    ['くれる', '수수'], ['くれた', '수수과거'], ['もらう', '수수'], ['もらった', '수수과거'],
    ['あげる', '수수'], ['あげた', '수수과거'], ['ほしい', '희망']
  ];
  for (let i = 0; i < TE_AUX.length; i++) {
    RULES.push(['て' + TE_AUX[i][0], 'て', TE_AUX[i][1]]);
    RULES.push(['で' + TE_AUX[i][0], 'で', TE_AUX[i][1]]);
  }

  // 4. Polite ます family
  const MASU_SUFFIXES = [
    ['ませんでした', '정중과거부정'],
    ['ません', '정중부정'],
    ['ました', '정중과거'],
    ['ましょう', '권유'],
    ['ます', '정중']
  ];
  for (let i = 0; i < MASU_SUFFIXES.length; i++) {
    const [suf, reason] = MASU_SUFFIXES[i];
    RULES.push([suf, 'る', reason]);
    addSuffixRules(RULES, suf, GODAN_I_TO_U, reason);
  }

  // 5. い-adjective endings
  const I_ADJ_SUFFIXES = [
    ['くなかった', 'い', '과거부정'],
    ['くない', 'い', '부정'],
    ['かった', 'い', '과거'],
    ['くて', 'い', '연결'],
    ['ければ', 'い', '가정'],
    ['すぎた', 'い', '과도과거'],
    ['すぎる', 'い', '과도'],
    ['さそう', 'い', '양태'],
    ['そう', 'い', '양태'],
    ['く', 'い', '부사'],
    ['さ', 'い', '명사화']
  ];
  for (let i = 0; i < I_ADJ_SUFFIXES.length; i++) RULES.push(I_ADJ_SUFFIXES[i]);

  // 6. Negative ない / ず / ん
  const NEG_SUFFIXES = [
    ['なかった', '과거부정'],
    ['なくて', '부정연결'],
    ['なければ', '부정가정'],
    ['ない', '부정'],
    ['ず', '부정'],
    ['ん', '부정']
  ];
  for (let i = 0; i < NEG_SUFFIXES.length; i++) {
    const [suf, reason] = NEG_SUFFIXES[i];
    RULES.push([suf, 'る', reason]);
    addSuffixRules(RULES, suf, GODAN_A_TO_U, reason);
  }

  // 7. Desire たい & verb-stem compound suffixes
  const STEM_SUFFIXES = [
    ['たくなかった', '과거희망부정'],
    ['たかった', '과거희망'],
    ['たくない', '희망부정'],
    ['たい', '희망'],
    ['すぎた', '과도과거'],
    ['すぎる', '과도'],
    ['やすい', '용이'],
    ['にくい', '곤란'],
    ['ながら', '동시']
  ];
  for (let i = 0; i < STEM_SUFFIXES.length; i++) {
    const [suf, reason] = STEM_SUFFIXES[i];
    RULES.push([suf, 'る', reason]);
    addSuffixRules(RULES, suf, GODAN_I_TO_U, reason);
  }

  // 8. Godan & Ichidan past/te/conditional
  const TE_TA_RULES = [
    ['った', 'る', '과거'], ['った', 'う', '과거'], ['った', 'つ', '과거'],
    ['って', 'る', '연결'], ['って', 'う', '연결'], ['って', 'つ', '연결'],
    ['ったら', 'る', '가정'], ['ったら', 'う', '가정'], ['ったら', 'つ', '가정'],
    ['ったり', 'る', '열거'], ['ったり', 'う', '열거'], ['ったり', 'つ', '열거'],
    ['んだ', 'む', '과거'], ['んだ', 'ぶ', '과거'], ['んだ', 'ぬ', '과거'],
    ['んで', 'む', '연결'], ['んで', 'ぶ', '연결'], ['んで', 'ぬ', '연결'],
    ['んだら', 'む', '가정'], ['んだら', 'ぶ', '가정'], ['んだら', 'ぬ', '가정'],
    ['いた', 'く', '과거'], ['いて', 'く', '연결'], ['いたら', 'く', '가정'],
    ['いだ', 'ぐ', '과거'], ['いで', 'ぐ', '연결'], ['いだら', 'ぐ', '가정'],
    ['した', 'す', '과거'], ['して', 'す', '연결'], ['したら', 'す', '가정'],
    ['たら', 'る', '가정'], ['たり', 'る', '열거'],
    ['た', 'る', '과거'], ['て', 'る', '연결']
  ];
  for (let i = 0; i < TE_TA_RULES.length; i++) RULES.push(TE_TA_RULES[i]);

  // 9. Passive / Potential / Causative
  RULES.push(['させられる', 'る', '사역수동']);
  RULES.push(['られる', 'る', '가능·수동']);
  RULES.push(['させる', 'る', '사역']);
  RULES.push(['れる', 'る', '가능·수동']);
  addSuffixRules(RULES, 'れる', GODAN_A_TO_U, '수동');
  addSuffixRules(RULES, 'せる', GODAN_A_TO_U, '사역');
  addSuffixRules(RULES, 'る', GODAN_E_TO_U, '가능');

  // 10. Volitional & ば-conditional
  RULES.push(['よう', 'る', '의지']);
  RULES.push(['れば', 'る', '가정']);
  addSuffixRules(RULES, 'う', GODAN_O_TO_U, '의지');
  addSuffixRules(RULES, 'ば', GODAN_E_TO_U, '가정');

  const KANJI_NOUN_SURU_RE = /^([\u4E00-\u9FFF\u3400-\u4DBF々]{2,})する$/;
  const POLITE_PREFIX_RE = /^[おご]([\u4E00-\u9FFF\u3400-\u4DBF々]{2,})$/;

  function deinflect(word) {
    if (typeof word !== 'string') return [];
    const clean = word.trim();
    if (clean.length < 2 || clean.length > 20) return [];

    const out = [];
    const seen = new Set([clean]);
    const queue = [{ text: clean, reason: '', depth: 0 }];

    const pushOut = (cand, reason) => {
      if (!cand || cand.length === 0) return;
      if (!seen.has(cand)) {
        seen.add(cand);
        out.push({ base: cand, reason: reason || '' });
        if (cand.length <= 16) {
          // Also add noun stem when deinflecting Xする (e.g. 連絡した -> 連絡する -> 連絡)
          const sm = KANJI_NOUN_SURU_RE.exec(cand);
          if (sm && sm[1] && !seen.has(sm[1])) {
            seen.add(sm[1]);
            out.push({ base: sm[1], reason: reason ? reason + '·명사형' : '명사형' });
          }
        }
      }
    };

    const enqueue = (cand, reason, depth) => {
      if (!cand || seen.has(cand) || depth > 4) return;
      pushOut(cand, reason);
      queue.push({ text: cand, reason, depth });
    };

    let head = 0;
    while (head < queue.length && out.length < 48) {
      const cur = queue[head++];
      if (cur.depth >= 4) continue;
      const t = cur.text;
      const nextDepth = cur.depth + 1;

      for (let i = 0; i < EXACT_IRREGULARS.length; i++) {
        const [from, to, reason] = EXACT_IRREGULARS[i];
        if (t === from) {
          enqueue(to, cur.reason || reason, nextDepth);
        }
      }

      for (let i = 0; i < RULES.length; i++) {
        const [from, to, reason] = RULES[i];
        if (t.length <= from.length) continue;
        if (!t.endsWith(from)) continue;
        const cand = t.slice(0, t.length - from.length) + to;
        enqueue(cand, cur.reason || reason, nextDepth);
      }
    }

    const pm = POLITE_PREFIX_RE.exec(clean);
    if (pm && pm[1]) {
      pushOut(pm[1], '접두어');
    }

    return out;
  }

  StudySub.JaDeinflect = { deinflect };
})(typeof globalThis !== 'undefined' ? globalThis : self);
