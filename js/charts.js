// 圖表：純 SVG / HTML，沒有外部套件。
(function () {
  const pct = (p) => Math.round(p * 100) + '%';
  const md = (d) => { const [, m, x] = d.split('-'); return `${+m}/${+x}`; };

  function bars(rows, goal) {
    return `<div class="bars" role="list">${rows.map((r) => `
      <div class="bar-row" role="listitem" tabindex="0" data-tip="${r.name}：${r.n ? `${r.ok} / ${r.n} 題答對（${pct(r.p)}）` : '尚未作答'}">
        <span class="bar-name">${r.name}</span>
        <span class="bar-plot"><i style="width:${r.n ? Math.max(r.p * 100, 0.5) : 0}%"></i>${goal ? `<b class="goal" style="left:${goal * 100}%"></b>` : ''}</span>
        <span class="bar-val">${r.n ? pct(r.p) : '–'}</span>
      </div>`).join('')}</div>`;
  }

  // 小型折線圖：每個技能一張，共用 0–100% 的刻度
  function line(name, pts) {
    const w = 320, h = 132, L = 38, R = 50, T = 12, Bm = 24;
    const pw = w - L - R, ph = h - T - Bm;
    const x = (i) => (pts.length === 1 ? L + pw / 2 : L + (pw * i) / (pts.length - 1));
    const y = (p) => T + ph * (1 - p);
    const grid = [0, 0.5, 1].map((g) => `<line class="grid" x1="${L}" x2="${w - R}" y1="${y(g)}" y2="${y(g)}"/><text class="tick" x="${L - 6}" y="${y(g) + 4}" text-anchor="end">${g * 100}%</text>`).join('');
    const last = pts[pts.length - 1];
    const dots = pts.map((p, i) => `<circle class="dot" cx="${x(i)}" cy="${y(p.p)}" r="4"/>`).join('');
    const hit = pts.map((p, i) => {
      const half = pts.length === 1 ? pw / 2 : pw / (pts.length - 1) / 2;
      return `<rect class="hit" x="${x(i) - half}" y="${T}" width="${half * 2}" height="${ph}" tabindex="0" data-tip="${md(p.d)} ${name}：${p.ok} / ${p.n} 題答對（${pct(p.p)}）"/>`;
    }).join('');
    const xl = pts.length > 1 ? `<text class="tick" x="${x(0)}" y="${h - 6}" text-anchor="middle">${md(pts[0].d)}</text>` : '';
    return `<figure class="line"><figcaption>${name}</figcaption>
      <svg viewBox="0 0 ${w} ${h}" role="img" aria-label="${name}正確率：${pts.map((p) => `${md(p.d)} ${pct(p.p)}`).join('，')}">
      ${grid}${pts.length > 1 ? `<polyline class="trace" points="${pts.map((p, i) => `${x(i)},${y(p.p)}`).join(' ')}"/>` : ''}${dots}
      <text class="end" x="${x(pts.length - 1) + 9}" y="${y(last.p) + 4}">${pct(last.p)}</text>${xl}
      <text class="tick" x="${x(pts.length - 1)}" y="${h - 6}" text-anchor="middle">${md(last.d)}</text>${hit}</svg></figure>`;
  }

  // 共用提示框：滑鼠、觸控、鍵盤皆可
  const tip = document.createElement('div');
  tip.className = 'tip'; tip.hidden = true;
  document.addEventListener('DOMContentLoaded', () => document.body.append(tip));
  const show = (el) => {
    tip.textContent = el.dataset.tip; tip.hidden = false;
    const r = el.getBoundingClientRect(); const t = tip.getBoundingClientRect();
    tip.style.left = Math.max(8, Math.min(innerWidth - t.width - 8, r.left + r.width / 2 - t.width / 2)) + 'px';
    tip.style.top = Math.max(8, r.top - t.height - 6) + 'px';
  };
  const hide = () => { tip.hidden = true; };
  ['pointerover', 'focusin', 'click'].forEach((ev) => document.addEventListener(ev, (e) => { const el = e.target.closest && e.target.closest('[data-tip]'); if (el) show(el); else hide(); }));
  document.addEventListener('focusout', hide);
  addEventListener('scroll', hide, { passive: true });
  addEventListener('hashchange', hide);

  window.Charts = { bars, line, pct, md };
})();
