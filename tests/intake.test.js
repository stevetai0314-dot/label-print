const test = require('node:test'), A = require('node:assert/strict'), I = require('../js/intake.js'), fake = require('./fake-gas.js'), seed = require('./fixture.js'), rows = require('./intake-fixture.js');
const K = '2026-12-23 09:00:00#1', o = (qty, cnt, loose = '', un = 1) => ({ met: 'C0500B1NNN1', color: 'A170', cls: '1', len: '27.5', un, qty, cnt, loose, df: [] });
const pr = (n, x, src = K) => ({ id: 'P-CZ' + n, type: 'print', machine: 'CZ', from: n, count: 1, time: '2026-12-23 12:00:00', o: x, src });
const post = (g, items) => { const r = g.post({ machine: 'CZ', device: 'd', last: 1, items }); A.equal(r.ok, true, r.error); return r; };
const get = (g, k = K) => g.pend().pend.find(r => r[0] == k);
test('碼長、品質、不良原因的寫法', () => {
  for (const [x, len, un] of [['27.5 YD (25M)', '27.5', 1], ['55 YD (50M)', '55', 1], ['1375Y', '1375', 1], ['225 M', '225', 2], ['73M', '73', 2], ['20 MM', '20', 4], ['', '', 0], ['abc', '', 0]]) A.deepEqual(I.parseLen(x), { len, un }, x);
  const c = ['AAA01']; A.equal(I.parseReason('A2-AAA01-沾污Đai dơ', 'A2', c), 'AAA01'); A.equal(I.parseReason('XVN', 'A1', c), ''); A.equal(I.parseReason('DAI VANG', 'A3', c), 'DAI VANG'); A.equal(I.parseReason('A2-ZZZ99', 'A2', c), 'ZZZ99', '不在清單的代碼也只留代碼'); A.equal(I.parseReason('ZZZ99.NHUOM DEN', 'A3', c), 'ZZZ99.NHUOM DEN'); A.equal(I.parseReason('Z1A09{DAI VANG}', 'A3', ['Z1A09']), 'Z1A09'); A.equal(I.parseReason('dai vang', 'A3', ['AAA01', 'DAI VANG']), 'DAI VANG'); A.equal(I.parseReason('', 'A3', c), '');
});
test('顏色：990、170 就是 A990、A170，不是特殊色', () => {
  const f = c => I.parseColor(c, ['A170', 'A990', 'C990'], ['QUV-990', '1234']);
  A.equal(f('990').color, 'A990'); A.equal(f('170').color, 'A170'); A.equal(f('A990').color, 'A990'); A.equal(f('C990').color, 'C990'); A.deepEqual(f('QUV-990'), { color: 'D000', k: 'QUV-990', isNew: false }); A.equal(f('1234').k, '1234');
});
test('還差的卷數換成箱數', () => {
  for (const [a, w] of [[[33, 10, 3], ['10', 3, '3']], [[5, 0, 0], ['5', 1, '']], [[3, 10, 3], ['3', 1, '']], [[13, 10, 3], ['10', 1, '3']], [[30, 10, 3], ['10', 3, '']], [[0, 10, 3], ['', 1, '']]]) { const r = I.boxesFor(...a); A.deepEqual([r.qty, r.cnt, r.loose], w); }
});
test('建議料號', () => {
  const P = ['C0250A1NNN1', 'C0250A1NNN5', 'C0250A1NNNX', 'C0250AANNN1', 'C0250A1FNN1', 'C0250A1N9S1023524', 'C1000A1NNN2', 'C1000A1NNN1', 'C0500B1YNN2', 'C0500B1NNN1', 'C0250A4NNN1', 'C1070A1NNN1', 'C1070A1NNNH', 'C1070AANNN1', 'C1070AANNNH', 'C1070B1NNNH', 'C0500B1MNN1', 'C0500BAMNN1', 'C1100MANNNX', 'C1100MANNN1', 'C0600A1NNNX', 'C1070A1NNNK'].map(m => ({ m, combos: [] })), s = (type, spec) => I.suggest({ type, spec, color: 'A170', len: '25 YD' }, P);
  A.deepEqual(s('NY', '25A'), ['C0250A1NNN1'], '有邊無邊都有，只列有邊'); A.deepEqual(s('TN', '25A'), ['C0250AANNN1']); A.deepEqual(s('NY', '25AFR'), ['C0250A1FNN1']); A.deepEqual(s('NY', '100AZ'), ['C1000A1NNN2']); A.deepEqual(s('NY', '100A'), ['C1000A1NNN1']); A.deepEqual(s('NY', '50B-Y2'), ['C0500B1YNN2']); A.deepEqual(s('NY', '50B-T'), ['C0500B1MNN1']); A.deepEqual(s('TN', '50B-T'), ['C0500BAMNN1']); A.deepEqual(s('NY', '50B'), ['C0500B1NNN1']); A.deepEqual(s('NY', '25S'), ['C0250A4NNN1']); A.deepEqual(s('NY', 'N107A'), ['C1070A1NNNH']); A.deepEqual(s('NY', '107A'), ['C1070A1NNN1'], '沒寫 N 就不列高緯密'); A.deepEqual(s('TN', '107A'), ['C1070AANNN1'], 'TN 沒有高緯密'); A.deepEqual(s('TN', 'N107A'), []); A.deepEqual(s('NY', 'N107B'), ['C1070B1NNNH']); A.deepEqual(s('TN', '110MT'), ['C1100MANNN1']); A.deepEqual(s('NY', '60A'), [], '只有無邊也不列'); A.deepEqual(s('NY', ''), []);
});
test('內銷外銷都列、開始日期以後的', () => {
  const g = fake(seed, rows()); A.deepEqual(g.pend().pend.map(r => r[0]), ['2026-12-23 08:00:00#1', K, '2026-12-23 09:00:00#2', '2026-12-23 10:00:00#1', '2026-12-23 11:00:00#1']); A.equal(get(g)[9], 33); A.deepEqual(g.pend().pend.map(r => r[17]), [1, 0, 0, 0, 0]);
  const x = (...a) => { const o = I.oneLabel(...a); return [o.qty, o.cnt, o.loose, o.remark]; };
  A.deepEqual(x(148, 70, 2), ['148', 1, '', '70*2+8=148']); A.deepEqual(x(200, 40, 5), ['200', 1, '', '40*5=200']); A.deepEqual(x(70, 70, 1), ['70', 1, '', '']); A.deepEqual(x(5, 0, 0), ['5', 1, '', '']); A.deepEqual(x(100, 10, 3), ['100', 1, '', ''], '加起來不等於總數就不寫算式');
});
test('加減對比；重傳不多扣；印滿的留 3 天做記號；改數量不會變新的', () => {
  const g = fake(seed, rows()); post(g, [pr(1, o('10', 2))]); post(g, [pr(1, o('10', 2))]); A.equal(get(g)[13], 20);
  post(g, [pr(2, o('500', 1, '', 4))]); A.equal(get(g)[13], 20, '片數不扣卷數');
  const day = n => new Date(Date.now() - n * 864e5).toISOString().slice(0, 19).replace('T', ' ');
  post(g, [{ ...pr(3, o('10', 1, '3')), time: day(1) }]); A.deepEqual([I.left(get(g)), I.done(get(g)), get(g)[15], get(g)[16]], [0, true, day(1).slice(0, 10) + get(g)[15].slice(10), 'CZ']);
  g.rows('入庫已印').forEach(r => { r[4] = day(4); }); A.equal(get(g), undefined, '超過 3 天不列'); g.rows('入庫已印').forEach(r => { r[4] = day(1); });
  g.intake[3][9] = '40'; A.equal(get(g)[9] - get(g)[13], 7); A.equal(g.rows('列印紀錄2026')[0][22], K); A.equal(g.wrote(), 0);
});
test('不用印、復原', () => {
  const g = fake(seed, rows()), s = (id, type) => ({ id, type, src: K, time: 'x' }); post(g, [s('a', 'skip')]); A.equal(get(g), undefined); post(g, [s('b', 'unskip')]); A.ok(get(g)); post(g, [s('a', 'skip')]); A.ok(get(g), '重傳舊的不能蓋掉復原'); A.equal(g.rows('列印紀錄2026').length, 0);
});
test('超過 3,000 筆：編號不變，切到一半的那一秒不列', () => {
  const r = Array.from({ length: 3500 }, (_, i) => rows.row(new Date(Date.UTC(2026, 11, 2) + Math.floor(i / 3) * 60000).toISOString().slice(0, 19).replace('T', ' '), 'NY', '25A', 'A170', 'A1', '27.5 YD', 10, 1, 0)), all = fake(seed, r.slice(0, 2999)).pend(), cut = fake(seed, r).pend();
  A.equal(all.more, false); A.equal(cut.more, true); A.ok(cut.pend.length >= 2997); const keys = new Set(all.pend.map(x => x[0])); A.ok(cut.pend.filter(x => x[0] <= all.pend.at(-1)[0]).every(x => keys.has(x[0]))); A.equal(new Set(cut.pend.map(x => x[0])).size, cut.pend.length);
});
test('沒設定、日期寫錯、沒權限都有說明', () => {
  const none = fake(seed); A.equal(none.pend().pend, null);
  const g = fake(seed, rows()), S = g.tabs['設定'].d; S[2][1] = '2026/12/1'; A.equal(g.pend().pend.length, 5); S[2][1] = '下週'; A.match(g.pend().pendErr, /待印開始日期/); S[2][1] = '2026-12-01'; S[1][1] = 'OTHER'; A.match(g.pend().pendErr, /no access/); A.ok(g.get('CZ').lists.parts.length);
});
test('舊的試算表重跑 setup 會補欄位、不蓋設定', () => {
  const g = fake(seed, rows()), h = g.tabs['列印紀錄2026'] || (post(g, [pr(1, o('1', 1))]), g.tabs['列印紀錄2026']); h.d[0].length = 22; g.setup(); A.equal(h.d[0][22], '入庫編號'); A.equal(g.tabs['設定'].d[2][1], '2026-12-01'); A.equal(g.tabs['設定'].d.length, 3);
});
