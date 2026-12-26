// 假的 Google Sheets，用來直接執行真正的 gas/Code.gs
const fs = require('fs'), path = require('path');
class Range {
  constructor(sh, r, c, h, w) { Object.assign(this, { sh, r, c, h, w }); }
  setNumberFormat() { return this; }
  setValues(v) {
    if (v.length !== this.h || v.some(x => x.length !== this.w)) throw new Error('size mismatch');
    if (this.r + this.h - 1 > this.sh.max) throw new Error('out of rows');
    v.forEach((row, i) => { const t = this.sh.d[this.r - 1 + i] ||= []; row.forEach((x, j) => { x = String(x ?? ''); if (x[0] === '=') throw new Error('formula written: ' + x); t[this.c - 1 + j] = x[0] === "'" ? x.slice(1) : x; }); });
    return this;
  }
  getValues() { return Array.from({ length: this.h }, (_, i) => Array.from({ length: this.w }, (_, j) => { const v = (this.sh.d[this.r - 1 + i] || [])[this.c - 1 + j] ?? ''; return this.sh.dates && this.c + j === 1 && v ? new Date(v.replace(' ', 'T') + 'Z') : v; })); }
  getDisplayValues() { return Array.from({ length: this.h }, (_, i) => Array.from({ length: this.w }, (_, j) => String((this.sh.d[this.r - 1 + i] || [])[this.c - 1 + j] ?? ''))); }
}
class Sheet {
  constructor() { this.d = []; this.max = 1000; }
  getLastRow() { let n = this.d.length; while (n && !(this.d[n - 1] || []).some(Boolean)) n--; return n; }
  getMaxRows() { return this.max; }
  getMaxColumns() { return this.cols ?? 26; }
  insertColumnsAfter(_, n) { this.cols = this.getMaxColumns() + n; }
  insertRowsAfter(_, n) { this.max += n; }
  getRange(r, c, h = 1, w = 1) { if (h < 1 || w < 1) throw new Error('empty range'); if (c + w - 1 > this.getMaxColumns()) throw new Error('out of columns'); return new Range(this, r, c, h, w); }
  setFrozenRows() {}
}
module.exports = function fakeGas(seed = {}, intake = null) {
  const tabs = {}, ss = { getSheetByName: n => tabs[n] || null, insertSheet: n => tabs[n] = new Sheet() };
  const inSheet = new Sheet(); inSheet.dates = true; if (intake) { inSheet.max = 1e6; inSheet.d = [['入表日期'], ...intake]; }
  let wrote = 0; for (const f of ['getRange']) { const g = inSheet[f]; inSheet[f] = function (...a) { const r = g.apply(this, a); r.setValues = () => { wrote++; throw new Error('intake is read only'); }; return r; }; }
  const env = {
    SpreadsheetApp: { openById: id => { if (id !== 'INTAKE_ID') throw new Error('no access'); return { getSheetByName: n => n === '入庫紀錄' ? inSheet : null }; }, getActiveSpreadsheet: () => ss, flush() {} },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    Utilities: { formatDate: d => d.toISOString().slice(0, 19).replace('T', ' ') },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ s, setMimeType() { return this; } }) }
  };
  const src = fs.readFileSync(path.join(__dirname, '../gas/Code.gs'), 'utf8');
  const g = new Function(...Object.keys(env), src + ';return{setup,doGet,doPost}')(...Object.values(env));
  g.setup();
  if (intake) tabs['設定'].getRange(2, 1, 2, 2).setValues([['入庫試算表網址', 'https://docs.google.com/spreadsheets/d/INTAKE_ID/edit'], ['待印開始日期', '2026-12-01']]);
  for (const [n, rows] of Object.entries(seed)) { tabs[n].max = Math.max(1000, rows.length + 10); if (rows.length) tabs[n].getRange(2, 1, rows.length, rows[0].length).setValues(rows); }
  return {
    tabs, intake: inSheet.d, wrote: () => wrote, setup: g.setup, pend: () => JSON.parse(g.doGet({ parameter: { p: '1' } }).s), rows: n => (tabs[n]?.d || []).slice(1),
    get: (m, d) => JSON.parse(g.doGet({ parameter: { m, d } }).s),
    post: b => JSON.parse(g.doPost({ postData: { contents: typeof b === 'string' ? b : JSON.stringify(b) } }).s)
  };
};
