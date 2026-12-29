const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), { start, readSheets } = require('./browser.js'), seed = require('./fixture.js'), rows = require('./intake-fixture.js');
test('待印清單', { timeout: 80000 }, async t => {
  const T = await start(seed, rows()), { click, val, txt, go } = T, K = '2026-12-23 09:00:00#1'; let p; fs.mkdirSync(__dirname + '/out', { recursive: true });
  const row = k => `[data-p="${k}"]`, n = () => p.$$eval('#pl .r', e => e.length), sync = async () => { await click(p, '#sync'); await new Promise(r => setTimeout(r, 400)); await T.synced(p); };
  try {
    p = await T.open(); await T.setup(p); await p.waitForSelector(row(K));
    await t.test('列出內銷 4 筆，可以搜尋', async () => {
      A.equal(await n(), 4); A.equal(await txt(p, '#pc'), '5'); A.deepEqual(await p.$$eval('#kf button', e => e.map(b => b.textContent)), ['全部 5', '內銷 4', '外銷 1']); A.match(await txt(p, row(K)), /10 × 3 ＋ 3 r/); A.match(await txt(p, row('2026-12-23 09:00:00#2')), /5 r/); A.doesNotMatch(await txt(p, '#pl'), /差/); await val(p, '#pq', '50b tran'); A.equal(await n(), 1); await val(p, '#pq', '107m'); A.equal(await n(), 1); await val(p, '#pq', ''); A.equal(await n(), 4);
    });
    await t.test('點一筆：全部帶入，料號不自動選', async () => {
      await click(p, row(K)); A.equal(await txt(p, '#so'), '1234'); A.equal(await txt(p, '#sl'), '27.5 yd'); A.deepEqual(await p.evaluate(() => ['qty', 'cnt', 'loose', 'part'].map(i => document.getElementById(i).value)), ['10', '3', '3', '']); A.match(await txt(p, '#print'), /還缺：規格/); A.match(await txt(p, '#from'), /Trần Văn/);
      A.equal(await p.evaluate(() => document.activeElement.dataset.sg), 'C0500B1NNN1'); await p.screenshot({ path: __dirname + '/out/pending.png' });
    });
    await t.test('先印 2 箱：差 13 r；再點只帶剩下的；印完消失', async () => {
      await click(p, '[data-sg=C0500B1NNN1]'); A.equal(await txt(p, '#so'), '1234'); A.match(await txt(p, '#from'), /剛好/); await val(p, '#cnt', '2'); await val(p, '#loose', ''); A.match(await txt(p, '#from'), /還有 13 r 要印/); await go(p);
      A.equal(await p.$eval('#from', e => e.hidden), true); A.match(await txt(p, row(K)), /10 × 1 ＋ 3 r/); A.doesNotMatch(await txt(p, '#pl'), /差/); await sync(); A.match(await txt(p, row(K)), /10 × 1 ＋ 3 r/); A.doesNotMatch(await txt(p, '#pl'), /差/);
      await click(p, row(K)); await click(p, '[data-sg=C0500B1NNN1]'); A.match(await txt(p, '#print'), /列印 2 張/); await go(p); await sync(); A.equal(await n(), 3);
      A.deepEqual((await readSheets(p)).map(s => s.qr[0].split(';').slice(0, 7).join(';')), ['C0500B1NNN1;D000;1;27.5;1;10;K=1234', 'C0500B1NNN1;D000;1;27.5;1;3;K=1234']);
    });
    await t.test('印完就從待印移到印過的，搜尋時會提示；補印號碼不變；要印新的才給新號', async () => {
      const mark = async () => { A.equal(await txt(p, '#pc'), '4'); A.equal(await n(), 3); A.equal(await p.$(row(K)), null); A.equal(await p.$eval('#rl .r [data-dn]', e => e.dataset.dn), K); A.equal(await p.$$eval('#rl .r', e => e.length), 1, '同一筆不能列兩次'); A.match(await txt(p, '#rl .r'), /10 × 3 ＋ 3 r[\s\S]*CZ[\s\S]*應該印過了/); };
      await mark(); await val(p, '#pq', '50b 1234'); A.equal(await n(), 0); A.match(await txt(p, '#ph'), /印過的有 1 筆：50B 1234.*CZ/); await p.screenshot({ path: __dirname + '/out/hint.png' }); await click(p, '#ph [data-tab]'); A.equal(await p.$eval('#pend', e => e.hidden), true); A.equal(await p.$eval('#rl', e => e.hidden), false); await p.screenshot({ path: __dirname + '/out/printed.png' }); await val(p, '#pq', '999'); A.match(await txt(p, '#rl'), /找不到/); await val(p, '#pq', ''); A.equal(await p.$eval('#ph', e => e.hidden), true); await click(p, '.tabs [data-tab=pend]'); await p.reload(); await p.waitForSelector('body[data-ready]'); await sync(); await mark();
      const did = `[data-dn="${K}"]`, nx = await txt(p, '#nx'); await click(p, did); await p.waitForSelector('[data-old]'); await p.screenshot({ path: __dirname + '/out/printed-ask.png' }); A.match(await txt(p, '#dlg'), /CZ 在 .*按過列印/); A.equal(await p.$$eval('[data-old]', e => e.length), 2); A.equal(await p.$eval('#from', e => e.hidden), true);
      await click(p, '[data-old="0"]'); await p.waitForSelector('#go'); await p.$$eval('#dlg [data-n]', e => e.forEach(b => b.classList.contains('on') || b.click())); await click(p, '#go'); await p.waitForFunction(() => window.prints == 1); A.equal((await readSheets(p))[0].qr[0].split(';').at(-2), 'CZ37001'); A.equal(await txt(p, '#nx'), nx); await sync(); await mark();
      await click(p, did); await p.waitForSelector('[data-new]'); await click(p, '[data-new]'); A.deepEqual(await p.evaluate(() => ['qty', 'cnt', 'loose'].map(i => document.getElementById(i).value)), ['10', '3', '3']); await click(p, '[data-sg=C0500B1NNN1]'); await go(p); A.notEqual(await txt(p, '#nx'), nx); await sync(); await mark();
    });
    await t.test('別台印的：看得到是哪台，只能到那台補印', async () => {
      const c = await T.open(await T.br.createBrowserContext()); await T.setup(c, 'CY', '1'); await c.waitForSelector(`[data-dn="${K}"]`); await click(c, `[data-dn="${K}"]`); await c.waitForSelector('[data-new]'); A.match(await txt(c, '#dlg'), /請到機台 CZ/); A.equal(await c.$('[data-old]'), null); await c.browserContext().close(); await p.bringToFront();
    });
    await t.test('印完再印別的，不會扣到入庫', async () => { await val(p, '#qty', '7'); await go(p); await sync(); A.equal(T.gas.rows('列印紀錄2026').at(-1)[22] || '', ''); });
    await t.test('外銷：整筆一張、總數、備註寫算式；印完算式不留給下一張', async () => {
      const X = '2026-12-23 08:00:00#1'; await click(p, '.tabs [data-tab=pend]'); A.equal(await p.$(row(X)), null); await click(p, '[data-kind=ex]'); A.equal(await n(), 1); A.equal(await txt(p, '#pl .r.ex .tag'), '外銷');
      const f = () => p.evaluate(() => ['qty', 'cnt', 'loose', 'remark'].map(i => document.getElementById(i).value)); await click(p, row(X)); A.deepEqual(await f(), ['33', '1', '', '10*3+3=33']); A.match(await txt(p, '#qs'), /整筆印一張/);
      await val(p, '#qty', '20'); A.deepEqual(await f(), ['20', '1', '', '']); await click(p, row(X)); await click(p, '[data-sg=C0500B1NNN1]'); A.match(await txt(p, '#print'), /列印 1 張/); await p.screenshot({ path: __dirname + '/out/export.png' });
      await go(p); const s = await readSheets(p); A.equal(s.length, 1); A.match(s[0].qr[0], /^C0500B1NNN1;A170;1;27\.5;1;33;1;;;CZ\d+;$/); A.match(s[0].text, /10\*3\+3=33/); A.deepEqual(s[0].over, []); A.deepEqual(await f(), ['', '1', '', '']);
      await sync(); A.equal(await n(), 0); A.match(await txt(p, '#pm'), /外銷沒有要印的/); A.equal(await p.$eval(`#rl [data-dn="${X}"]`, e => e.parentNode.className), 'r ex'); await click(p, '[data-kind=all]'); A.equal(await n(), 3); await click(p, '[data-kind=in]'); A.equal(await n(), 3);
    });
    await t.test('品檢號碼：從入庫帶進標籤，QR 不變；印完或取消對應就拿掉；舊的入庫人員不印', async () => {
      const L = '27.5 YD (25M)', at = '2026-12-23 12:00:00', q = i => `${at}#${i}`, lab = () => p.$eval('#label', e => e.querySelector('[data-f=qc]')?.textContent ?? null);
      T.gas.intake.push(rows.row(at, 'NY', '50B', 'A170', 'A1', L, 70, 3, 0, { staff: '00516' }), rows.row(at, 'NY', '50B', 'A170', 'A3', L, 70, 2, 8, { staff: '00623', cust: 'CUST-X', why: 'A2-AAA01-x' }), rows.row(at, 'NY', '50B', 'A170', 'A1', L, 5, 1, 0, { staff: 'Test 00516' }));
      await sync(); await p.waitForSelector(row(q(1))); await click(p, row(q(3))); await click(p, '[data-sg=C0500B1NNN1]'); A.equal(await lab(), null);
      await click(p, row(q(1))); await click(p, '[data-sg=C0500B1NNN1]'); A.equal(await lab(), 'QC 00516'); await click(p, '[data-ul]'); A.equal(await lab(), null);
      await click(p, row(q(1))); await click(p, '[data-sg=C0500B1NNN1]'); await go(p); let s = await readSheets(p); A.equal(s.length, 3); for (const x of s) { A.match(x.text, /QC 00516/); A.match(x.qr[0], /^C0500B1NNN1;A170;1;27\.5;1;70;1;;;CZ\d+;$/); A.deepEqual(x.over, []); } A.equal(await lab(), null);
      await click(p, '[data-kind=all]'); await click(p, row(q(2))); await click(p, '[data-sg=C0500B1NNN1]'); await go(p); s = await readSheets(p); A.equal(s.length, 1); A.match(s[0].text, /70\*2\+8=148[\s\S]*QC 00623/); A.match(s[0].qr[0], /;148;1;;;AAA01;148;CZ\d+;$/); A.equal(s[0].qr[0], s[0].qr[1]); A.deepEqual(s[0].over, []);
      await sync(); for (const i of [1, 2]) T.gas.intake.pop(); T.gas.intake.pop(); await sync(); await click(p, '[data-kind=in]');
    });
    await t.test('同步後內容沒變就不重畫，按到一半不會落空', async () => {
      await p.evaluate(() => { window.keep = [...document.querySelectorAll('#pl button, #rl button')]; }); await sync(); await sync(); await new Promise(r => setTimeout(r, 300));
      A.ok(await p.evaluate(() => window.keep.length > 4 && window.keep.every(b => b.isConnected)));
    });
    await t.test('有瑕疵、只有餘數：一箱 5 r', async () => {
      await click(p, row('2026-12-23 09:00:00#2')); await click(p, '[data-sg=C0250AANNN1]'); A.match(await txt(p, '#print'), /列印 1 張/); await go(p); const [s] = await readSheets(p); A.match(s.qr[0], /^C0250AANNN1;A170;3;27\.5;1;5;1;;;AAA01;5;CZ/);
    });
    await t.test('清單沒有的色號：提醒並一鍵新增', async () => {
      await click(p, row('2026-12-23 10:00:00#1')); A.match(await txt(p, '#from'), /沒有色號 KM-77/); A.equal(await txt(p, '#sl'), '1375 yd'); await click(p, '[data-nk]'); await p.waitForSelector('#nw'); await p.type('#nw', 'Test'); await click(p, '#ns'); await p.waitForFunction(() => document.querySelector('#so').textContent == 'KM-77'); A.equal(await p.$('[data-nk]'), null);
      await val(p, '#qty', '9'); A.match(await txt(p, '#from'), /多 7 r/); await click(p, '[data-color=A170]'); A.match(await txt(p, '#from'), /不一樣/); await click(p, '[data-ul]'); A.equal(await p.$eval('#from', e => e.hidden), true);
    });
    await t.test('對不出料號會說', async () => { await click(p, row('2026-12-23 11:00:00#1')); A.match(await txt(p, '#from'), /對不出/); A.equal(await txt(p, '#sl'), '73 M'); });
    await t.test('點選料號就記住，不用印；下次排第一個，但不自動選', async () => {
      await p.evaluate(() => { window.prints = 0; }); const k = '2026-12-23 11:00:00#1', logs = T.gas.rows('列印紀錄2026').length;
      T.ctl.down = true; await click(p, row(k)); await T.part(p, 'C0250AANNN1'); await p.waitForFunction(() => /已記住/.test(document.querySelector('#toast').textContent));
      await click(p, '[data-ul]'); await click(p, row(k)); const first = () => p.evaluate(() => { const b = document.querySelector('#from [data-sg]'); return [b?.dataset.sg, /上次選/.test(b?.textContent), document.querySelector('#part').value]; });
      A.deepEqual(await first(), ['C0250AANNN1', true, '']);
      T.ctl.down = false; await sync(); A.deepEqual(T.gas.rows('學過料號').filter(r => r[0] == 'NY 107MT').map(r => r[1]), ['C0250AANNN1']);
      await p.reload(); await p.waitForSelector('body[data-ready]'); await sync(); await click(p, row(k)); A.deepEqual(await first(), ['C0250AANNN1', true, '']);
      A.equal(T.gas.rows('列印紀錄2026').length, logs); A.equal(await p.evaluate(() => window.prints), 0); await click(p, '[data-ul]');
    });
    await t.test('從入庫點進來，找料號不會出現無邊、高緯密、進口貨；自己印的還找得到', async () => {
      const find = async () => { await p.focus('#part'); await val(p, '#part', '25 ATN'); return p.$$eval('#pp button', e => e.map(b => b.textContent.match(/C\d{4}\w{6}/)[0])); };
      await click(p, row('2026-12-23 11:00:00#1')); const a = await find(); A.ok(a.includes('C0250AANNN1')); A.ok(!a.includes('C0250AANNNX')); A.ok(!a.includes('C0250AANNNH')); A.ok(!a.includes('C0250AANNN5'));
      await click(p, '[data-ul]'); A.ok((await find()).includes('C0250AANNNX')); await click(p, '#clear');
      await T.part(p, 'C0250AANNN5'); await click(p, '[data-color=A170]'); await click(p, '[data-len="27.5,1"]'); await val(p, '#qty', '20'); await go(p); const [z] = await readSheets(p); A.match(z.qr[0], /^C0250AANNN5;A170;1;27\.5;1;20;/); A.match(z.text, /25 ATN/); A.match(z.text, /(^|\n)5(\n|$)/); await sync(); A.equal(T.gas.rows('列印紀錄2026').at(-1)[22] || '', '');
    });
    await t.test('用標籤找：進口＋帶別＋寬度，不用打字；從入庫點進來不顯示', async () => {
      const fl = (k, v) => click(p, `[data-fk=${k}][data-fv="${v}"]`), opts = k => p.$$eval(`[data-fk=${k}]`, e => e.map(b => b.dataset.fv)), res = () => p.$$eval('#flt [data-sg]', e => e.map(b => b.dataset.sg));
      await click(p, '#clear'); A.equal(await p.$eval('#pp', e => e.hidden), true, '沒打字時下拉不能蓋住標籤'); A.deepEqual(await res(), []); await fl('kind', 'in'); A.deepEqual(await opts('face'), ['AA']); A.deepEqual(await opts('w'), ['25']); await fl('face', 'AA'); await fl('w', '25'); A.deepEqual(await res(), ['C0250AANNN5']);
      A.equal(await p.$eval('#part', e => e.value), '', '只剩一個也不自動選'); await click(p, '#flt [data-sg=C0250AANNN5]'); A.match(await txt(p, '#pn'), /^C0250AANNN5/); A.deepEqual(await res(), []);
      await click(p, '[data-fr]'); A.deepEqual(await res(), ['C0250AANNN5']); await fl('kind', 'in'); await fl('kind', 'no'); A.deepEqual(await res(), ['C0250AANNNX']);
      await click(p, '#clear'); A.deepEqual(await res(), []); await click(p, row('2026-12-23 11:00:00#1')); A.equal(await p.$eval('#flt', e => e.hidden), true); await click(p, '#clear');
    });
    await t.test('瑕疵標籤有中文和越南文；清單沒有的會提醒', async () => {
      await click(p, '#clear'); await click(p, row('2026-12-23 11:00:00#1')); await p.$eval('#more', e => { e.open = true; }); await val(p, '#d0', 'AAA02'); await p.focus('#d0'); await p.keyboard.press('Enter'); await p.waitForFunction(() => /AAA02/.test(document.querySelector('#dc0').textContent));
      const lab = await txt(p, '#label'); A.match(lab, /接頭多/); A.match(lab, /Nhiều đầu nối/); A.equal(await txt(p, '#dw'), '');
      await click(p, '[data-rm="0,0"]'); await val(p, '#d0', 'ZZZ99'); await p.focus('#d0'); await p.keyboard.press('Enter'); await p.waitForFunction(() => /ZZZ99/.test(document.querySelector('#dc0').textContent)); A.match(await txt(p, '#dw'), /ZZZ99.*缺中文/); await val(p, '#d0', '有氣泡 Có bọt khí'); await p.focus('#d0'); await p.keyboard.press('Enter'); await p.waitForFunction(() => /有氣泡/.test(document.querySelector('#label').textContent)); A.match(await txt(p, '#label'), /ZZZ99/); A.match(await txt(p, '#label'), /bọt khí/); A.equal(await txt(p, '#dw'), '', '自己打了中越文就不用提醒'); await click(p, '#clear'); A.equal(await txt(p, '#dw'), '');
    });
    await t.test('斷網也能按不用印、可以復原', async () => {
      const k = '2026-12-23 11:00:00#1', b = `[data-sk="${k}"]`; T.ctl.down = true; await click(p, b); await p.waitForSelector(b + '[data-un]'); A.equal(await p.$eval('#from', e => e.hidden), true); await click(p, b); await p.waitForSelector(b + ':not([data-un])'); await click(p, b); await p.waitForSelector(b + '[data-un]');
      T.ctl.down = false; await sync(); A.ok(!T.gas.pend().pend.some(r => r[0] == k)); await p.reload(); await p.waitForSelector('body[data-ready]'); await sync(); A.equal(await p.$(row(k)), null);
    });
    await t.test('按更新會顯示更新中；切回網頁自動更新，不用按', async () => {
      const add = at => T.gas.intake.push(rows.row(at, 'NY', '25A', 'A170', 'A1', '27.5 YD (25M)', 10, 1, 0)); add('2026-12-23 13:00:00');
      T.ctl.slow = 400; await click(p, '#sync'); A.equal(await txt(p, '#sync'), '更新中…'); A.equal(await p.$(row('2026-12-23 13:00:00#1')), null); await T.synced(p); T.ctl.slow = 0; A.ok(await p.$(row('2026-12-23 13:00:00#1'))); A.equal(await txt(p, '#sync'), '● 剛剛已同步');
      add('2026-12-23 14:00:00'); await p.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); await p.waitForSelector(row('2026-12-23 14:00:00#1'));
      T.ctl.down = true; await click(p, '#sync'); await p.waitForFunction(() => /連不上/.test(document.querySelector('#sync').textContent)); T.ctl.down = false; await sync();
    });
    await t.test('新的入庫會自己出現；完全沒寫到入庫紀錄', async () => { T.gas.intake.push(rows.row('2026-12-23 15:00:00', 'NY', '25A', 'A170', 'A1', '27.5 YD (25M)', 40, 1, 8)); await sync(); await p.waitForSelector(row('2026-12-23 15:00:00#1')); A.equal(T.gas.wrote(), 0); A.deepEqual(T.errors, []); });
  } catch (e) { if (p) await p.screenshot({ path: __dirname + '/out/fail-pending.png' }); throw e; } finally { await T.stop(); }
});
