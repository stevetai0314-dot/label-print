const test = require('node:test'), A = require('node:assert/strict');
const E = require('../js/engine.js'), fake = require('./fake-gas.js'), seed = require('./fixture.js');
const O = x => ({ met: 'C0250AANNN1', color: 'A170', k: '', cls: '1', len: '27.5', un: 1, qty: '10', cnt: 1, loose: '', remark: '', df: Array.from({ length: 8 }, () => ['', '']), ...x });
const item = (n, x = {}) => ({ id: 'P-CZ' + n, type: 'print', machine: 'CZ', device: 'd1', from: n, count: 1, time: '2026-12-23 10:00:00', spec: '25 ATN', o: O(x) });
const post = (g, items, x = {}) => g.post({ machine: 'CZ', device: 'd1', last: 37000, items, ...x });

test('大字寫法', () => {
  for (const [m, w] of Object.entries({ C0250A1NNN1: '25 A', C0250B1NNN1: '25 B', C0250AANNN1: '25 ATN', C0250BANNNX: '25 BTNX', C0500A1NNNX: '50 AX', C0500A1NNNH: '50 AH', C0500A1NNNK: '50 AHX', C1000A1NNN2: '100 AZ', C0250A1YNN1: '25 A-UV', C0250A1YNN2: '25 A-PY', C0250A1YNNX: '25 AX-PY', C0250A1FNN1: '25 A-F', C0250A1WNN1: '25 A-W', C0250A1SNN1: '25 A-S', C1070A1LNN1: '107 A-L', C0250A1MNN1: '25 A-M', C0250A1N9S1023524: '25 A-SL' })) A.equal(E.specText(m), w, m);
});
test('QR 欄位', () => {
  A.equal(E.qrText(O({ color: 'D000', k: '1234' }), '10', 'CZ37001'), 'C0250AANNN1;D000;1;27.5;1;10;K=1234;;MTIzNA==;CZ37001;');
  A.equal(E.qrText(O(), '10', 'CZ37001'), 'C0250AANNN1;A170;1;27.5;1;10;1;;;CZ37001;');
  const o = O({ df: [['AAA01', ''], ['', '']] });
  A.equal(E.qrText(o, '3', 'X1'), 'C0250AANNN1;A170;1;27.5;1;3;1;;;AAA01;3;X1;');
  A.match(E.qrText(O({ df: [['帶子破洞|Đai bị rách', '10']] }), '10', 'X1'), /^[\x20-\x7e]*;T=[\w+/=]+\|Dai bi rach;10;X1;$/);
});
test('一張只寫一種瑕疵：混瑕疵的箱子拆成一種一張', () => {
  const o = O({ qty: '10', cnt: 2, df: [['A', '6'], ['', ''], ['B', '4']] }), l = E.perDefect(o);
  A.deepEqual(l.map(x => [x.qty, x.cnt, E.defects(x)]), [['6', 2, [['A', '']]], ['4', 2, [['B', '']]]]);
  A.match(E.qrText(l[1], l[1].qty, 'X2'), /;27\.5;1;4;1;;;B;4;X2;$/); A.equal(E.sheetCount(o), 4);
  for (const df of [[['A', '']], [['', '']]]) { const p = O({ cnt: 3, loose: '3', df }); A.deepEqual(E.perDefect(p), [p]); A.equal(E.sheetCount(p), 4); }
});
test('分箱與瑕疵數量', () => {
  A.deepEqual(E.boxes(O({ cnt: 3, loose: '3' })), ['10', '10', '10', '3']);
  A.deepEqual(E.missing(O({ qty: '20', df: [['A', '10'], ['B', '9']] })), ['short']);
  A.deepEqual(E.missing(O({ qty: '20', df: [['A', '10'], ['B', '11']] })), ['more1']);
  A.deepEqual(E.missing(O({ qty: '20', df: [['A', '10'], ['B', '10']] })), []);
  A.deepEqual(E.missing(O({ loose: '3', df: [['A', '5'], ['B', '5']] })), ['split']);
  A.deepEqual(E.missing(O({ color: 'D000' })), ['kn']);
  for (const q of ['0', '-1', '1.5', 'abc', '']) A.deepEqual(E.missing(O({ qty: q })), ['qty']);
});
test('重傳不會重複寫', () => {
  const g = fake(seed), y = '列印紀錄2026';
  A.deepEqual(post(g, [item(37001), item(37002)]).saved, ['P-CZ37001', 'P-CZ37002']);
  A.equal(post(g, [item(37002), item(37003)]).ok, true);
  A.deepEqual(g.rows(y).map(r => r[0]), ['P-CZ37001', 'P-CZ37002', 'P-CZ37003']);
});
test('0123 保留 0，公式變文字', () => {
  const g = fake(seed);
  A.equal(post(g, [item(1, { color: 'D000', k: '0123', remark: '=IMPORTXML("x")' })]).ok, true);
  const r = g.rows('列印紀錄2026')[0];
  A.equal(r[7], '0123'); A.equal(r[14], '=IMPORTXML("x")'); A.equal(r[17], 'CZ1');
});
test('跨年分頁、超過 1000 列', () => {
  const g = fake(seed);
  A.equal(post(g, [{ ...item(5), time: '2027-01-02 08:00:00' }]).ok, true);
  A.equal(g.rows('列印紀錄2027').length, 1);
  for (let k = 0; k < 12; k++) A.equal(post(g, Array.from({ length: 100 }, (_, i) => item(100 + k * 100 + i))).ok, true);
  A.equal(g.rows('列印紀錄2026').length, 1200);
});
test('同機台號兩台電腦會警告', () => {
  const g = fake(seed);
  A.equal(post(g, []).conflict, false); A.equal(post(g, []).conflict, false);
  A.equal(post(g, [], { device: 'd2' }).conflict, true); A.equal(post(g, []).conflict, false);
  A.equal(post(g, [], { device: 'd2', claim: true }).conflict, false); A.equal(post(g, []).conflict, true);
});
test('最後號碼只會變大', () => { const g = fake(seed); post(g, [], { last: 500 }); post(g, [], { last: 20 }); A.equal(g.get('CZ').last, 500); A.equal(g.get('ZZ').last, 0); });
test('新色號不重複、停用的不給', () => {
  const g = fake(seed), c = (id, k) => ({ id, type: 'color', k, who: 'A', time: '2026-12-23' });
  post(g, [c('c1', 'NEW-1'), c('c2', 'new 1'), c('c3', 'XO55')]);
  A.equal(g.rows('顏色').filter(r => /NEW|55/i.test(r[0])).length, 3);
  const l = g.get('CZ').lists; A.ok(l.colors.some(x => x[0] == 'NEW-1')); A.ok(!l.colors.some(x => x[0] == 'OLD-1')); A.ok(!l.parts.some(x => x[0] == 'C0300A1NNN1')); A.ok(l.colors.some(x => x[0] == '0123'));
});
test('記住入庫寫法的料號：同一種寫法只留最後一次，重傳舊的不會蓋掉', () => {
  const g = fake(seed), l = (id, met, time) => ({ id, type: 'learn', key: 'TN 305B-E', met, time });
  post(g, [l('l1', 'C0250AANNN1', '2026-12-23 10:00:00')]); post(g, [l('l2', 'C0500B1NNN1', '2026-12-23 11:00:00')]); post(g, [l('l1', 'C0250AANNN1', '2026-12-23 10:00:00')]);
  A.deepEqual(g.get('CZ').lists.learn, [['TN 305B-E', 'C0500B1NNN1']]); A.equal(g.rows('學過料號').length, 1); A.equal(g.rows('列印紀錄2026').length, 0);
});
test('新組合只記一次', () => { const g = fake(seed), n = g.rows('印過組合').length; post(g, [item(1), item(2, { cls: '3' }), item(3, { cls: '3' })]); A.equal(g.rows('印過組合').length, n + 1); });
test('壞資料回錯誤', () => { const g = fake(seed); A.equal(g.post('{').ok, false); A.equal(post(g, [], { machine: '=1' }).ok, false); A.equal(post(g, Array(101).fill(item(1))).ok, false); });
test('用過的機台：分得出這台和別台，不給裝置碼', () => {
  const g = fake(seed), reg = d => g.post({ register: true, device: d, dept: 'wh' }).machine; reg('device-01'); reg('device-02');
  const r = g.get('NB', 'device-01'); A.deepEqual(r.machines.map(m => [m[0], m[1], m[3], m[4]]), [['NA', 0, '倉庫', 1], ['NB', 0, '倉庫', 2]]);
  A.doesNotMatch(JSON.stringify(r), /device-0/); A.deepEqual(g.get('', '').machines.map(m => m[4]), [2, 2]);
});
test('自動機台號：跳過用過的，同一台重問拿到同一個', () => {
  const g = fake(seed), reg = (device, dept = 'wh') => g.post({ register: true, device, dept }).machine;
  post(g, [], { machine: 'NA' }); A.equal(reg('device-01'), 'NB'); A.equal(reg('device-02'), 'NC'); A.equal(reg('device-01'), 'NB'); A.equal(g.post({ register: true }).ok, false);
  A.equal(g.post({ machine: 'NB', device: 'device-01', dept: 'wh', last: 5, items: [] }).conflict, false); A.equal(g.get('NB').last, 5);
});
