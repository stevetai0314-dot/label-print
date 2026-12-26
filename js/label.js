// 標籤排版。畫面預覽和真正列印用同一段程式，差別只在 --u（1 mm 是多大）。
(function (root) {
  const E = root.Engine;
  const cx = document.createElement('canvas').getContext('2d');
  const tw = (t, fs) => { cx.font = '700 100px Arial,"Microsoft JhengHei"'; return cx.measureText(t).width / 100 * fs; };
  const r1 = n => Math.round(n * 10) / 10;
  const mm = v => `calc(var(--u)*${v})`;
  const el = (cls, css, text) => { const d = document.createElement('div'); if (cls) d.className = cls; if (css) d.style.cssText = css; if (text != null) d.textContent = text; return d; };

  // [欄位, x, y, 寬, 高, 最大字高]，單位 mm
  const LAY = [['ver', 1, 1, 60, 7, 0], ['spec', 1, 8, 40, 18, 13], ['color', 41, 8, 20, 18, 12], ['len', 1, 26, 30, 16, 7], ['qty', 1, 42, 30, 16, 9], ['qr', 31, 26, 30, 32, 0], ['cls', 1, 58, 11, 9, 6], ['tape', 12, 58, 21, 9, 6], ['inch', 33, 58, 28, 9, 5], ['qr', 1, 67, 30, 34, 0], ['remark', 31, 67, 30, 26, 5], ['glue', 31, 93, 12, 8, 2.8], ['date', 43, 93, 18, 8, 3.2]];

  function fit(t, w, h, max, wrapOn) {
    for (let fs = max; ; fs = r1(fs - .2)) {
      let ls = [t];
      if (wrapOn) {
        ls = []; let cur = '';
        for (const k of t.split(/(?<=[ ,+-])/)) { if (cur && tw((cur + k).trimEnd(), fs) > w) { ls.push(cur.trimEnd()); cur = k; } else cur += k; }
        ls.push(cur);
      }
      if ((ls.every(l => tw(l, fs) <= w) && ls.length * fs * 1.08 <= h) || fs <= 1.4) return { fs, ls };
    }
  }
  const zw = x => [...x].reduce((a, c) => a + (c > '\u2e7f' ? 1 : .6), 0);
  // 平均分行，挑字最大的那種
  function wrap(x, w, h, mx, cjk) {
    let best = { fs: 0, ls: [x] };
    const j = cjk ? '' : ' ', u = cjk ? [...x] : x.split(' '), tot = cjk ? zw(x) : tw(x, 1), wd = z => cjk ? zw(z) : tw(z, 1);
    for (let n = 1; n < 4; n++) {
      const ls = []; let l = '';
      for (const k of u) { const z = l ? l + j + k : k; if (l && ls.length < n - 1 && wd(z) > tot / n * 1.08) { ls.push(l); l = k; } else l = z; }
      ls.push(l);
      const fs = Math.min(mx, h / ls.length / 1.12, ...ls.map(k => w / wd(k)));
      if (fs > best.fs * 1.05) best = { fs, ls };
    }
    return best;
  }

  let names = {}; // 瑕疵代碼 → [中文, 越南文]
  const setDefectNames = m => { names = m; };

  function defBox(cell, codes, w, h, mx, qty) {
    const a = codes.split('|'), n = a.length, W = w - 1.6, box = el('v db', `padding:${mm(.4)} ${mm(.8)}`);
    const put = (kind, r, p) => { const e = document.createElement('span'); e.textContent = r.ls.join('\n'); e.style.fontSize = mm(r.fs); if (kind) e.dataset.n = kind; p.append(e); };
    const H = (h - .8 - (n > 1 && qty ? 4.6 : 0)) / n;
    a.forEach((c, i) => {
      const p = el(), m = names[c], big = n == 1 && qty ? c + '  ' + qty : c, z = m ? m[0].replace(/（/g, '(').replace(/）/g, ')') : '';
      if (i) p.style.borderTop = `${mm(.15)} solid`;
      if (!m) put('', wrap(big, W, H - .8, mx, /[\u2e80-\uffef]/.test(big)), p);
      else if (n == 1 && H >= 13) { put('', wrap(big, W, H * .31, mx), p); put('z', wrap(z, W, H * .27, 5, 1), p); put('v', wrap(m[1], W, H * .38, 4), p); }
      else {
        const f = Math.min(4.5, H * .38), cw = tw(big, 1) * f + 1, q = el('', `display:flex;align-items:center;justify-content:center;gap:${mm(.8)}`);
        put('', { fs: f, ls: [big] }, q); put('z', wrap(z, W - cw, H * .4, 4.2, 1), q); p.append(q); put('v', wrap(m[1], W, H * .54, 3.6), p);
      }
      box.append(p);
    });
    if (n > 1 && qty) { const p = el('', `border-top:${mm(.15)} solid`); put('', { fs: 4, ls: [qty] }, p); box.append(p); }
    cell.append(box);
  }

  const stripes = (w, h) => { let p = ''; for (let i = -h; i < w; i += 4) p += `M${i} ${h}l${h} ${-h}h2l${-h} ${h}z`; return `<svg viewBox="0 0 ${w} ${h}" style="inset:0;width:100%;height:100%"><path d="${p}"/></svg>`; };
  function qrSvg(q, w, h) {
    let p = '';
    for (let a = 0; a < q.n; a++) for (let b = 0; b < q.n; b++) if (q.r.isDark(a, b)) p += `M${b} ${a}h1v1h-1z`;
    const z = q.n * q.m;
    return `<svg viewBox="0 0 ${q.n} ${q.n}" shape-rendering="crispEdges" style="width:${mm(z)};height:${mm(z)};left:${mm((w - z) / 2)};top:${mm((h - z) / 2)}"><path d="${p}"/></svg>`;
  }

  // 印歪微調：{all:{x,y}, 欄位:{x,y,f}}；QR 只能移位置
  function cell(f, x, y, w, h, tune, key) {
    const a = (tune && tune.all) || {}, c = (tune && tune[key]) || {}, d = el('c');
    d.dataset.f = f; d.dataset.k = key;
    d.style.cssText = `left:${mm(x - .125 + (a.x || 0) + (c.x || 0))};top:${mm(y - .125 + (a.y || 0) + (c.y || 0))};width:${mm(w + .25)};height:${mm(h + .25)}`;
    return d;
  }
  const keys = lay => { const n = {}; return lay.map(c => { n[c[0]] = (n[c[0]] || 0) + 1; return n[c[0]] > 1 ? c[0] + n[c[0]] : c[0]; }); };
  const text = (d, r, ch) => d.append(el('v', `top:${mm(ch || 0)};font-size:${mm(r.fs)}`, r.ls.join('\n')));
  const qtyText = (o, q) => q + (o.un == 4 ? ' pcs' : ' r');

  // opt: {qty, code, date, white, inch, tune, qr}
  function buildLabel(o, opt) {
    const root = el('lb'), ds = E.defects(o), sg = ds.length == 1 ? o.df.findIndex(d => d[0]) : -1;
    let tight = false, q = null;
    if (opt.qr) { q = E.makeQR(qrcode, E.qrText(o, opt.qty, opt.code), 30); tight = !q; }
    const lay = sg < 0 ? LAY : LAY.flatMap(c => c[0] != 'remark' ? [c] : o.remark ? [['def' + sg, 31, 67, 30, 15, 9], ['remark', 31, 82, 30, 11, 5]] : [['def' + sg, 31, 67, 30, 26, 9]]);
    const ks = keys(lay), p = o.met ? E.parts(o.met) : null;
    const V = { spec: o.met ? E.specText(o.met) : '', tape: o.met ? E.tapeText(o.met) : '', color: E.colorText(o) || '', cls: o.cls, inch: opt.inch || '', remark: o.remark, glue: p ? p.glue : '', date: opt.date, len: o.len ? (o.un == 4 ? o.len + ' mm' : o.len + ' ' + (E.UNIT[o.un] || '') + '/r') : '', qty: opt.qty ? qtyText(o, opt.qty) : '' };
    lay.forEach(([f, x, y, w, h, mx], i) => {
      const d = cell(f, x, y, w, h, opt.tune, ks[i]), df = ((opt.tune || {})[ks[i]] || {}).f || 0;
      if (f == 'color' && opt.white) d.classList.add('inv');
      if (f == 'ver') d.innerHTML = stripes(w, h);
      else if (f == 'qr') { if (q) d.innerHTML = qrSvg(q, w, h); }
      else if (/^def/.test(f)) { const [c, n] = o.df[sg]; defBox(d, c, w, h, mx, +n && +n < +opt.qty ? qtyText(o, n) : ''); }
      else {
        const v = V[f], d0 = f == 'color' && o.color == 'D000', ch = d0 ? 3.8 : 0;
        if (d0) d.innerHTML = '<i>D000</i>';
        if (v) {
          const W = w - 1.6, H = h - ch - .4, M = Math.max(1.5, mx + df);
          let r = fit(v, W, H, M, ['remark', 'inch', 'color'].includes(f));
          if (f == 'spec') { const two = v.split(' '), z = Math.min(M, H / 2.2, ...two.map(k => W / tw(k, 1))); if (z > r.fs * 1.12) r = { fs: z, ls: two }; }
          if (f == 'color') { const g = fit(v, W, H, M); if (g.fs > r.fs) r = g; }
          text(d, r, ch);
        }
      }
      root.append(d);
    });
    return { el: root, tight };
  }

  // 一箱有好幾種瑕疵時多印的那張，沒有 QR
  function buildDefectLabel(o, opt) {
    const root = el('lb'), rows = o.df.map((d, i) => [d, i]).filter(([d]) => d[0]), h = 60 / rows.length;
    const lay = [['ver', 1, 1, 60, 7], ['spec', 1, 8, 40, 14, 11], ['color', 41, 8, 20, 14, 11], ['head', 1, 22, 60, 8, 5.5], ...rows.flatMap(([, i], j) => [['def' + i, 1, 30 + h * j, 41, h, 9], ['dq' + i, 42, 30 + h * j, 19, h, 11]]), ['len', 1, 90, 30, 11, 11], ['date', 31, 90, 30, 11, 4]];
    const V = { spec: E.specText(o.met), color: E.colorText(o) || '', head: 'DEFECT', len: o.len ? (o.un == 4 ? o.len + ' mm' : o.len + ' ' + (E.UNIT[o.un] || '') + '/r') : '', date: opt.date };
    for (const [f, x, y, w, hh, mx] of lay) {
      const d = cell(f, x, y, w, hh, { all: (opt.tune || {}).all }, f), i = +f.slice(-1);
      if (f == 'color' && opt.white) d.classList.add('inv');
      if (f == 'ver') d.innerHTML = stripes(w, hh);
      else if (/^def/.test(f)) defBox(d, o.df[i][0], w, hh, mx, '');
      else { const v = /^dq/.test(f) ? (o.df[i][1] ? qtyText(o, o.df[i][1]) : '') : V[f]; if (v) text(d, fit(v, w - 1.6, hh - .8, mx, f == 'color')); }
      root.append(d);
    }
    return root;
  }
  // 改標籤的位置對照，印在同一種標籤紙上，排在標籤前面。rows：{ n, loc, qty, text }
  const SLIP = 9;
  function buildSlips(rows, title) {
    const pages = Math.ceil(rows.length / SLIP);
    return Array.from({ length: pages }, (_, p) => {
      const root = el('lb slip'), put = (t, x, y, w, h, mx, left) => {
        const d = el('', `position:absolute;left:${mm(x)};top:${mm(y)};width:${mm(w)};height:${mm(h)}`), r = fit(t, w - 1, h, mx);
        text(d, r); if (left != null) d.lastChild.style.justifyContent = left ? 'flex-start' : 'flex-end';
        root.append(d);
      };
      put(`${title}　${p + 1}/${pages}`, 2, 1, 58, 7, 4, 1);
      rows.slice(p * SLIP, (p + 1) * SLIP).forEach((r, i) => {
        const y = 9 + i * 10;
        root.append(el('', `position:absolute;left:${mm(2)};top:${mm(y)};width:${mm(58)};border-top:${mm(.2)} solid`));
        put(r.n, 2, y + .5, 9, 9, 5); put(r.loc, 12, y + .4, 30, 5.2, 4.8, 1); put(r.qty, 42, y + .4, 18, 5.2, 4.8, 0); put(r.text, 12, y + 5.6, 48, 4, 3.4, 1);
      });
      return root;
    });
  }
  // 試印：外框、兩支 5 公分尺、一個 QR。尺量起來不是 5 公分就是被縮放了
  function buildTest(title, note) {
    const root = el('lb'), at = (x, y, w, h, css = '', text) => { const d = el('', `position:absolute;box-sizing:border-box;left:${mm(x)};top:${mm(y)};width:${mm(w)};height:${mm(h)};${css}`, text); root.append(d); return d; };
    const big = (y, h, fs, text) => at(2, y, 58, h, `font-weight:700;font-size:${mm(fs)};line-height:${mm(h)};text-align:center;white-space:nowrap`, text), ink = 'background:#000';
    at(1, 1, 60, 100, `border:${mm(.4)} solid #000`); const top = at(1, 1, 60, 7); top.dataset.f = 'top'; top.innerHTML = stripes(60, 7).replace('style="', 'style="position:absolute;');
    big(9, 9, 6.5, title); big(18, 5, 3.6, note);
    at(6, 32, 50, .4, ink).dataset.f = 'rx'; at(12, 44, .4, 50, ink).dataset.f = 'ry';
    for (let i = 0; i <= 5; i++) { const n = i % 5 ? 3 : 5; at(6 + i * 10 - (i == 5 ? .4 : 0), 32 - n, .4, n, ink); at(12 - n, 44 + i * 10 - (i == 5 ? .4 : 0), n, .4, ink); }
    big(33, 6, 4.5, '5 cm'); at(14, 66, 12, 6, `font-weight:700;font-size:${mm(4.5)};line-height:${mm(6)}`, '5 cm');
    const d = at(29, 54, 30, 30); d.dataset.f = 'qr'; d.innerHTML = qrSvg(E.makeQR(qrcode, 'TEST '.repeat(10).trim(), 30), 30, 30);
    d.querySelector('svg').style.position = 'absolute';
    return root;
  }
  root.Label = { buildTest, buildSlips, LAY, tuneKeys: keys(LAY), buildLabel, buildDefectLabel, setDefectNames, qtyText };
})(self);
