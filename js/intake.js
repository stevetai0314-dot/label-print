// 入庫紀錄 → 標籤：看懂入庫的寫法、列建議料號、算還差幾卷。不碰畫面，測試共用。
(function (root) {
  const E = root.Engine || require('./engine.js');
  // 入庫一筆：[編號, 帶別, 規格, 顏色, 品質, 碼長, r/箱, 箱數, 餘數, 總捲數, 不良原因, 品檢人員（12/29 以前是入庫人員）, 內銷備註, 已印, 不用印, 最後印的時間, 哪台印的, 外銷]
  const F = { key: 0, type: 1, spec: 2, color: 3, grade: 4, len: 5, per: 6, box: 7, rem: 8, total: 9, reason: 10, staff: 11, note: 12, printed: 13, at: 15, by: 16, ex: 17 };
  const obj = r => Object.fromEntries(Object.entries(F).map(([k, i]) => [k, r[i]]));

  // 27.5 YD (25M) → 27.5 碼；1375Y → 1375 碼；73M → 73 公尺；看不懂就留空讓人選
  function parseLen(x) {
    const m = /^\s*(\d+(?:[.,]\d+)?)\s*(YDS?|Y|MM|M)\b/i.exec(String(x));
    return m ? { len: m[1].replace(',', '.'), un: /^Y/i.test(m[2]) ? 1 : /^MM$/i.test(m[2]) ? 4 : 2 } : { len: '', un: 0 };
  }
  const GRADE = { A1: '1', A2: '2', A3: '3', A7: '7', A9: '9' };

  // 有清單裡的代碼就用代碼；手打的字只有非 A1 才當瑕疵（XVN 這種是備註）
  function parseReason(x, grade, codes) {
    const s = String(x || '').trim(), u = s.toUpperCase(), c = (u.match(/[A-Z][A-Z\d][A-Z]\d{2}/g) || []).find(k => codes.includes(k));
    if (c) return c;
    const w = s.replace(/^A\d\s*-\s*/i, ''), same = codes.find(k => k.toUpperCase() == w.toUpperCase()); // 手打的 DAI VANG 也可以放進瑕疵清單
    return s && grade != 'A1' ? same || E.clean(w) : '';
  }
  // 剛好 5 個數字才是品檢號碼；以前那欄寫的是入庫人員（姓名＋號碼），不能印成品檢
  const parseQc = x => /^\d{5}$/.test(String(x || '').trim()) ? String(x).trim() : '';
  // 這次要印的卷數 → 每箱、箱數、零頭
  function boxesFor(left, per, box) {
    if (!(left > 0)) return { qty: '', cnt: 1, loose: '' };
    const b = per > 0 ? Math.min(Math.floor(left / per), box, 200) : 0, rest = left - b * per;
    if (!b) return { qty: String(left), cnt: 1, loose: '' };
    return { qty: String(per), cnt: b, loose: rest > 0 && rest < per ? String(rest) : '' };
  }
  // 外銷一筆只印一張，數量是總數，備註寫怎麼加的：70*2+8=148
  function oneLabel(left, per, box) {
    const b = boxesFor(left, per, box), sum = b.qty * b.cnt + +b.loose;
    return { qty: left > 0 ? String(left) : '', cnt: 1, loose: '', remark: (b.cnt > 1 || b.loose) && sum == left ? `${b.qty}*${b.cnt}${b.loose ? '+' + b.loose : ''}=${left}` : '' };
  }
  function parseColor(x, gen, special) {
    const c = String(x).trim().toUpperCase().replace(/^(170|990)$/, 'A$1'), n = E.nrm(c), g = gen.find(k => E.nrm(k) == n);
    if (g) return { color: g, k: '', isNew: false };
    if (n == 'D000') return { color: 'D000', k: '', isNew: false };
    const k = special.find(z => E.nrm(z) == n);
    return { color: c ? 'D000' : '', k: k || '', isNew: !!c && !k };
  }

  // 無邊（X、K）的訂單不會進 Google，從入庫來的一律不列無邊〔用戶 12/23〕
  const noEdge = m => 'XK'.includes(E.parts(m).end);
  // 高緯密（H）只有尼龍有，而且入庫一定寫 N 開頭（N107A、N107B）；TN 沒有〔用戶 12/23〕
  const isDense = r => r.type != 'TN' && /^N\d/i.test(String(r.spec).trim());
  // 尾碼 5（進口回來的貨）也不從入庫印，自己選規格印〔用戶 12/23〕
  const fits = (r, m) => !noEdge(m) && E.parts(m).end != '5' && (E.parts(m).end == 'H') == isDense(r);
  // 只列建議，不自動選。N107A＝高緯密、-T＝多次膠、-Y2＝耐酚黃、FR＝阻燃、MT＝M 帶（MA）
  function suggest(row, parts, max = 4) {
    const m = /^(N?)(\d+(?:\.\d+)?)([A-Z]+\d?)(?:-(\w+))?$/.exec(String(row.spec).toUpperCase().replace(/\s/g, ''));
    if (!m) return [];
    let [, dense, w, f, tail] = m, fr = false;
    if (/^[ABSYC]FR?$/.test(f)) { fr = true; f = f[0]; }
    const tn = row.type == 'TN', az = f == 'AZ', len = parseLen(row.len), out = [];
    const face = az ? ['A1'] : { A: [tn ? 'AA' : 'A1'], B: [tn ? 'BA' : 'B1'], S: ['A4'], Y: ['B2'], C: ['C2'], C2: ['C2'], MT: ['MA'] }[f];
    if (!face) return [];
    for (const p of parts) {
      if (!fits(row, p.m)) continue;
      const q = E.parts(p.m), sw = E.specText(p.m).split(' ')[0];
      if (sw != w || !face.includes(q.face) || (q.g != 'N' && q.z != 'N')) continue;
      if (az != E.faceText(p.m).startsWith('AZ')) continue;
      if (q.fn != (fr ? 'F' : { T: 'M', Y2: 'Y' }[tail] || 'N') || (tail == 'Y2' && q.end == '1')) continue;
      if (dense && q.end != 'H') continue; // TN 寫 N 開頭：看不懂，不亂猜
      let n = { 1: 8, 2: 8, H: 2 }[q.end] || 0;
      if (p.combos.some(c => (c[0] == row.color || (c[0] == 'D000' && row.special)) && +c[2] == +len.len && c[3] == len.un)) n += 6;
      out.push([n + Math.min(p.combos.length, 30) / 100, p.m]);
    }
    return out.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
  }

  // 還沒上傳的列印也要先扣，不然剛印完還會顯示沒印
  const rolls = q => q.o.un == 4 ? 0 : E.boxes(q.o).reduce((a, x) => a + +x, 0); // 裁片是片數，不能跟卷數相減
  function applyQueue(rows, items) {
    const by = {}, skip = {}, last = {};
    for (const q of items) {
      if (!q.src) continue;
      if (q.type == 'print') { by[q.src] = (by[q.src] || 0) + rolls(q); last[q.src] = q; }
      if (q.type == 'skip') skip[q.src] = true;
      if (q.type == 'unskip') skip[q.src] = false;
    }
    return rows.map(r => {
      if (!last[r[0]] && !(r[0] in skip)) return r;
      const z = r.slice(); z[F.printed] = (+z[F.printed] || 0) + (by[r[0]] || 0);
      if (last[r[0]]) { z[F.at] = last[r[0]].time; z[F.by] = last[r[0]].machine; }
      if (r[0] in skip) z[14] = skip[r[0]] ? 1 : 0;
      return z;
    });
  }
  // 同一種入庫寫法的名字，例如 TN 305B-E
  const specKey = r => (String(r.type || '').trim() + ' ' + String(r.spec || '').replace(/\s/g, '')).toUpperCase().trim();
  const left = r => (+r[F.total] || 0) - (+r[F.printed] || 0);
  // 照數量看已經印完。只代表按過列印，標籤機有沒有印出來不知道
  const done = r => !!r[F.at] && left(r) <= 0;
  const api = { done, obj, specKey, fits, parseLen, parseReason, parseQc, boxesFor, oneLabel, parseColor, suggest, applyQueue, rolls, left, GRADE };
  if (typeof module == 'object' && module.exports) module.exports = api; else root.Intake = api;
})(typeof self != 'undefined' ? self : this);
