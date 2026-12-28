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
  機台: ['機台', '最後號碼', '裝置', '最後連線', '部門'],
  設定: ['項目', '內容'],
  入庫已印: ['編號', '入庫編號', '數量', '種類', '時間'],
  學過料號: ['入庫寫法', '料號', '時間', '機台']
};
const LOG_HEAD = ['編號', '時間', '種類', '機台', '料號', '標籤規格', '顏色', '色號', '品質', '卷長', '單位', '每箱數量', '箱數', '零頭', '備註', '瑕疵', '張數', '唯一碼起', '唯一碼訖', '說明', '裝置', '收到時間', '入庫編號', '部門', '位置'];
const DEPT = { slit: '整理課', wh: '倉庫' };
const INTAKE_TAB = '入庫紀錄', INTAKE_CUSTOMER = 'Nhập kho', INTAKE_ROWS = 3000; // 客戶寫這個＝內銷，其他都算外銷
const MAX_BATCH = 100;
const DONE_DAYS = 3; // 印過的在待印清單上再留幾天，讓別人看得到

function setup() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  Object.keys(TABS).forEach(function (n) { tab_(ss, n, TABS[n]); });
  logTab_(ss, new Date().getFullYear());
  const sh = ss.getSheetByName('設定'), have = col_(sh, 1);
  append_(sh, [['入庫試算表網址', ''], ['待印開始日期', now_().slice(0, 10)]].filter(function (r) { return !have[r[0]]; }));
  const i = rows_(ss, '設定').findIndex(function (r) { return r[0] === '待印開始日期' && !r[1]; });
  if (i >= 0) sh.getRange(i + 2, 2, 1, 1).setValues([[now_().slice(0, 10)]]);
}

function tab_(ss, name, head) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getMaxColumns() < head.length) sh.insertColumnsAfter(sh.getMaxColumns(), head.length - sh.getMaxColumns());
  if (sh.getLastRow() === 0) {
    // 全部當文字，0123 這種色號的 0 才不會不見
    sh.getRange(1, 1, sh.getMaxRows(), head.length).setNumberFormat('@');
    sh.getRange(1, 1, 1, head.length).setValues([head]);
    sh.setFrozenRows(1);
  } else if (sh.getRange(1, head.length, 1, 1).getDisplayValues()[0][0] !== head[head.length - 1]) {
    sh.getRange(1, 1, 1, head.length).setValues([head]); // 新版多出來的欄位補上標題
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
    if (e && e.parameter && e.parameter.p) return pending_(SpreadsheetApp.getActiveSpreadsheet());
    const ss = SpreadsheetApp.getActiveSpreadsheet(), on = function (i) { return function (r) { return !r[i]; }; };
    const m = rows_(ss, '機台').filter(function (r) { return r[0] === String((e && e.parameter && e.parameter.m) || ''); })[0];
    return {
      ok: true,
      last: m ? Number(m[1]) || 0 : 0,
      // 用過的機台：[機台, 最後號碼, 最後連線, 部門, 1＝問的這台／2＝別台／0＝沒有電腦]。裝置碼不給出去
      machines: rows_(ss, '機台').map(function (r) { return [r[0], Number(r[1]) || 0, r[3], r[4], !r[2] ? 0 : r[2] === String((e && e.parameter && e.parameter.d) || '') ? 1 : 2]; }),
      lists: {
        parts: rows_(ss, '料號').filter(on(2)).map(function (r) { return [r[0], r[1]]; }),
        combos: rows_(ss, '印過組合'),
        faces: rows_(ss, '面別'),
        colors: rows_(ss, '顏色').filter(on(5)).map(function (r) { return [r[0], r[1], r[2] ? 1 : 0]; }),
        lens: rows_(ss, '卷長'),
        defects: rows_(ss, '瑕疵').filter(on(3)).map(function (r) { return r.slice(0, 3); }),
        learn: rows_(ss, '學過料號').map(function (r) { return r.slice(0, 2); })
      }
    };
  });
}

function now_() { return Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss'); }

/** 待印：只讀入庫紀錄，絕不寫回去。編號＝入表時間＋同一秒的第幾筆，改數量不會變成新的一筆 */
function pending_(ss) {
  const set = {};
  rows_(ss, '設定').forEach(function (r) { set[r[0]] = r[1]; });
  const url = set['入庫試算表網址'] || '', id = (/\/d\/([\w-]+)/.exec(url) || [])[1] || url;
  if (!id) return { ok: true, pend: null };
  const from = String(set['待印開始日期'] || '').replace(/\//g, '-').replace(/-(\d)(?=-|$)/g, '-0$1');
  if (!/^20\d\d-\d\d-\d\d$/.test(from)) return { ok: true, pend: null, pendErr: '「設定」分頁的待印開始日期要寫成 2026-12-24' };
  let data, stamps, start;
  try {
    const sh = SpreadsheetApp.openById(id).getSheetByName(INTAKE_TAB), last = sh.getLastRow();
    if (last < 2) return { ok: true, pend: [] };
    start = Math.max(2, last - INTAKE_ROWS + 1);
    data = sh.getRange(start, 1, last - start + 1, 15).getDisplayValues();
    stamps = sh.getRange(start, 1, last - start + 1, 1).getValues();
  } catch (err) { return { ok: true, pend: null, pendErr: String((err && err.message) || err) }; }

  const done = {}, skip = {}, mark = {}, keep = Utilities.formatDate(new Date(Date.now() - DONE_DAYS * 864e5), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
  rows_(ss, '入庫已印').forEach(function (r) {
    if (r[3] === '列印') {
      done[r[1]] = (done[r[1]] || 0) + (Number(r[2]) || 0);
      if (!mark[r[1]] || r[4] >= mark[r[1]][0]) mark[r[1]] = [r[4], (/^P-([A-Z]+)/.exec(r[0]) || [])[1] || ''];
    } else skip[r[1]] = r[3] === '不用印';
  });
  const nth = {}, out = [], n = function (x) { return Number(String(x).replace(/,/g, '')) || 0; };
  let first = '';
  data.forEach(function (r, i) {
    const d = stamps[i][0];
    if (!(d instanceof Date) || isNaN(d)) return;
    const at = Utilities.formatDate(d, 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
    if (!first) first = at;
    nth[at] = (nth[at] || 0) + 1;
    if (start > 2 && at === first) return; // 這一秒可能被切掉一半，編號會錯
    if (at.slice(0, 10) < from) return;
    const key = at + '#' + nth[at], total = n(r[9]) || n(r[6]) * n(r[7]) + n(r[8]), got = done[key] || 0, m = mark[key] || ['', ''];
    if (skip[key] || (total - got <= 0 && !(m[0] >= keep))) return;
    out.push([key, r[1], r[2], r[3], r[4], r[5], n(r[6]), n(r[7]), n(r[8]), total, r[11], r[12], r[14], got, 0, m[0], m[1], r[10].trim() === INTAKE_CUSTOMER ? 0 : 1]);
  });
  return { ok: true, pend: out, more: start > 2 && first.slice(0, 10) >= from };
}

// 每次列印扣多少、哪筆不用印。編號重複的不再寫，重傳不會多扣
function saveDone_(ss, items) {
  const sh = tab_(ss, '入庫已印', TABS.入庫已印), have = col_(sh, 1), out = [];
  items.forEach(function (x) {
    const kind = { print: '列印', skip: '不用印', unskip: '復原' }[x.type], o = x.o || {};
    if (!kind || have[x.id]) return;
    have[x.id] = true;
    const q = x.type === 'print' && Number(o.un) !== 4 ? Number(o.qty) * Number(o.cnt) + (Number(o.loose) || 0) : 0;
    out.push([x.id, x.src, q, kind, x.time]);
  });
  append_(sh, out);
}

function doPost(e) {
  return reply_(function () {
    const b = JSON.parse(e.postData.contents), items = b.items || [];
    if (b.register) return register_(b);
    if (!/^[A-Z]{1,4}$/.test(String(b.machine || ''))) throw new Error('bad machine');
    if (!Array.isArray(items) || items.length > MAX_BATCH) throw new Error('bad items');
    const lock = LockService.getScriptLock();
    lock.waitLock(20000);
    try {
      const ss = SpreadsheetApp.getActiveSpreadsheet();
      saveDone_(ss, items.filter(function (x) { return x.src; }));
      saveLogs_(ss, items.filter(function (x) { return ['color', 'skip', 'unskip', 'learn'].indexOf(x.type) < 0; }));
      saveColors_(ss, items.filter(function (x) { return x.type === 'color'; }));
      saveLearn_(ss, items.filter(function (x) { return x.type === 'learn' && x.key && x.met; }));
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
      out.push([x.id, x.time, x.job === 'relabel' ? '改標籤' : { print: '列印', reprint: '補印', tune: '微調' }[x.type] || x.type, x.machine, o.met, x.spec, o.color, o.k, o.cls, o.len, unit, o.qty, o.cnt, o.loose, o.remark, df, x.count, from, to, x.note, x.device, now, x.src, DEPT[x.dept] || '', x.loc]);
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

// 入庫寫法 → 選過的料號。同一種寫法只留最後選的那次
function saveLearn_(ss, items) {
  if (!items.length) return;
  const sh = tab_(ss, '學過料號', TABS.學過料號), at = {}, out = [];
  if (sh.getLastRow() > 1) sh.getRange(2, 1, sh.getLastRow() - 1, 4).getDisplayValues().forEach(function (r, i) { at[r[0]] = { row: i + 2, time: r[2] }; });
  items.forEach(function (x) {
    const k = String(x.key).slice(0, 500), row = [k, x.met, x.time, x.machine], old = at[k];
    if (old && old.time > x.time) return; // 重傳的舊紀錄不能蓋掉新的
    if (old && old.row) sh.getRange(old.row, 1, 1, 4).setValues([row.map(txt_)]);
    else if (old) out[old.i] = row;
    else { at[k] = { i: out.length, time: x.time }; out.push(row); return; }
    old.time = x.time;
  });
  append_(sh, out);
}

// 新電腦要機台號：NA、NB…，跳過用過的。同一台重問會拿到同一個（回覆斷掉也不會多佔）
function register_(b) {
  if (!/^[\w-]{8,60}$/.test(String(b.device || ''))) throw new Error('bad device');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet(), sh = tab_(ss, '機台', TABS.機台), rows = rows_(ss, '機台'), used = {};
    rows.forEach(function (r) { used[r[0].toUpperCase()] = true; });
    const mine = rows.filter(function (r) { return r[2] === b.device; }).pop();
    if (mine) return { ok: true, machine: mine[0] };
    const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // 沒有 I、O，跟 1、0 太像
    for (let i = 12; i < A.length; i++) for (let j = 0; j < A.length; j++) {
      const m = A[i] + A[j];
      if (used[m]) continue;
      append_(sh, [[m, '0', b.device, now_(), DEPT[b.dept] || '']]);
      SpreadsheetApp.flush();
      return { ok: true, machine: m };
    }
    throw new Error('no machine code left');
  } finally { lock.releaseLock(); }
}

// 同一個機台號被另一台電腦用過就警告
function touchMachine_(ss, b) {
  const sh = tab_(ss, '機台', TABS.機台), rows = rows_(ss, '機台');
  const now = Utilities.formatDate(new Date(), 'Asia/Ho_Chi_Minh', 'yyyy-MM-dd HH:mm:ss');
  for (let i = 0; i < rows.length; i++) {
    if (rows[i][0] !== b.machine) continue;
    const other = rows[i][2] && rows[i][2] !== b.device && !b.claim;
    const last = Math.max(Number(rows[i][1]) || 0, Number(b.last) || 0);
    sh.getRange(i + 2, 1, 1, 5).setValues([[b.machine, String(last), other ? rows[i][2] : txt_(b.device), now, other ? rows[i][4] : DEPT[b.dept] || rows[i][4]]]);
    return !!other;
  }
  append_(sh, [[b.machine, String(Number(b.last) || 0), b.device, now, DEPT[b.dept] || '']]);
  return false;
}

function reply_(fn) {
  let r;
  try { r = fn(); } catch (err) { r = { ok: false, error: String((err && err.message) || err) }; }
  return ContentService.createTextOutput(JSON.stringify(r)).setMimeType(ContentService.MimeType.JSON);
}
