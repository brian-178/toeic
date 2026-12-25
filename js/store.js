// 學習紀錄：全部存在這台裝置的瀏覽器（localStorage）。
(function () {
  const KEY = 'toeic30.v1';
  const blank = () => ({
    v: 1,
    created: Date.now(),
    att: [],      // 作答紀錄 { t 時間, q 題號, c 選項, ok, s 秒數, m 模式, f 是否第一次作答 }
    wrong: {},    // 錯題本 { [題號]: { n 錯誤次數, t 最近一次, streak 連續答對, done 已掌握 } }
    days: {},     // 每日進度 { [天]: { ans: { 步驟: { 題號: 選項 } }, steps: { 步驟: 完成時間 }, sec, boost, done } }
    set: { rate: 1, auto: true, theme: 'auto' },
    backup: 0,
  });

  let ok = true;
  let state = blank();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) state = clean(JSON.parse(raw));
    localStorage.setItem(KEY + '.t', '1');
    localStorage.removeItem(KEY + '.t');
  } catch (e) { ok = false; }

  // 匯入的檔案可能被改過，只留下認得的欄位與型別。
  function clean(d) {
    if (!d || typeof d !== 'object' || d.v !== 1) throw new Error('格式不符');
    const s = blank();
    const num = (x, def = 0) => (Number.isFinite(x) ? x : def);
    const id = (x) => typeof x === 'string' && /^[\w:.\-]{1,60}$/.test(x);
    s.created = num(d.created, s.created);
    s.backup = num(d.backup);
    s.att = (Array.isArray(d.att) ? d.att : []).filter((a) => a && id(a.q))
      .map((a) => ({ t: num(a.t), q: a.q, c: num(a.c), ok: a.ok ? 1 : 0, s: num(a.s), m: ['d', 'a', 'w'].includes(a.m) ? a.m : 'd', f: a.f ? 1 : 0 }));
    for (const [k, w] of Object.entries(d.wrong || {})) {
      if (id(k) && w) s.wrong[k] = { n: num(w.n, 1), t: num(w.t), streak: num(w.streak), done: w.done ? 1 : 0 };
    }
    for (const [k, x] of Object.entries(d.days || {})) {
      const n = Number(k);
      if (!(n >= 1 && n <= 30) || !x) continue;
      const day = { ans: {}, steps: {}, sec: num(x.sec), done: num(x.done) };
      for (const [step, a] of Object.entries(x.ans || {})) {
        if (!id(step) || !a) continue;
        day.ans[step] = {};
        for (const [q, c] of Object.entries(a)) if (id(q)) day.ans[step][q] = num(c);
      }
      for (const [step, t] of Object.entries(x.steps || {})) if (id(step)) day.steps[step] = num(t);
      if (x.boost && Array.isArray(x.boost.units)) {
        day.boost = { units: x.boost.units.filter(id), tags: (x.boost.tags || []).filter(id) };
      }
      if (Array.isArray(x.review)) day.review = x.review.filter(id);
      s.days[n] = day;
    }
    const set = d.set || {};
    s.set.rate = [0.8, 0.9, 1, 1.15].includes(set.rate) ? set.rate : 1;
    s.set.auto = set.auto !== false;
    s.set.theme = ['auto', 'light', 'dark'].includes(set.theme) ? set.theme : 'auto';
    return s;
  }

  window.Store = {
    get ok() { return ok; },
    get s() { return state; },
    save() {
      try { localStorage.setItem(KEY, JSON.stringify(state)); ok = true; } catch (e) { ok = false; }
      return ok;
    },
    day(n) {
      if (!state.days[n]) state.days[n] = { ans: {}, steps: {}, sec: 0, done: 0 };
      return state.days[n];
    },
    export() { state.backup = Date.now(); this.save(); return JSON.stringify(state); },
    import(text) { state = clean(JSON.parse(text)); return this.save(); },
    reset() { state = blank(); this.save(); },
  };
})();
