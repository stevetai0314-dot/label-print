// 標籤內容與 QR 文字。不碰畫面，瀏覽器和測試共用。
(function (root) {
  const b64 = s => btoa(unescape(encodeURIComponent(s)));
  const nrm = x => String(x).toUpperCase().replace(/[\s\-_#]/g, '');
  const eye = x => nrm(x).replace(/[ODQ]/g, '0').replace(/I/g, '1'); // 看起來像的字當成一樣
  const isInt = x => /^[1-9]\d*$/.test(String(x));
  const UNIT = { 1: 'yd', 2: 'M', 4: 'mm' };
  const MAX_DEFECTS = 8, MIN_MODULE = 0.37;

  // 特殊分條規格：料號帶寬碼 → 現場叫法
  const WMAP = { 1000: '502', 1140: '383', 1200: '206', 1201: '602', 1210: '304', 1250: '255', 1251: '252751', 1252: '1210', 1260: '251502', 1270: '251102', 1280: '168', 1281: '324', 1501: '752', 1502: '503', 1503: '256', 1504: '305', 1521: '384', 1522: '252102', 1401: '207' };

  // 面別代碼 → 標籤上的字；其餘由 Google Sheets「面別」分頁補上
  let faces = {};
  const setFaces = m => { faces = { A1: 'A', B1: 'B', AA: 'ATN', BA: 'BTN', ...m }; };
  setFaces({});

  function parts(met) {
    const g = met.slice(11);
    return { w: met.slice(1, 5), face: met.slice(5, 7), fn: met[7], g: met[8], z: met[9], end: met[10], glue: g ? g.slice(0, 4) + '*' + g.slice(4) : '*' };
  }
  function faceText(met) {
    const { face, fn, g, z, end } = parts(met);
    return (faces[face] || face)
      + ({ X: 'X', H: 'H', K: 'HX' }[end] || (end == '2' && fn == 'N' && face == 'A1' ? 'Z' : ''))
      + ({ F: '-F', W: '-W', S: '-S', L: '-L', M: '-M', Y: { 1: '-UV', 2: '-PY', X: '-PY' }[end] || '-Y' }[fn] || '')
      + (g != 'N' && z != 'N' ? '-SL' : '');
  }
  function specText(met) {
    const p = parts(met), m = '9UZ'.includes(p.end) && WMAP[p.w];
    return (m || String(+p.w / 10)) + ' ' + faceText(met);
  }
  // 小格只印大字看不出來的
  function tapeText(met) {
    const { fn, g, z, end } = parts(met), f = faceText(met);
    return (g + z != 'NN' || !'NFWSYLM'.includes(fn) ? fn + g + z : '')
      + ('1XHK'.includes(end) || f.endsWith('Z') || (end == '2' && f.includes('-PY')) ? '' : end);
  }
  const colorText = o => o.color == 'D000' ? o.k : ({ A170: '170', A990: '990' }[o.color] || o.color);

  const bare = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const clean = x => x.normalize('NFC').replace(/[;|\x00-\x1f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
  // 掃描槍讀不了越南文和中文：越南文去聲調，中文改 T=編碼
  const qrWord = c => /^[\x20-\x7e]*$/.test(bare(c)) ? bare(c) : 'T=' + b64(c);

  const defects = o => o.df.filter(d => d[0]);
  // 一張只寫一種瑕疵：同一箱有好幾種，就拆成一種一張，各有數量和唯一碼
  const perDefect = o => defects(o).length > 1 ? defects(o).map(d => ({ ...o, qty: d[1], df: [[d[0], '']] })) : [o];
  const sheetCount = o => perDefect(o).reduce((n, x) => n + labelCount(x), 0);
  const labelCount = o => o.cnt + (o.loose ? 1 : 0);
  const boxes = o => [...Array(o.cnt).fill(String(o.qty)), ...(o.loose ? [String(o.loose)] : [])];

  // 欄位順序是盤點程式在讀的，不能動；唯一碼一定在最後一欄
  function qrText(o, qty, code) {
    const ds = defects(o), k = o.color == 'D000' ? o.k : '';
    const def = ds.map(d => d[0].split('|').map(qrWord).join('|') + ';' + (d[1] || (ds.length == 1 ? qty : 0)) + ';').join('');
    return `${o.met};${o.color};${o.cls};${o.len};${o.un};${qty};${k ? 'K=' + k : 1};;${k ? b64(k) : ''};${def}${code};`;
  }

  // 正數＝瑕疵還沒寫滿，負數＝多寫
  function defectGap(o) {
    const f = defects(o), q = +o.qty || 0;
    return !q || !f.length || (f.length == 1 && !f[0][1]) ? 0 : q - f.reduce((a, d) => a + (+d[1] || 0), 0);
  }
  // 回傳還缺什麼（代號），空的才可以印
  function missing(o) {
    const m = [], n = defects(o).length;
    if (!o.met) m.push('part');
    if (!o.color) m.push('color'); else if (o.color == 'D000' && !o.k) m.push('kn');
    if (!(+o.len > 0)) m.push('len');
    if (!/^\d$/.test(o.cls)) m.push('cls');
    if (!isInt(o.qty)) m.push(o.un == 4 ? 'pcs' : 'qty');
    if (o.loose && !isInt(o.loose)) m.push('lbad'); else if (o.loose && o.df.some(d => d[0] && d[1])) m.push('split');
    for (const d of o.df) {
      if (d[0] && (d[1] || n > 1) && !isInt(d[1])) m.push('dq');
      if (!d[0] && d[1]) m.push('dc');
    }
    if (!m.length && defectGap(o)) m.push(defectGap(o) > 0 ? 'short' : 'more1');
    return [...new Set(m)];
  }

  // 每格固定佔整數個印點（203 dpi），放不下就降容錯
  const DOT = 0.12512;
  function makeQR(qrcode, text, size) {
    let q;
    for (const lv of 'QML') {
      const r = qrcode(0, lv); r.addData(text, 'Byte'); r.make();
      const n = r.getModuleCount(), m = Math.floor(size / (n + 8) / DOT + 1e-6) * DOT;
      q = { n, m, r, lv };
      if (m >= MIN_MODULE) return q;
    }
    return null;
  }

  const api = { b64, nrm, eye, isInt, UNIT, MAX_DEFECTS, setFaces, parts, faceText, specText, tapeText, colorText, bare, clean, qrWord, defects, perDefect, sheetCount, labelCount, boxes, qrText, defectGap, missing, makeQR };
  if (typeof module == 'object' && module.exports) module.exports = api; else root.Engine = api;
})(typeof self != 'undefined' ? self : this);
