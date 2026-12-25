// 畫面與互動
(function () {
  const L = window.Logic, C = window.Charts, main = document.getElementById('main');
  const LET = ['A', 'B', 'C', 'D'];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const svg = (d) => `<svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const I = {
    home: svg('<path d="M9 11l2.5 2.5L20 5"/><path d="M20 12v6a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h9"/>'),
    wrong: svg('<path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M10 9l5 5M15 9l-5 5"/>'),
    words: svg('<path d="M4 18L8.5 6 13 18M5.6 14h5.8"/><path d="M20 11v7M20 14.5a2.7 3 0 1 1-5.4 0 2.7 3 0 0 1 5.4 0z"/>'),
    stats: svg('<path d="M4 4v16h16"/><path d="M8 15l3.5-4 3 2.5L20 7"/>'),
    more: svg('<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>'),
    close: svg('<path d="M6 6l12 12M18 6L6 18"/>'),
    play: svg('<path d="M8 5v14l11-7z"/>'), pause: svg('<path d="M7 5h4v14H7zM13 5h4v14h-4z"/>'),
  };
  const NAV = [['home', '今日'], ['wrong', '錯題本'], ['words', '單字'], ['stats', '分析'], ['more', '更多']];
  const S = () => Store.s;
  const pref = { get(k) { try { return localStorage.getItem('toeic30.' + k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem('toeic30.' + k, v); } catch (e) { /* 無法儲存時略過 */ } } };

  // ================= 音檔 =================
  const au = new Audio(); au.preload = 'auto';
  let auKey = '', auDone = null;
  function play(file, onEnd) {
    auDone = onEnd || null;
    if (auKey !== file) { auKey = file; au.src = 'audio/' + file; }
    au.playbackRate = S().set.rate;
    const p = au.play();
    if (p) p.catch((e) => { if (e.name !== 'AbortError') paintPlayer(e.name === 'NotAllowedError' ? '' : '音檔載入失敗，請檢查網路後再試一次'); });
  }
  const stop = () => { au.pause(); auDone = null; };
  function paintPlayer(msg) {
    const el = main.querySelector('.player'); if (!el) return;
    const on = !au.paused && !au.ended && auKey === el.dataset.file;
    const b = el.querySelector('.play');
    b.innerHTML = on ? I.pause : I.play;
    b.setAttribute('aria-label', on ? '暫停' : '播放音檔');
    if (el.dataset.once) b.disabled = on || Boolean(run && run.played[el.dataset.file]);
    el.querySelector('i').style.width = (auKey === el.dataset.file && au.duration ? (au.currentTime / au.duration) * 100 : 0) + '%';
    if (msg !== undefined) el.querySelector('.msg').textContent = msg;
  }
  au.addEventListener('playing', () => paintPlayer(''));
  ['pause', 'timeupdate'].forEach((e) => au.addEventListener(e, () => paintPlayer()));
  au.addEventListener('ended', () => { if (run && run.test) { run.played[auKey] = 1; } paintPlayer(run && run.test ? '已播放完畢' : undefined); if (auDone) auDone(); });
  const player = (file, once) => `<div class="player" data-file="${file}" ${once ? 'data-once="1"' : ''}>
    <button class="play" data-act="play" aria-label="播放音檔">${I.play}</button>
    <div style="flex:1;min-width:0"><div class="meter"><i style="width:0"></i></div><span class="small mute msg" role="status">${once ? '測驗模式：只播放一次' : ''}</span></div>
    ${once ? '' : `<button class="btn sm" data-act="rate" aria-label="播放速度">${S().set.rate}×</button>`}</div>`;

  // ================= 題目呈現 =================
  const fillGap = (t) => esc(t).replace(/___(\d)___/g, '<span class="gap">$1</span>').replace('___', '<span class="gap">&nbsp;</span>');
  const table = (rows) => `<div class="scroll"><table><thead><tr>${rows[0].map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const docHTML = (d) => `<article class="doc en" lang="en"><span class="type" style="font-family:var(--ui)">${esc(d.type)}</span>
    ${d.title ? `<h2>${esc(d.title)}</h2>` : ''}
    ${d.head ? `<dl class="mailhead">${d.head.map(([k, v]) => `<dt>${esc(k)}:</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : ''}
    ${d.table ? table(d.table) : ''}
    ${d.chat ? `<div class="chat">${d.chat.map(([n, t, m]) => `<p><b>${esc(n)}</b> <span class="mute small">${esc(t)}</span><br>${esc(m)}</p>`).join('')}</div>` : ''}
    ${(d.body || []).map((p) => `<p>${fillGap(p)}</p>`).join('')}</article>`;

  function material(u, test) {
    const file = u.id + '.mp3';
    if (u.part === 1) { const p = L.B.photos[u.img]; return `<img class="photo" src="images/${u.img}.jpg" width="${p.w}" height="${p.h}" alt="照片題圖片，請聽音檔選出最符合的描述">${player(file, test)}`; }
    if (u.part === 2) return player(file, test);
    if (u.part === 3 || u.part === 4) return `${player(file, test)}${u.gfx ? `<div class="doc en" lang="en"><h2>${esc(u.gfx.title)}</h2>${table(u.gfx.rows)}</div>` : ''}`;
    if (u.part >= 6) return u.docs.map(docHTML).join('');
    return '';
  }
  function transcript(u) {
    if (u.part === 2) return `<div class="lines"><div><p class="en" lang="en">${esc(u.say)}</p><p class="mute">${esc(u.sayz)}</p></div></div>`;
    if (u.part === 3 || u.part === 4) {
      const third = u.voices && u.voices.X, f = third && third[1] === 'f'; // 三人對話：X 是第三位，依聲音性別標示
      const nm = u.names || { W: third && f ? '女 1' : '女', M: third && !f ? '男 1' : '男', X: f ? '女 2' : '男 2' };
      return `<details open><summary>逐字稿與中文翻譯</summary><div class="lines">${u.lines.map(([w, t, z]) => `<div>${u.part === 3 ? `<span class="who">${nm[w]}</span>` : ''}<p class="en" lang="en">${esc(t)}</p><p class="mute">${esc(z)}</p></div>`).join('')}</div></details>`;
    }
    if (u.part >= 6) return `<details><summary>文章中文翻譯</summary><div class="lines">${u.zh.map((d) => `<div class="tight">${d.map((p) => `<p>${esc(p)}</p>`).join('')}</div>`).join('<hr>')}</div></details>`;
    return '';
  }
  function stem(u, q, i) {
    if (u.part === 1) return '<p class="stem">聽四個敘述，選出最符合照片的一項。</p>';
    if (u.part === 2) return '<p class="stem">聽問題與三個回應，選出最適當的回答。</p>';
    if (u.part === 5) return `${q.hint ? `<p class="mute">提示：${esc(q.hint)}</p>` : ''}<p class="en" lang="en">${fillGap(q.s)}</p>`;
    if (u.part === 6) return `<p class="stem">空格 ${i + 1}</p>`;
    return `<p class="en stem" lang="en">${esc(q.q)}</p>`;
  }
  function options(u, q, sel) {
    const letters = u.part <= 2;
    return `<div class="opts ${letters ? 'letters' : ''} ${q.o.length === 3 ? 'three' : ''}" role="radiogroup" aria-label="選項">${q.o.map((o, i) => `
      <button class="opt" role="radio" aria-checked="${sel === i}" data-act="pick" data-q="${q.id}" data-c="${i}" ${letters ? `aria-label="選項 ${LET[i]}"` : ''}>
        <span class="bub ${sel === i ? 'fill' : ''}" aria-hidden="${!letters}">${LET[i]}</span>${letters ? '' : `<span class="en" lang="en">${esc(o)}</span>`}</button>`).join('')}</div>`;
  }
  function explain(u, q, c) {
    const ok = c === q.a;
    const wrong = S().wrong[q.id];
    return `<div class="tight"><p class="verdict ${ok ? 'good' : 'bad'}" role="status">${ok ? '答對了' : c === undefined || c < 0 ? `未作答，正確答案是 ${LET[q.a]}` : `答錯了，正確答案是 ${LET[q.a]}`}</p>
      ${q.qz ? `<p class="mute">題目：${esc(q.qz)}</p>` : ''}${q.sz ? `<p class="mute">句意：${esc(q.sz)}</p>` : ''}
      <ul class="exlist">${q.o.map((o, i) => `<li class="${i === q.a ? 'good' : i === c ? 'bad' : ''}"><span class="bub ${i === q.a ? 'good' : i === c ? 'bad' : ''}">${LET[i]}</span>
        <div>${i === q.a ? '<span class="tag">正確答案</span>' : i === c ? '<span class="tag">你的答案</span>' : ''}<p class="en" lang="en">${esc(o)}</p>${q.oz ? `<p class="mute">${esc(q.oz[i])}</p>` : ''}<p>${esc(q.ex[i])}</p></div></li>`).join('')}</ul>
      <dl class="points card"><div><dt>觀念</dt><dd>${esc(q.pt)}</dd></div><div><dt>解題技巧</dt><dd>${esc(q.tip)}</dd></div></dl>
      ${wrong ? `<div><button class="btn sm" data-act="master" data-q="${q.id}">${wrong.done ? '移回未掌握' : '標記為已掌握'}</button></div>` : ''}</div>`;
  }

  // ================= 作答流程 =================
  let run = null;
  // items: [{ u, only }]；ans 為已對答案（測驗則為已選）的紀錄，會隨每日進度保存
  function start(o) {
    const items = o.units.map((u) => ({ u: L.U[u.id] || u, only: u.only || null }));
    run = { ...o, items, idx: 0, sel: {}, played: {}, t0: Date.now(), ans: o.ans || {} };
    if (o.test) { run.sel = { ...run.ans }; }
    const un = items.findIndex((it) => qs(it).some((q) => !(q.id in run.ans)));
    if (un === -1 && !o.test) return finish();
    run.idx = un === -1 ? items.length - 1 : un;
    document.body.classList.add('running');
    show(true);
  }
  const qs = (it) => it.u.q.filter((q) => !it.only || q.id === it.only);
  const graded = (it) => !run.test && qs(it).every((q) => q.id in run.ans);

  function show(fresh) {
    const it = run.items[run.idx], u = it.u, done = graded(it), list = qs(it);
    if (fresh) { stop(); run.t0 = Date.now(); }
    const all = list.every((q) => q.id in (done ? run.ans : run.sel));
    const last = run.idx === run.items.length - 1;
    main.innerHTML = `<div class="runbar"><button class="icon" data-act="quit" aria-label="離開，進度會保留">${I.close}</button>
        <div class="meter" role="progressbar" aria-valuemin="0" aria-valuemax="${run.items.length}" aria-valuenow="${run.idx}"><i style="width:${((run.idx + (done ? 1 : 0)) / run.items.length) * 100}%"></i></div>
        <span class="num small">${run.idx + 1} / ${run.items.length}</span></div>
      <div class="tight" style="gap:20px"><p class="mute small">${u.word ? '每日單字' : `Part ${u.part}　${L.PART[u.part]}`}${u.kind ? `　${esc(u.kind)}` : ''}</p>
      ${material(u, run.test)}
      ${done && u.part === 2 ? transcript(u) : ''}
      ${list.map((q) => `<section class="q">${stem(u, q, u.q.indexOf(q))}${done ? explain(u, q, run.ans[q.id]) : options(u, q, run.sel[q.id])}</section>`).join('')}
      ${done && u.part !== 2 ? transcript(u) : ''}</div>
      <div class="runfoot">${done ? `<button class="btn main wide" data-act="next">${last ? '完成' : '下一題'}</button>`
        : run.test ? `<div class="row" style="flex-wrap:nowrap">${run.idx ? '<button class="btn" data-act="prev">上一題</button>' : ''}<button class="btn main wide" data-act="${last ? 'submit' : 'next'}">${last ? '交卷' : '下一題'}</button></div>`
        : `<button class="btn main wide" data-act="grade" ${all ? '' : 'disabled'}>對答案</button>`}</div>`;
    if (fresh) {
      scrollTo(0, 0); main.focus({ preventScroll: true });
      const p = main.querySelector('.player');
      if (p && !done && S().set.auto && !(run.test && run.played[p.dataset.file])) play(p.dataset.file);
    }
    paintPlayer();
  }
  const persist = () => { if (run.day) { const d = Store.day(run.day); d.ans[run.k] = run.ans; } saved(); };
  function saved() { if (!Store.save()) banner(); }

  function pick(id, c) {
    if (!run) return;
    run.sel[id] = c;
    if (run.test) { run.ans[id] = c; persist(); }
    main.querySelectorAll(`[data-act="pick"][data-q="${id}"]`).forEach((b) => {
      const on = Number(b.dataset.c) === c;
      b.setAttribute('aria-checked', on); b.querySelector('.bub').classList.toggle('fill', on);
    });
    const g = main.querySelector('[data-act="grade"]');
    if (g) g.disabled = !qs(run.items[run.idx]).every((q) => q.id in run.sel);
  }
  function grade() {
    const it = run.items[run.idx], list = qs(it), sec = (Date.now() - run.t0) / 1000 / list.length;
    if (!list.every((q) => q.id in run.sel)) return;
    stop();
    list.forEach((q) => { run.ans[q.id] = run.sel[q.id]; L.record(q.id, run.sel[q.id], sec, run.mode); });
    persist(); show();
    const v = main.querySelector('.verdict'); if (v) v.closest('.q').scrollIntoView({ block: 'start' });
    scrollBy(0, -70);
  }
  function submit() {
    const all = run.items.flatMap(qs), miss = all.filter((q) => !(q.id in run.ans)).length;
    if (miss && !confirm(`還有 ${miss} 題沒有作答，未作答會算答錯。確定要交卷嗎？`)) return;
    const d = Store.day(run.day);
    const sec = Math.max(1, d.sec / all.length);
    all.forEach((q) => { if (!(q.id in run.ans)) run.ans[q.id] = -1; L.record(q.id, run.ans[q.id], sec, 'd'); });
    d.ans[run.k] = run.ans; d.steps[run.k] = Date.now(); checkDay(run.day); saved();
    const n = run.day; leave(); location.hash = `#/result/${n}`;
  }
  function finish() {
    const list = run.items.flatMap(qs), ok = list.filter((q) => run.ans[q.id] === q.a).length;
    let next = null;
    if (run.day) {
      Store.day(run.day).steps[run.k] = Store.day(run.day).steps[run.k] || Date.now();
      checkDay(run.day); saved();
      next = L.steps(run.day).find((s) => !Store.day(run.day).steps[s.k]);
    }
    const day = run.day, back = run.back, title = run.title;
    leave();
    main.innerHTML = `<div class="stack"><div class="tight"><h1>${esc(title)}完成</h1>
      <p>${list.length ? `答對 ${ok} / ${list.length} 題（${C.pct(ok / list.length)}）` : '目前沒有需要複習的錯題。'}</p>
      ${ok < list.length ? '<p class="mute">答錯的題目已加入錯題本。</p>' : ''}</div>
      ${day && !next ? `<p class="note"><b>第 ${day} 天全部完成。</b>今天學習了 ${Math.round(Store.day(day).sec / 60)} 分鐘。</p>` : ''}
      <div class="row">${next ? `<button class="btn main" data-act="step" data-day="${day}" data-k="${next.k}">下一步：${next.name}</button>` : ''}
      <a class="btn ${next ? '' : 'main'}" href="${back}" data-act="go">${day ? `回到第 ${day} 天` : '返回'}</a></div></div>`;
    scrollTo(0, 0);
  }
  function checkDay(n) { const d = Store.day(n); if (!d.done && L.steps(n).every((s) => d.steps[s.k])) d.done = Date.now(); }
  function leave() { stop(); run = null; flash = null; document.body.classList.remove('running'); }

  function startStep(n, k) {
    const d = Store.day(n);
    if (k === 'boost' && !d.boost) { d.boost = L.makeBoost(); saved(); }
    if (k === 'review' && !d.review) { d.review = L.dueWrong().slice(0, 5); saved(); }
    if (k === 'vocab' && !d.steps.cards) return startCards(n);
    const st = L.steps(n).find((s) => s.k === k);
    if (d.steps[k] && k === 'test') { location.hash = `#/result/${n}`; return; }
    if (d.steps[k] && !confirm(`「${st.name}」已經完成。要重新作答一次嗎？\n（之前的紀錄會保留，重做不列入正確率統計。）`)) return;
    if (d.steps[k]) { d.ans[k] = {}; }
    start({ title: st.name, units: st.units || [], mode: k === 'boost' ? 'a' : k === 'review' ? 'w' : 'd', test: k === 'test', day: n, k, back: `#/day/${n}`, ans: d.ans[k] });
  }

  // ================= 單字卡 =================
  let flash = null;
  function startCards(n) {
    stop();
    flash = { day: n, q: L.dayInfo(n).vocab.map((v) => v[0].replace(/\W+/g, '-')), total: 10, open: false };
    document.body.classList.add('running'); card(true);
  }
  function card(fresh) {
    const w = L.W[flash.q[0]], left = flash.q.length;
    main.innerHTML = `<div class="runbar"><button class="icon" data-act="quit" aria-label="離開">${I.close}</button><div class="meter"><i style="width:${((flash.total - left) / flash.total) * 100}%"></i></div><span class="num small">剩 ${left} 個</span></div>
      <div class="card flash"><p class="w" lang="en">${esc(w.w)}</p><p class="mute">${esc(w.ipa)}　${w.pos}</p>
      <button class="btn sm" data-act="say" data-f="w-${w.slug}.mp3">聽發音</button>
      ${flash.open ? `<p><b>${esc(w.zh)}</b></p><ul class="list" style="gap:4px">${w.col.map((c) => `<li><span class="en" lang="en">${esc(c[0])}</span>　<span class="mute">${esc(c[1])}</span></li>`).join('')}</ul>
      <div><p class="en" lang="en">${esc(w.ex)}</p><p class="mute">${esc(w.exz)}</p></div><button class="btn sm" data-act="say" data-f="w-${w.slug}-ex.mp3">聽例句</button>` : ''}</div>
      <div class="runfoot">${flash.open ? '<div class="row" style="flex-wrap:nowrap"><button class="btn wide" data-act="again">還不熟</button><button class="btn main wide" data-act="gotit">記住了</button></div>' : '<button class="btn main wide" data-act="flip">看意思</button>'}</div>`;
    if (fresh) { scrollTo(0, 0); if (S().set.auto) play(`w-${w.slug}.mp3`); }
  }
  function nextCard(ok) {
    const w = flash.q.shift(); if (!ok) flash.q.push(w);
    flash.open = false;
    if (flash.q.length) return card(true);
    const n = flash.day; flash = null;
    Store.day(n).steps.cards = Date.now(); saved(); startStep(n, 'vocab');
  }

  // ================= 頁面 =================
  const P = {};
  P.home = () => {
    const cur = L.current(); return dayView(cur, true);
  };
  P.day = (n) => (L.avail.includes(+n) ? dayView(+n, false) : P.home());
  function dayView(n, home) {
    const d = L.dayInfo(n), st = S().days[n] || { steps: {}, ans: {}, sec: 0 }, steps = L.steps(n);
    const next = steps.find((s) => !st.steps[s.k]); const total = steps.reduce((m, s) => m + s.min, 0);
    const ws = L.weakness().filter((w) => w.n >= 3 && w.p < 0.75).slice(0, 2);
    const allDone = L.avail.every(L.dayDone);
    return `<div class="stack">
      <header class="tight" style="gap:6px"><p class="mute">第 ${n} 天${L.streak() > 1 ? `　連續學習 ${L.streak()} 天` : ''}</p><h1>${esc(d.title)}</h1><p>${esc(d.focus)}</p></header>
      ${home && allDone ? '<p class="note">30 天全部完成了！到「分析」看看這段期間的變化，或到錯題本把還沒掌握的題目補起來。</p>' : ''}
      ${home ? installHint() : ''}
      <section class="tight"><div class="row between"><h2>${home && !allDone ? '今日任務' : '學習任務'}</h2><span class="mute small num">已學 ${Math.round(st.sec / 60)} 分，約需 ${total} 分</span></div>
        <ol class="steps">${steps.map((s, i) => {
          const done = st.steps[s.k]; const a = Object.keys(st.ans[s.k] || {}).length;
          return `<li><button class="step ${next === s ? 'next' : ''}" data-act="step" data-day="${n}" data-k="${s.k}"><span class="bub ${done ? 'fill' : ''}">${i + 1}</span>
            <span><b>${s.name}</b><span class="mute small">${done ? '已完成' : a ? `已作答 ${a} / ${s.n} 題` : esc(s.note)}</span></span><span class="mute small mins num">${s.n ? `${s.n} 題　` : ''}${s.min} 分</span></button></li>`;
        }).join('')}</ol>
        ${next ? `<button class="btn main wide" data-act="step" data-day="${n}" data-k="${next.k}">${Object.keys(st.steps).length || Object.keys(st.ans).length ? '繼續' : '開始'}：${next.name}</button>` : `<div class="row">${d.test ? `<a class="btn main" href="#/result/${n}">查看測驗結果</a>` : ''}${!home ? '<a class="btn" href="#/home">回到今日</a>' : ''}</div>`}</section>
      ${ws.length ? `<section class="note"><b>目前較弱：${ws.map((w) => `${w.name}（近期 ${C.pct(w.p)}）`).join('、')}</b><br>「弱點加強」會優先從這些項目挑題。</section>` : ''}
      <section class="tight"><div class="row between"><h2>30 天進度</h2><span class="mute small num">完成 ${L.avail.filter(L.dayDone).length} / 30 天</span></div>
        <div class="sheet">${L.B.roadmap.map(([t, test], i) => {
          const k = i + 1, open = L.avail.includes(k), done = L.dayDone(k), lab = `第 ${k} 天 ${t}${test ? '（測驗）' : ''}${done ? '，已完成' : open ? '' : '，製作中'}`;
          const b = `<span class="bub ${done ? 'fill' : ''}">${k}</span>`;
          return open ? `<a class="${k === n ? 'now' : ''}" href="#/day/${k}" aria-label="${lab}" data-tip="${lab}">${b}</a>` : `<span class="cell soon" tabindex="0" role="img" aria-label="${lab}" data-tip="${lab}">${b}</span>`;
        }).join('')}</div><p class="mute small">塗滿的圓圈是已完成的天數。第 1、10、20、30 天是階段測驗。</p></section></div>`;
  }
  function installHint() {
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (!ios || navigator.standalone || pref.get('hint')) return '';
    return '<section class="note"><b>把它變成 iPhone App</b><br>在 Safari 點「分享」，再選「加入主畫面」。建議安裝後再開始練習：主畫面版和 Safari 的學習紀錄是分開保存的。<div style="margin-top:10px"><button class="btn sm" data-act="hint">知道了</button></div></section>';
  }

  P.result = (n) => {
    const d = L.dayInfo(+n), st = S().days[n]; if (!d || !st || !st.steps.test) return P.home();
    const ans = st.ans.test || {}, list = d.units.flatMap((u) => u.q.map((q) => ({ u, q, ok: ans[q.id] === q.a ? 1 : 0 })));
    const rows = Object.keys(L.TAG).map((k) => ({ k, name: L.TAG[k][0], ...L.tally(list.filter((x) => x.q.tag === k)) })).filter((r) => r.n);
    const tot = L.tally(list), low = rows.slice().sort((a, b) => a.p - b.p || b.n - a.n).filter((r) => r.p < 0.75).slice(0, 3);
    const vocab = !st.steps.vocab;
    return `<div class="stack"><header class="tight" style="gap:6px"><p class="mute">第 ${n} 天　${esc(d.title)}</p><h1>答對 ${tot.ok} / ${tot.n} 題（${C.pct(tot.p)}）</h1>
      <p>${low.length ? `接下來優先加強：${low.map((r) => r.name).join('、')}。${+n < 30 ? '之後的「弱點加強」會依此挑題。' : '可以到錯題本重做這些題目。'}` : '各項表現都不錯，接下來維持每天的節奏即可。'}</p><p class="mute small">題數少，這個結果只用來安排練習重點，不能換算成官方多益分數。</p></header>
      <section class="tight"><h2>各題型表現</h2>${C.bars(rows)}</section>
      <div class="row">${vocab ? `<button class="btn main" data-act="step" data-day="${n}" data-k="vocab">下一步：單字</button>` : ''}<a class="btn" href="#/home">回到今日</a></div>
      <section class="tight"><h2>逐題解析</h2><p class="mute small">建議先看答錯的題目，再確認猜對的題目。</p><div>${list.map((x) => row(x.q.id, ans[x.q.id], x.ok)).join('')}</div></section></div>`;
  };
  // 沒有標題也沒有主旨的文章（例如信件）改用收件人辨識
  const docName = (d) => d.title || ((d.head || []).find(([k]) => k === 'Subject') || [])[1] || `${d.type}${d.head ? ` to ${d.head[0][1]}` : ''}`;
  function label(id) {
    const { u, q, i } = L.Q[id];
    if (u.word) return L.W[id.slice(2)].w;
    if (u.part <= 2) return `聽力題${u.day ? `（第 ${u.day} 天）` : '（加強）'}`;
    if (u.part === 5) return q.s.replace('___', '＿＿');
    if (u.part === 6) return `段落填空，空格 ${i + 1}：${docName(u.docs[0])}`;
    return q.q;
  }
  const row = (id, c, ok, extra) => `<a class="hist" href="#/q/${id}/${c}"><span class="bub ${ok ? 'good' : 'bad'}">${ok ? '✓' : '✗'}</span><span><span class="clip ${/^[A-Z]/i.test(label(id)) ? 'en' : ''}">${esc(label(id))}</span><span class="mute small">${L.TAG[L.Q[id].q.tag][0]}，${ok ? '答對' : c < 0 ? '未作答' : '答錯'}${extra || ''}</span></span></a>`;

  P.q = (id, c) => {
    if (!L.known(id)) return P.home();
    const { u, q, i } = L.Q[id];
    return `<div class="tight" style="gap:20px"><div><button class="btn sm" data-act="back">返回</button></div><p class="mute small">${u.word ? '每日單字' : `Part ${u.part}　${L.PART[u.part]}`}</p>${material(u)}${u.part === 2 ? transcript(u) : ''}
      <section class="q">${stem(u, q, i)}${explain(u, q, c === undefined || c === 'undefined' ? undefined : +c)}</section>${u.part !== 2 ? transcript(u) : ''}</div>`;
  };

  let wf = { skill: '', done: 0 };
  P.wrong = () => {
    const all = Object.entries(S().wrong).filter(([id]) => L.known(id));
    const list = all.filter(([id, w]) => Boolean(w.done) === Boolean(wf.done) && (!wf.skill || L.skillOf(id) === wf.skill)).sort((a, b) => b[1].t - a[1].t);
    const cnt = (d) => all.filter(([, w]) => Boolean(w.done) === d).length;
    return `<div class="stack"><header class="tight" style="gap:6px"><h1>錯題本</h1><p>答錯的題目會自動收進來。隔天再做一次，連續答對兩次就可以標記為已掌握。</p></header>
      <div class="tight"><div class="chips"><button class="chip" aria-pressed="${!wf.done}" data-act="wdone" data-v="0">未掌握 ${cnt(false)}</button><button class="chip" aria-pressed="${!!wf.done}" data-act="wdone" data-v="1">已掌握 ${cnt(true)}</button></div>
      <div class="chips"><button class="chip" aria-pressed="${!wf.skill}" data-act="wskill" data-v="">全部</button>${Object.entries(L.SKILL).map(([k, v]) => `<button class="chip" aria-pressed="${wf.skill === k}" data-act="wskill" data-v="${k}">${v}</button>`).join('')}</div></div>
      ${list.length ? `<button class="btn main" data-act="redo">重新作答${list.length > 10 ? '前 10 題' : `這 ${list.length} 題`}</button>
      <ul class="list">${list.map(([id, w]) => `<li class="card tight"><div><p class="${/^[A-Z]/i.test(label(id)) ? 'en' : ''}">${esc(label(id))}</p><p class="mute small">${L.TAG[L.Q[id].q.tag][0]}，答錯 ${w.n} 次${w.streak ? `，已連續答對 ${w.streak} 次` : ''}</p></div>
        <div class="row"><button class="btn sm" data-act="redo1" data-q="${id}">重新作答</button><a class="btn sm" href="#/q/${id}">看解析</a><button class="btn sm" data-act="master" data-q="${id}">${w.done ? '移回未掌握' : '標記為已掌握'}</button></div></li>`).join('')}</ul>`
      : `<p class="note">${all.length ? '這個分類目前沒有題目。' : '還沒有錯題。完成今日任務後，答錯的題目會出現在這裡。'}</p>`}</div>`;
  };
  function redo(ids) {
    start({ title: '錯題重做', units: ids.map((id) => ({ ...L.Q[id].u, only: id })), mode: 'w', back: '#/wrong' });
  }

  P.words = () => {
    const learned = L.avail.filter((n) => S().days[n] && S().days[n].steps.cards);
    if (!learned.length) return '<div class="stack"><h1>單字</h1><p class="note">完成每日單字卡之後，學過的單字會整理在這裡，可以隨時複習與播放發音。</p><div><a class="btn main" href="#/home">前往今日任務</a></div></div>';
    return `<div class="stack"><header class="tight" style="gap:6px"><h1>單字</h1><p>已學 ${learned.length * 10} 個單字。複習時會優先出現答錯過的字。</p></header><div><button class="btn main" data-act="wquiz">複習 10 個單字</button></div>
      ${learned.slice().reverse().map((n) => `<section><h2>第 ${n} 天　${esc(L.dayInfo(n).theme)}</h2><ul class="words">${L.dayInfo(n).vocab.map((v) => { const w = L.W[v[0].replace(/\W+/g, '-')]; return `<li><div><p class="en" lang="en"><b>${esc(w.w)}</b> <span class="mute small">${esc(w.ipa)}　${w.pos}</span></p><p>${esc(w.zh)}</p><p class="mute small">${w.col.map((c) => `${esc(c[0])} ${esc(c[1])}`).join('；')}</p></div><button class="btn sm" data-act="say" data-f="w-${w.slug}.mp3" aria-label="播放 ${esc(w.w)} 的發音">發音</button></li>`; }).join('')}</ul></section>`).join('')}</div>`;
  };
  function wordQuiz() {
    const ids = L.avail.filter((n) => S().days[n] && S().days[n].steps.cards).flatMap((n) => L.dayInfo(n).vocab.map((v) => 'w:' + v[0].replace(/\W+/g, '-')));
    const wt = (id) => { const w = S().wrong[id]; return (w && !w.done ? 0 : 1) + Math.random() * 0.9; };
    const pickd = ids.map((id) => [wt(id), id]).sort((a, b) => a[0] - b[0]).slice(0, 10).map((x) => L.U[x[1]]);
    start({ title: '單字複習', units: pickd, mode: 'w', back: '#/words' });
  }

  P.stats = () => {
    const f = L.first(), t = L.tally(f), sk = L.bySkill(), tags = L.byTag().filter((x) => x.n).sort((a, b) => a.p - b.p);
    if (!f.length) return '<div class="stack"><h1>分析</h1><p class="note">完成第一天的程度檢測後，這裡會顯示各項技能的正確率與學習趨勢。</p><div><a class="btn main" href="#/home">前往今日任務</a></div></div>';
    const sec = Object.values(S().days).reduce((x, d) => x + d.sec, 0), tr = Object.keys(L.SKILL).map((k) => [L.SKILL[k], L.trend(k)]).filter((x) => x[1].length);
    const dates = [...new Set(f.map((a) => L.dkey(a.t)))].sort();
    return `<div class="stack"><header class="tight" style="gap:6px"><h1>分析</h1><p class="mute small">只計算每題第一次作答的結果，重做不列入。</p></header>
      <div class="tiles"><div class="tile"><span class="mute small">整體正確率</span><b>${C.pct(t.p)}</b></div><div class="tile"><span class="mute small">已作答</span><b>${t.n} 題</b></div><div class="tile"><span class="mute small">完成天數</span><b>${L.avail.filter(L.dayDone).length} 天</b></div><div class="tile"><span class="mute small">累計學習</span><b>${sec < 6000 ? `${Math.round(sec / 60)} 分` : `${(sec / 3600).toFixed(1)} 小時`}</b></div></div>
      <section class="card tight"><h2>各項技能正確率</h2>${C.bars(sk, 0.75)}<p class="mute small">虛線：本題庫的練習目標 75%，不是官方分數換算。</p></section>
      ${testTable()}
      <section class="card tight"><h2>學習趨勢</h2><p class="mute small">每個學習日的正確率</p><div class="lines-grid">${tr.map(([n, p]) => C.line(n, p)).join('')}</div>
        <details><summary>以表格查看</summary><div class="scroll"><table class="num"><thead><tr><th>日期</th>${tr.map(([n]) => `<th>${n}</th>`).join('')}</tr></thead><tbody>${dates.map((d) => `<tr><td>${C.md(d)}</td>${tr.map(([, p]) => { const x = p.find((y) => y.d === d); return `<td>${x ? `${C.pct(x.p)}（${x.ok}/${x.n}）` : '–'}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></details></section>
      <section class="card tight"><h2>細項，由弱到強</h2>${C.bars(tags)}</section>
      <div><a class="btn" href="#/history">查看歷史作答紀錄</a></div></div>`;
  };
  // 階段測驗比較：同一份測驗以交卷當時的答案計算
  function testTable() {
    const done = L.avail.filter((n) => L.dayInfo(n).test && S().days[n] && S().days[n].steps.test && S().days[n].ans.test);
    if (done.length < 2) return '';
    const col = done.map((n) => { const ans = S().days[n].ans.test; return L.dayInfo(n).units.flatMap((u) => u.q.map((q) => ({ sk: L.TAG[q.tag][1], ok: ans[q.id] === q.a ? 1 : 0 }))); });
    const cell = (list) => { const t = L.tally(list); return `<td>${t.n ? `${C.pct(t.p)}<br><span class="mute small">${t.ok}/${t.n}</span>` : '–'}</td>`; };
    const line = (name, f) => `<tr><td>${name}</td>${col.map((c) => cell(c.filter(f))).join('')}</tr>`;
    return `<section class="card tight"><h2>階段測驗比較</h2><div class="scroll"><table class="num"><thead><tr><th>項目</th>${done.map((n) => `<th>第 ${n} 天</th>`).join('')}</tr></thead><tbody>${line('整體', () => true)}${Object.keys(L.SKILL).map((k) => line(L.SKILL[k], (x) => x.sk === k)).join('')}</tbody></table></div><p class="mute small">後面的測驗難度較高，而且題數不多，數字只適合看大方向。</p></section>`;
  }
  let hmax = 100;
  P.history = () => {
    const a = S().att.filter((x) => L.known(x.q)).reverse(), g = {};
    a.slice(0, hmax).forEach((x) => (g[L.dkey(x.t)] ||= []).push(x));
    const M = { d: '', a: '，弱點加強', w: '，複習' };
    return `<div class="stack"><div class="tight"><div><a class="btn sm" href="#/stats">返回分析</a></div><h1>歷史作答紀錄</h1></div>${a.length ? Object.keys(g).map((d) => `<section><h2>${C.md(d)}</h2>${g[d].map((x) => row(x.q, x.c, x.ok, `${M[x.m]}，${x.s} 秒`)).join('')}</section>`).join('') : '<p class="note">還沒有作答紀錄。</p>'}
      ${a.length > hmax ? '<button class="btn" data-act="hmore">顯示更早的紀錄</button>' : ''}</div>`;
  };

  P.more = () => {
    const s = S().set, sel = (k, o) => `<select data-set="${k}" id="set-${k}">${o.map(([v, n]) => `<option value="${v}" ${String(s[k]) === String(v) ? 'selected' : ''}>${n}</option>`).join('')}</select>`;
    const web = location.protocol.startsWith('http') && window.isSecureContext && 'caches' in window;
    return `<div class="stack"><h1>更多</h1>
      <section><h2>設定</h2><div class="setting"><label for="set-rate">播放速度</label>${sel('rate', [[0.8, '0.8×'], [0.9, '0.9×'], [1, '1×（正常）'], [1.15, '1.15×']])}</div>
        <div class="setting"><label for="set-auto">自動播放聽力音檔</label>${sel('auto', [[true, '開啟'], [false, '關閉']])}</div><div class="setting"><label for="set-theme">外觀</label>${sel('theme', [['auto', '跟隨系統'], ['light', '淺色'], ['dark', '深色']])}</div></section>
      <section class="tight"><h2>學習紀錄備份</h2><p>紀錄只存在這台裝置的瀏覽器裡。清除網站資料、換手機或換瀏覽器前，請先匯出備份。</p><p class="mute small">${S().backup ? `上次備份：${new Date(S().backup).toLocaleDateString('zh-TW')}` : '尚未備份過'}</p>
        <div class="row"><button class="btn main" data-act="export">匯出備份</button><button class="btn" data-act="import">匯入備份</button><input type="file" id="file" accept=".json,application/json" hidden></div><p id="iomsg" role="status"></p></section>
      <section class="tight"><h2>離線使用</h2>${web ? `<p>一次下載所有音檔與照片，之後沒有網路也能練習。</p><div><button class="btn" data-act="offline">下載離線內容</button></div><p id="offmsg" role="status"></p>` : location.protocol.startsWith('http') ? '<p>目前是試用網址（不是 HTTPS），需要保持連線。放到正式網址後才能下載離線內容。</p>' : '<p>你正在直接開啟本機檔案，內容本來就能離線使用。</p>'}</section>
      <section class="tight"><h2>在 iPhone 或 iPad 當成 App 使用</h2><ol style="padding-left:22px"><li>用 Safari 開啟這個網址。</li><li>點「分享」，再選「加入主畫面」。</li><li>從主畫面的圖示開啟，就會全螢幕執行。</li></ol><p class="mute small">主畫面版與 Safari 的紀錄分開保存。如果已在 Safari 練習過，請先匯出備份，再到主畫面版匯入。</p></section>
      <section class="tight"><h2>關於</h2><p>題目皆為依多益題型原創的練習題，與 ETS 無關，也未經其認可。TOEIC 是 ETS 的註冊商標。語音由 Kokoro 開源語音模型產生。</p>
        <details><summary>照片來源與授權</summary><ul class="credits">${Object.values(L.B.photos).map((p) => `<li><a href="${esc(p.source)}" target="_blank" rel="noopener">${esc(p.title)}</a>，${esc(p.author)}，${esc(p.license)}（已縮小尺寸）</li>`).join('')}</ul></details></section>
      <section class="tight"><h2>重新開始</h2><p>清除這台裝置上的所有學習紀錄，無法復原。</p><div><button class="btn" data-act="reset">清除所有紀錄</button></div></section></div>`;
  };
  async function exportData() {
    const name = `toeic-backup-${L.dkey(Date.now())}.json`, file = new File([Store.export()], name, { type: 'application/json' });
    const touch = matchMedia('(pointer: coarse)').matches;
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = name; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    document.getElementById('iomsg').textContent = `已匯出 ${name}`;
  }
  async function offline(btn) {
    const m = document.getElementById('offmsg'); btn.disabled = true;
    try {
      const src = await (await fetch('data/assets.js')).text();
      const assets = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
      const media = Object.entries(assets.media).map(([f, k]) => `${f}?v=${k}`);
      const c = await caches.open('toeic-media'); let n = 0, bad = 0;
      const q = media.slice();
      await Promise.all(Array.from({ length: 6 }, async () => {
        while (q.length) {
          const u = new URL(q.shift(), location.href).href;
          try { if (!(await c.match(u))) await c.add(u); } catch (e) { bad++; }
          m.textContent = `下載中 ${++n} / ${media.length}`;
        }
      }));
      m.textContent = bad ? `有 ${bad} 個檔案下載失敗，請再按一次重試。` : '下載完成，現在可以離線使用。';
    } catch (e) { m.textContent = '下載失敗，請確認網路連線後再試一次。'; }
    btn.disabled = false;
  }

  // ================= 路由與事件 =================
  function banner() {
    if (Store.ok || document.getElementById('nosave')) return;
    main.insertAdjacentHTML('afterbegin', '<p class="warn" id="nosave" style="margin-bottom:20px">無法儲存學習紀錄。請確認不是在私密瀏覽模式，且裝置還有儲存空間。</p>');
  }
  function route(keep) {
    if (run || flash) leave();
    stop();
    const [p, ...arg] = (location.hash.replace(/^#\//, '') || 'home').split('/').map(decodeURIComponent);
    const y = scrollY;
    main.innerHTML = (Object.hasOwn(P, p) ? P[p] : P.home)(...arg);
    const tab = { day: 'home', result: 'home', history: 'stats', q: '' }[p] ?? p;
    document.getElementById('nav').innerHTML = NAV.map(([k, n]) => `<a href="#/${k}" ${k === tab ? 'aria-current="page"' : ''}>${I[k]}<span>${n}</span></a>`).join('');
    if (keep === true) scrollTo(0, y); else { scrollTo(0, 0); main.focus({ preventScroll: true }); }
    banner(); paintPlayer();
  }
  const go = (h) => { if (location.hash === h) route(); else location.hash = h; };

  const A = {
    step: (b) => startStep(+b.dataset.day, b.dataset.k),
    pick: (b) => pick(b.dataset.q, +b.dataset.c),
    grade, submit,
    next: () => { if (run.idx < run.items.length - 1) { run.idx++; show(true); } else finish(); },
    prev: () => { run.idx--; show(true); },
    quit: () => { const h = run ? run.back : `#/day/${flash.day}`; leave(); go(h); },
    play: (b) => { const f = b.closest('.player').dataset.file; if (!au.paused && auKey === f) au.pause(); else play(f); },
    rate: (b) => { const r = [0.8, 0.9, 1, 1.15]; S().set.rate = r[(r.indexOf(S().set.rate) + 1) % r.length]; au.playbackRate = S().set.rate; b.textContent = S().set.rate + '×'; saved(); },
    say: (b) => { au.currentTime = 0; play(b.dataset.f); },
    flip: () => { flash.open = true; card(); },
    again: () => nextCard(false), gotit: () => nextCard(true),
    master: (b) => { const w = S().wrong[b.dataset.q]; w.done = w.done ? 0 : 1; saved(); if (run || location.hash.startsWith('#/q/')) b.textContent = w.done ? '移回未掌握' : '標記為已掌握'; else route(true); },
    wdone: (b) => { wf.done = +b.dataset.v; route(true); }, wskill: (b) => { wf.skill = b.dataset.v; route(true); },
    redo: () => redo(Object.entries(S().wrong).filter(([id, w]) => L.known(id) && Boolean(w.done) === Boolean(wf.done) && (!wf.skill || L.skillOf(id) === wf.skill)).sort((a, b) => b[1].t - a[1].t).slice(0, 10).map(([id]) => id)),
    redo1: (b) => redo([b.dataset.q]),
    wquiz: wordQuiz, back: () => history.back(), hmore: () => { hmax += 200; route(true); },
    hint: () => { pref.set('hint', '1'); route(true); },
    export: exportData, import: () => document.getElementById('file').click(), offline,
    reset: () => { if (confirm('確定要清除所有學習紀錄嗎？這個動作無法復原。')) { Store.reset(); theme(); go('#/home'); } },
    go: () => {},
  };
  document.addEventListener('click', (e) => {
    lastTouch = Date.now();
    const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
    if (b.dataset.act === 'go') { e.preventDefault(); go(b.getAttribute('href')); return; }
    A[b.dataset.act](b);
  });
  document.addEventListener('change', async (e) => {
    const k = e.target.dataset.set;
    if (k) { const v = e.target.value; S().set[k] = k === 'rate' ? +v : k === 'auto' ? v === 'true' : v; saved(); if (k === 'theme') theme(); }
    if (e.target.id === 'file' && e.target.files[0]) {
      const msg = document.getElementById('iomsg');
      const text = await e.target.files[0].text(); e.target.value = '';
      if (S().att.length && !confirm('匯入會取代這台裝置目前的學習紀錄，確定要繼續嗎？')) return;
      try { Store.import(text); theme(); msg.textContent = `匯入完成，共 ${S().att.length} 筆作答紀錄。`; } catch (err) { msg.textContent = '匯入失敗：這不是本網站匯出的備份檔。'; }
    }
  });
  document.addEventListener('keydown', (e) => {
    lastTouch = Date.now();
    if (!run || e.ctrlKey || e.metaKey || e.altKey || /SELECT|INPUT/.test(e.target.tagName)) return;
    const list = qs(run.items[run.idx]), key = e.key.toUpperCase();
    const c = LET.includes(key) ? LET.indexOf(key) : /^[1-4]$/.test(key) ? +key - 1 : -1;
    if (c >= 0 && list.length === 1 && c < list[0].o.length && !graded(run.items[run.idx])) pick(list[0].id, c);
    else if (e.key === 'Enter' && !e.target.closest('button,a,summary')) { const b = main.querySelector('.runfoot .btn.main'); if (b && !b.disabled) b.click(); }
    else if (e.key === ' ' && !e.target.closest('button,a,summary')) { const b = main.querySelector('.play'); if (b && !b.disabled) { e.preventDefault(); b.click(); } }
  });

  // 學習時間：畫面在前景且 90 秒內有操作（或正在播放）才累計
  let lastTouch = Date.now(), tick = 0;
  setInterval(() => {
    const n = run ? run.day : flash ? flash.day : 0;
    if (!n || document.hidden || (Date.now() - lastTouch > 90000 && au.paused)) return;
    Store.day(n).sec++; if (++tick % 15 === 0) Store.save();
  }, 1000);
  addEventListener('pagehide', () => Store.save());

  function theme() { const t = S().set.theme; if (t === 'auto') delete document.documentElement.dataset.theme; else document.documentElement.dataset.theme = t; }
  theme();
  addEventListener('hashchange', () => route());
  route();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
})();
