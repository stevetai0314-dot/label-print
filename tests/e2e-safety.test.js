const test = require('node:test'), A = require('node:assert/strict'), { start } = require('./browser.js'), seed = require('./fixture.js');
const wait = ms => new Promise(r => setTimeout(r, ms));
test('斷網與號碼', { timeout: 120000 }, async t => {
  const T = await start(seed), { part, click, val, txt, go } = T, log = () => T.gas.rows('列印紀錄2026');
  const fill = async (p, q = '1') => { await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', q); };
  let p;
  try {
    p = await T.open(); await T.setup(p); await T.synced(p);
    await t.test('斷網照印，恢復後補傳', async () => {
      T.ctl.down = true; await fill(p); await go(p); await fill(p); await go(p);
      await p.waitForFunction(() => /待上傳 2/.test(document.querySelector('#sync').textContent)); A.equal(log().length, 0);
      T.ctl.down = false; await click(p, '#sync'); await T.synced(p); A.equal(log().length, 2);
    });
    await t.test('寫入後回覆斷掉，重傳不重複', async () => {
      T.ctl.loseReply = true; await fill(p); await go(p); await p.waitForFunction(() => /待上傳 1/.test(document.querySelector('#sync').textContent) && /連不上/.test(document.querySelector('#sync').textContent));
      A.equal(log().length, 3); A.ok(T.ctl.posts > 3); T.ctl.loseReply = false; await click(p, '#sync'); await T.synced(p); A.equal(log().length, 3);
    });
    await t.test('兩個視窗同時印，號碼不重複', async () => {
      const b = await T.open(); await part(b, '25 ATN'); await p.bringToFront(); await fill(p); await click(b, '[data-color=A170]');
      for (let i = 0; i < 6; i++) { await Promise.all([p, b].map(x => val(x, '#qty', '2'))); const n = await Promise.all([p, b].map(x => x.evaluate(() => window.prints))); await Promise.all([p, b].map(x => click(x, '#print'))); await Promise.all([p, b].map((x, j) => x.waitForFunction(n => window.prints > n, { polling: 50 }, n[j]))); await wait(150); }
      await click(p, '#sync'); await click(b, '#sync'); for (let i = 0; i < 50 && log().length < 15; i++) await wait(100);
      const c = log().map(r => r[17]); A.equal(c.length, 15); A.equal(new Set(c).size, 15); await b.close();
    });
    await t.test('新色號：相近要提醒，斷網也能用，恢復後上傳', async () => {
      await p.bringToFront(); T.ctl.down = true; await part(p, '25 ATN'); await click(p, '[data-color=D000]'); await p.click('#k'); await p.type('#k', 'X0-55'); await p.keyboard.press('Enter'); await p.waitForSelector('#nw'); await p.type('#nw', 'Test'); await click(p, '#ns');
      A.match(await txt(p, '#ne'), /XO-55/); await click(p, '#ns'); await p.waitForFunction(() => !document.querySelector('#dlg').open); A.equal(await txt(p, '#so'), 'X0-55');
      T.ctl.down = false; await click(p, '#sync'); const up = () => T.gas.rows('顏色').some(r => r[0] == 'X0-55' && r[3] == 'Test'); for (let i = 0; i < 80 && !up(); i++) await wait(100); /* 畫面可能還是上傳前的「已同步」，直接等 Sheet 出現 */ A.ok(up());
    });
    await t.test('關網路重新整理還打得開、還能印', async () => {
      await p.evaluate(() => navigator.serviceWorker.ready); await wait(500); T.ctl.down = true; await p.setOfflineMode(true); await p.reload(); await p.waitForSelector('body[data-ready]'); await fill(p); await go(p); await p.setOfflineMode(false); T.ctl.down = false; await click(p, '#sync'); await T.synced(p);
    });
    await t.test('資料清掉：號碼要比 Sheet 大；另一台同機台號會警告', async () => {
      const last = T.gas.get('CZ').last, ctx = await T.br.createBrowserContext(), c = await T.open(ctx);
      A.equal(last, log().reduce((m, r) => Math.max(m, +r[18].slice(2)), 0));
      await c.$eval('#ca', (e, v) => e.value = v, T.apiUrl); await c.type('#cm', 'CZ'); await click(c, '#cs'); await c.waitForSelector('[data-own=take]'); A.match(await txt(c, '#cw'), /CZ 已經有別台電腦在用/); A.match(await txt(c, '#cl'), new RegExp('CZ.*' + last)); A.equal(await c.$eval('#dlg', d => d.open), true);
      const say = async re => { await click(c, '#cs'); await c.waitForFunction(() => document.querySelector('#ce').textContent); A.match(await txt(c, '#ce'), re); A.equal(await c.$eval('#dlg', d => d.open), true); };
      await say(/先選/); await click(c, '[data-own=take]'); await say(/先填最後一張/); await val(c, '#ct', 'CZ' + (last - 1)); await say(new RegExp('CZ' + last));
      await c.screenshot({ path: __dirname + '/out/owner.png' }); await val(c, '#ct', 'cz' + (last + 1000)); await click(c, '#cs'); await c.waitForFunction(() => !document.querySelector('#dlg').open); await wait(500); A.equal(await txt(c, '#nx'), 'CZ' + (last + 1001));
      await p.bringToFront(); await fill(p); await go(p); await p.waitForSelector('.bar'); A.match(await txt(p, '.bar'), /同一個機台號/); await ctx.close();
    });
    await t.test('打了別台的機台號，選新的電腦：自動給新代號，不動原本那台', async () => {
      const was = T.gas.rows('機台').find(r => r[0] == 'CZ').slice(0, 3), ctx = await T.br.createBrowserContext(), c = await T.open(ctx);
      await c.$eval('#ca', (e, v) => e.value = v, T.apiUrl); await c.type('#cm', 'cz'); await click(c, '#cg'); await c.waitForSelector('[data-own=new]'); await click(c, '[data-own=new]'); await c.waitForFunction(() => document.querySelector('#cn2').value == '1');
      A.equal(await c.$eval('#cm', e => e.value), 'NA'); A.equal(await txt(c, '#cw'), ''); await click(c, '#cs'); await c.waitForFunction(() => !document.querySelector('#dlg').open); A.equal(await txt(c, '#nx'), 'NA1');
      await click(c, '#cfgb'); await c.waitForSelector('.ml .on'); A.match(await txt(c, '.ml .on'), /NA這台/); await c.screenshot({ path: __dirname + '/out/machines.png' }); A.deepEqual(T.gas.rows('機台').find(r => r[0] == 'CZ').slice(0, 3), was); await ctx.close();
    });
    await t.test('備份：匯出後在新電腦匯入', async () => {
      const b = await p.evaluate(async () => JSON.stringify(await (await openStore()).exportAll())), ctx = await T.br.createBrowserContext(), c = await T.open(ctx);
      const r = await c.evaluate(async b => { const s = await openStore(); let bad = ''; try { await s.importAll({ app: 'x' }); } catch (e) { bad = e.message; } const cfg = await s.importAll(JSON.parse(b)); return { bad, next: cfg.next, rec: (await s.recent(999)).length, use: !!(await s.get('cfg')) }; }, b);
      A.equal(r.bad, 'bad-backup'); A.ok(r.next > 37001); A.ok(r.rec > 15); A.equal(r.use, false); await ctx.close();
    });
    A.deepEqual(T.errors, []);
  } catch (e) { if (p) await p.screenshot({ path: __dirname + '/out/fail-safety.png' }); throw e; } finally { await T.stop(); }
});
