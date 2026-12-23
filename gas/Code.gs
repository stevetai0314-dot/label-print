/**
 * 標籤列印系統 - Google Sheets 端
 * 第一次：在試算表 擴充功能 > Apps Script 貼上這份，執行 setup()，再部署成網頁應用程式。
 */
const TABS = {
  料號: ['料號', '英吋', '停用'],
  印過組合: ['料號', '顏色', '品質', '卷長', '單位'],
  面別: ['面別', '標籤上的字'],
  顏色: ['色號', '種類', '白色系', '新增人', '新增日期', '停用'],
  卷長: ['卷長', '單位'],
  瑕疵: ['代碼', '中文', '越南文', '停用'],
  機台: ['機台', '最後號碼', '裝置', '最後連線']
};
const LOG_HEAD = ['編號', '時間', '種類', '機台', '料號', '標籤規格', '顏色', '色號', '品質', '卷長', '單位', '每箱數量', '箱數', '零頭', '備註', '瑕疵', '張數', '唯一碼起', '唯一碼訖', '說明', '裝置', '收到時間'];
const MAX_BATCH = 100;

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (n) { tab_(ss, n, TABS[n]); });
  logTab_(ss, new Date().getFullYear());
}

function tab_(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0) {
    // 全部當文字，0123 這種色號的 0 才不會不見
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.setFrozenRows(1);
  }
  return sh;
}
function logTab_(ss, year) { return tab_(ss, '列印紀錄' + year, LOG_HEAD); }

function rows_(ss, name) {
  const sh = ss.getSheetByName(name);
  if (!sh || sh.getLastRow() < 2) return [];
  return sh.getRange(2, 1, sh.getLastRow() - 1, TABS[name].length).getDisplayValues()
    .map(function (r) { return r.map(function (x) { return String(x).trim(); }); })
    .filter(function (r) { return r[0]; });
}

function doGet(e) {
  return reply_(function () {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), on = function (i) { return function (r) { return !r[i]; }; };
    const m = rows_(ss, '機台').filter(function (r) { return r[0] === String((e && e.parameter && e.parameter.m) || ''); })[0];
    return {
      ok: true,
      last: m ? Number(m[1]) || 0 : 0,
      lists: {
        parts: rows_(ss, '料號').filter(on(2)).map(function (r) { return [r[0], r[1]]; }),
        combos: rows_(ss, '印過組合'),
        faces: rows_(ss, '面別'),
        colors: rows_(ss, '顏色').filter(on(5)).map(function (r) { return [r[0], r[1], r[2] ? 1 : 0]; }),
        lens: rows_(ss, '卷長'),
        defects: rows_(ss, '瑕疵').filter(on(3)).map(function (r) { return r.slice(0, 3); })
      }
    };
  });
}

function doPost(e) {
  return reply_(function () {
    const b = JSON.parse(e.postData.contents), items = b.items || [];
    if (!/^[A-Z]{1,4}$/.test(String(b.machine || ''))) throw new Error('bad machine');
    if (!Array.isArray(items) || items.length > MAX_BATCH) throw new Error('bad items');
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      saveLogs_(ss, items.filter(function (x) { return x.type !== 'color'; }));
      saveColors_(ss, items.filter(function (x) { return x.type === 'color'; }));
      const conflict = touchMachine_(ss, b);
      SpreadsheetApp.flush();
      return { ok: true, saved: items.map(function (x) { return x.id; }), conflict: conflict };
    } finally { lock.releaseLock(); }
  });
}

// 開頭是 = + - @ 的字前面加 '，不會變成公式
function txt_(v) { const s = v == null ? '' : String(v).slice(0, 500); return /^[=+\-@]/.test(s) ? "'" + s : s; }
function append_(sh, rows) {
  if (!rows.length) return;
  const at = sh.getLastRow() + 1, w = rows[0].length;
  if (at + rows.length - 1 > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), rows.length + 500);
  const r = sh.getRange(at, 1, rows.length, w);
  r.setNumberFormat('@');
  r.setValues(rows.map(function (x) { return x.map(txt_); }));
}
function col_(sh, c) {
  const o = {};
  if (sh.getLastRow() > 1) sh.getRange(2, c, sh.getLastRow() - 1, 1).getDisplayValues().forEach(function (r) { o[r[0]] = true; });
  return o;
}

function saveLogs_(ss, items) {
  const by = {}, now = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss'), combos = {};
  items.forEach(function (x) { const y = String(x.time || '').slice(0, 4); const k = /^20\d\d$/.test(y) ? y : now.slice(0, 4); (by[k] = by[k] || []).push(x); });
  Object.keys(by).forEach(function (y) {
    const sh = logTab_(ss, y), have = col_(sh, 1), out = [];
    by[y].forEach(function (x) {
      if (have[x.id]) return; // 重傳的不再寫一次
      have[x.id] = true;
      const o = x.o || {}, unit = { 1: 'yd', 2: 'M', 4: 'mm' }[o.un] || '';
      const from = x.from ? x.machine + x.from : '', to = x.from ? x.machine + (Number(x.from) + Number(x.count) - 1) : '';
      const df = (o.df || []).filter(function (d) { return d[0]; }).map(function (d) { return d[0].split('|').join('+') + (d[1] ? ' × ' + d[1] : ' × 整箱'); }).join('、');
      out.push([x.id, x.time, { print: '列印', reprint: '補印', tune: '微調' }[x.type] || x.type, x.machine, o.met, x.spec, o.color, o.k, o.cls, o.len, unit, o.qty, o.cnt, o.loose, o.remark, df, x.count, from, to, x.note, x.device, now]);
      if (x.type === 'print') combos[[o.met, o.color, o.cls, o.len, o.un].join('\t')] = true;
    });
    append_(sh, out);
  });
  const ch = tab_(ss, '印過組合', TABS.印過組合), old = {};
  rows_(ss, '印過組合').forEach(function (r) { old[r.join('\t')] = true; });
  append_(ch, Object.keys(combos).filter(function (k) { return !old[k]; }).map(function (k) { return k.split('\t'); }));
}

function key_(s) { return String(s).toUpperCase().replace(/[\s\-_#]/g, ''); }
function saveColors_(ss, items) {
  const sh = tab_(ss, '顏色', TABS.顏色), have = {};
  Object.keys(col_(sh, 1)).forEach(function (k) { have[key_(k)] = true; });
  const out = [];
  items.forEach(function (x) {
    if (!key_(x.k) || have[key_(x.k)]) return;
    have[key_(x.k)] = true;
    out.push([x.k, '特殊色', '', x.who, x.time, '']);
  });
  append_(sh, out);
}

// 同一個機台號被另一台電腦用過就警告
function touchMachine_(ss, b) {
  const sh = tab_(ss, '機台', TABS.機台), rows = rows_(ss, '機台');
  const now = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0] !== b.machine) continue;
    const other = rows[i][2] && rows[i][2] !== b.device && !b.claim;
    const last = Math.max(Number(rows[i][1]) || 0, Number(b.last) || 0);
    sh.getRange(i + 2, 1, 1, 4).setValues([[b.machine, String(last), other ? rows[i][2] : txt_(b.device), now]]);
    return !!other;
  }
  append_(sh, [[b.machine, String(Number(b.last) || 0), b.device, now]]);
  return false;
}

function reply_(fn) {
  let r;
  try { r = fn(); } catch (err) { r = { ok: false, error: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
