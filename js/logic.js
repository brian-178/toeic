// 題目索引、統計、弱點分析與每日計畫（不碰畫面）。
(function () {
  const B = window.BANK;
  const SKILL = { listening: '聽力', reading: '閱讀', grammar: '文法', vocab: '單字' };
  const TAG = {
    p1: ['照片描述', 'listening'], p2: ['應答問題', 'listening'], p3: ['簡短對話', 'listening'], p4: ['簡短獨白', 'listening'],
    tense: ['時態與動詞', 'grammar'], pos: ['詞性', 'grammar'], prep: ['介系詞', 'grammar'], clause: ['連接詞與關係詞', 'grammar'],
    vocab: ['搭配詞', 'vocab'], word: ['每日單字', 'vocab'], read: ['文章理解', 'reading'],
  };
  const PART = { 1: '照片描述', 2: '應答問題', 3: '簡短對話', 4: '簡短獨白', 5: '句子填空', 6: '段落填空', 7: '閱讀理解' };

  const Q = {}; // 題號 → { u 題組, q 題目, i 第幾題 }
  const U = {};
  const add = (u, day) => { U[u.id] = u; u.day = day; u.q.forEach((q, i) => { Q[q.id] = { u, q, i }; }); };
  B.days.forEach((d) => d.units.forEach((u) => add(u, d.day)));
  B.pool.forEach((u) => add(u, 0));

  // 每日單字測驗：例句挖空，搭配中文提示。選項固定，不隨重新整理改變。
  const seed = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
  const W = {};
  B.days.forEach((d) => {
    const seen = B.days.filter((x) => x.day <= d.day).flatMap((x) => x.vocab);
    d.vocab.forEach((v) => {
      const [w, ipa, pos, zh, col, ex, exz] = v;
      const slug = w.replace(/\W+/g, '-');
      const id = 'w:' + slug;
      const same = seen.filter((x) => x[0] !== w && x[2] === pos);
      const rest = seen.filter((x) => x[0] !== w && x[2] !== pos);
      const by = (list) => list.slice().sort((a, b) => seed(w + a[0]) - seed(w + b[0]));
      const opts = [v, ...[...by(same), ...by(rest)].slice(0, 3)].sort((a, b) => seed(a[0] + '|' + w) - seed(b[0] + '|' + w));
      const u = {
        id, part: 5, day: d.day, word: true,
        q: [{
          id, tag: 'word', s: ex.replace(new RegExp('\\b' + w + '\\b'), '___'), sz: exz, hint: `${zh}（${pos}）`,
          o: opts.map((x) => x[0]), a: opts.indexOf(v),
          ex: opts.map((x) => `${x[2]} ${x[3]}${x === v ? '，符合句意，正確。' : '，與中文提示不符。'}`),
          pt: `常用搭配：${col.map((c) => `${c[0]}（${c[1]}）`).join('、')}。`,
          tip: '記單字時連同搭配詞一起記，Part 5 常直接考固定搭配。',
        }],
      };
      W[slug] = { w, ipa, pos, zh, col, ex, exz, slug, day: d.day, qid: id };
      U[id] = u; Q[id] = { u, q: u.q[0], i: 0 };
    });
  });

  const known = (id) => Boolean(Q[id]);
  const skillOf = (qid) => TAG[Q[qid].q.tag][1];

  // ---- 統計：只計「第一次作答」，避免重做熟題讓正確率虛高 ----
  const first = () => Store.s.att.filter((a) => a.f && known(a.q));
  const tally = (list) => { const n = list.length; const ok = list.reduce((x, a) => x + a.ok, 0); return { n, ok, p: n ? ok / n : null }; };
  const bySkill = () => Object.keys(SKILL).map((k) => ({ k, name: SKILL[k], ...tally(first().filter((a) => skillOf(a.q) === k)) }));
  const byTag = () => Object.keys(TAG).map((k) => ({ k, name: TAG[k][0], skill: TAG[k][1], ...tally(first().filter((a) => Q[a.q].q.tag === k)) }));
  const dkey = (t) => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  function trend(skill) {
    const g = {};
    first().filter((a) => skillOf(a.q) === skill).forEach((a) => (g[dkey(a.t)] ||= []).push(a));
    return Object.keys(g).sort().map((d) => ({ d, ...tally(g[d]) }));
  }
  function streak() {
    const days = new Set(Store.s.att.map((a) => dkey(a.t)));
    let n = 0; const d = new Date();
    if (!days.has(dkey(d))) d.setDate(d.getDate() - 1);
    while (days.has(dkey(d))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }

  // ---- 弱點：看各項目最近 12 題，題數少時往 65% 靠攏，避免一題定生死 ----
  function weakness() {
    return Object.keys(TAG).filter((k) => k !== 'word').map((k) => {
      const r = first().filter((a) => Q[a.q].q.tag === k).slice(-12);
      const ok = r.reduce((x, a) => x + a.ok, 0);
      return { k, name: TAG[k][0], n: r.length, p: r.length ? ok / r.length : null, score: (ok + 0.65 * 2) / (r.length + 2) };
    }).sort((a, b) => a.score - b.score || b.n - a.n);
  }

  // 由弱到強挑加強題：最弱項目最多 3 題、其他各最多 2 題，合計約 5 題。
  function makeBoost() {
    const seen = new Set(Store.s.att.map((a) => a.q));
    const units = []; const tags = []; let n = 0;
    const fresh = (tag) => B.pool.filter((u) => u.q.some((q) => q.tag === tag) && !units.includes(u.id) && !u.q.some((q) => seen.has(q.id)));
    weakness().forEach((w, i) => {
      let left = i === 0 ? 3 : 2;
      for (const u of fresh(w.k)) {
        const size = u.q.length;
        if (n >= 5 || left <= 0) break;
        if (size > 1 && n + size > 6) continue;
        units.push(u.id); n += size; left -= size;
        if (!tags.includes(w.k)) tags.push(w.k);
      }
    });
    // 新題用完後，改用還沒掌握的錯題
    if (n < 5) for (const id of openWrong()) {
      const u = Q[id].u;
      if (n >= 5) break;
      if (u.word || units.includes(u.id) || u.q.length > 1) continue;
      units.push(u.id); n++;
      if (!tags.includes(Q[id].q.tag)) tags.push(Q[id].q.tag);
    }
    return { units, tags };
  }

  const openWrong = () => Object.entries(Store.s.wrong).filter(([id, w]) => known(id) && !w.done).sort((a, b) => a[1].streak - b[1].streak || a[1].t - b[1].t).map(([id]) => id);
  // 每日複習只排「不是今天才答錯」的題目，隔天再做才有複習效果
  const dueWrong = () => openWrong().filter((id) => dkey(Store.s.wrong[id].t) !== dkey(Date.now()));

  // ---- 每日步驟 ----
  const MIN = { 1: 0.5, 2: 0.5, 3: 0.85, 4: 0.85, 5: 0.75, 6: 1.2, 7: 1.4 };
  const minutes = (units) => units.reduce((m, u) => m + u.q.length * MIN[u.part], 0);
  const avail = B.days.map((d) => d.day);
  const dayInfo = (n) => B.days.find((d) => d.day === n);
  function steps(n) {
    const d = dayInfo(n);
    const part = (...p) => d.units.filter((u) => p.includes(u.part));
    const mk = (k, name, units, note) => ({ k, name, units, note, min: Math.round(minutes(units)), n: units.reduce((x, u) => x + u.q.length, 0) });
    const vocab = { k: 'vocab', name: '單字', units: d.vocab.map((v) => U['w:' + v[0].replace(/\W+/g, '-')]), min: 5, n: 10, note: '10 個單字卡，再做 10 題填空' };
    if (d.test) {
      const t = mk('test', '測驗', d.units, '交卷後才看解析，音檔只播放一次');
      return [{ ...t, min: t.min + 5 }, vocab];
    }
    const st = Store.s.days[n] || {};
    const boost = st.boost ? st.boost.units.map((id) => U[id]).filter(Boolean) : null;
    return [
      vocab,
      mk('listen', '聽力', part(1, 2, 3, 4), '照片、應答與短文'),
      mk('grammar', '文法', part(5), '句子填空'),
      mk('read', '閱讀', part(6, 7), part(7).length ? '先看題目，再找線索' : '段落填空，注意前後文'),
      boost ? { ...mk('boost', '弱點加強', boost), min: 4, note: '依你的作答表現挑題：' + st.boost.tags.map((t) => TAG[t][0]).join('、') } : { k: 'boost', name: '弱點加強', units: null, min: 4, n: 5, note: '開始時依你的作答表現挑題' },
      { k: 'review', name: '錯題複習', units: st.review ? st.review.map((id) => ({ ...Q[id].u, only: id })) : null, min: 3, n: st.review ? st.review.length : Math.min(5, dueWrong().length), note: '最多 5 題之前答錯的題目' },
    ];
  }
  const dayDone = (n) => Boolean(Store.s.days[n] && Store.s.days[n].done);
  const current = () => avail.find((n) => !dayDone(n)) || avail[avail.length - 1];

  // ---- 記錄作答 ----
  function record(qid, c, sec, mode) {
    const s = Store.s; const q = Q[qid].q; const ok = c === q.a ? 1 : 0;
    const f = s.att.some((a) => a.q === qid) ? 0 : 1;
    s.att.push({ t: Date.now(), q: qid, c, ok, s: Math.min(300, Math.round(sec)), m: mode, f });
    const w = s.wrong[qid];
    if (!ok) s.wrong[qid] = { n: (w ? w.n : 0) + 1, t: Date.now(), streak: 0, done: 0 };
    else if (w) { w.streak++; w.t = Date.now(); }
    return ok;
  }

  window.Logic = { B, Q, U, W, SKILL, TAG, PART, known, skillOf, first, tally, bySkill, byTag, trend, streak, weakness, makeBoost, openWrong, dueWrong, steps, avail, dayInfo, dayDone, current, record, dkey };
})();
