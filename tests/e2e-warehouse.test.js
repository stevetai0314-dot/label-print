const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), { start, readSheets } = require('./browser.js'), seed = require('./fixture.js'), rows = require('./intake-fixture.js');
test('倉庫', { timeout: 80000 }, async t => {
  const T = await start(seed, rows()), { click, val, txt } = T, log = () => T.gas.rows('列印紀錄2026'); let p; fs.mkdirSync(__dirname + '/out', { recursive: true });
  const fromLink = async (dept, ctx) => { const p = await T.open(ctx); await p.goto('about:blank'); await p.goto(`${T.url}#api=${encodeURIComponent(T.apiUrl)}&dept=${dept}`); await p.waitForFunction(() => document.querySelector('#cn2')?.value); return p; };
  const shut = p => p.waitForFunction(() => !document.querySelector('#dlg').open), prints = (p, n) => p.waitForFunction(n => window.prints == n, {}, n);
  try {
    await t.test('倉庫連結：不用選部門，沒有待印', async () => {
      p = await fromLink('wh'); A.equal(await p.$eval('#cm', e => e.value), 'NA'); A.equal(await p.$('[data-dept]'), null); await click(p, '#cs'); await shut(p);
      A.equal(await p.evaluate(() => location.hash), ''); A.equal(await p.$eval('[data-tab=pend]', e => e.offsetParent), null); A.equal(await p.$eval('#pend', e => e.offsetParent), null); A.equal(await p.$eval('#rl', e => e.hidden), false);
    });
    await t.test('整理課連結：另一個機台號，看得到待印', async () => {
      const ctx = await T.br.createBrowserContext(), c = await fromLink('slit', ctx); A.equal(await c.$eval('#cm', e => e.value), 'NB'); await click(c, '#cs'); await shut(c); await c.waitForSelector('#pl [data-p]');
      await T.synced(c); A.deepEqual(T.gas.rows('機台').map(r => [r[0], r[4]]), [['NA', '倉庫'], ['NB', '整理課']]); await ctx.close();
    });
    await t.test('倉庫按列印直接印新標籤，補印號碼不變', async () => {
      await p.bringToFront(); await T.part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '5'); A.match(await txt(p, '#print'), /列印 1 張/); await T.go(p);
      A.deepEqual((await readSheets(p)).map(x => x.qr[0]), ['C0250AANNN1;A170;1;27.5;1;5;1;;;NA1;']); await T.synced(p); A.deepEqual(log().map(r => [r[2], r[17], r[23]]), [['列印', 'NA1', '倉庫']]);
      await p.waitForSelector('#rl [data-re]'); await click(p, '#rl [data-re]'); await click(p, '#go'); await prints(p, 2); A.match((await readSheets(p))[0].qr[0], /;NA1;$/); await p.waitForFunction(() => document.querySelector('#nx').textContent == 'NA2');
      await T.part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '5'); await p.screenshot({ path: __dirname + '/out/warehouse.png' });
    });
    await t.test('以前設成倉庫的電腦，重新整理後照樣能印', async () => {
      await p.evaluate(async () => { await (await openStore()).set('relabel', [{ id: 'x', o: {}, loc: 'A' }]); }); await p.reload(); await p.waitForSelector('body[data-ready]'); await T.part(p, '50 B'); await click(p, '[data-color=A170]'); await val(p, '#qty', '7'); await T.go(p); A.match((await readSheets(p))[0].qr[0], /;NA2;$/);
      A.equal(await p.evaluate(async () => (await (await openStore()).exportAll()).kv.relabel.length), 1);
    });
    await t.test('顯示幾分鐘前同步；沒連到 Google 不會假裝剛同步；重新整理還記得', async () => {
      const s = () => txt(p, '#sync'), later = m => p.evaluate(m => { const n = Date.now.bind(Date); window.realNow ??= n; Date.now = () => window.realNow() + m * 6e4; }, m);
      await click(p, '#sync'); await p.waitForFunction(() => document.querySelector('#sync').textContent == '● 剛剛已同步'); await later(5.5); await click(p, '[data-l="0"]'); await p.waitForFunction(() => document.querySelector('#sync').textContent == '● 5 分鐘前已同步');
      await click(p, '[data-l="1"]'); await p.waitForFunction(() => document.querySelector('#sync').textContent == '● Đã đồng bộ 5 phút trước'); await click(p, '[data-l="0"]'); await later(125); await click(p, '[data-l="0"]'); await p.waitForFunction(() => /2 小時前/.test(document.querySelector('#sync').textContent));
      await later(0); T.ctl.down = true; await p.reload(); await p.waitForSelector('body[data-ready]'); await p.waitForFunction(() => /連不上/.test(document.querySelector('#sync').textContent)); await p.evaluate(() => window.dispatchEvent(new Event('online'))); await new Promise(r => setTimeout(r, 400)); A.match(await s(), /連不上/);
      T.ctl.down = false; await p.evaluate(() => window.dispatchEvent(new Event('online'))); await T.synced(p); A.match(await s(), /剛剛已同步/);
    });
    await t.test('怎麼用：照部門和語言，圖都在，印成 A4 一頁；印完標籤紙尺寸會換回來', async () => {
      const pages = async f => { const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })); fs.writeFileSync(__dirname + '/out/' + f, pdf); return [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map(m => Math.round(m[1].trim().split(/\s+/)[2])); };
      const I18N = fs.readFileSync(__dirname + '/../js/i18n.js', 'utf8');
      for (const [l, dept, word] of [['1', 'wh', /Kho: in tem mới/], ['0', 'wh', /倉庫：印新標籤/], ['0', 'slit', /整理課：印新標籤/], ['1', 'slit', /Chỉnh lý: in tem mới/]]) {
        await p.evaluate(async d => { const s = await openStore(); await s.set('cfg', { ...await s.get('cfg'), dept: d }); }, dept); await click(p, `[data-l="${l}"]`); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await new Promise(r => setTimeout(r, 300));
        await click(p, '#helpb'); A.match(await txt(p, '#dlg h2'), word); A.equal(/待印沒看到|không thấy trong/.test(await txt(p, '#dlg')), dept == 'slit');
        await p.waitForFunction(() => [...document.querySelectorAll('#dlg img')].every(i => i.complete)); A.ok(await p.$$eval('#dlg img', e => e.length == 2 && e.every(i => i.naturalWidth > 100)));
        for (const [, w] of (await txt(p, '#dlg .help')).matchAll(/[「"]([^」"]+)[」"]/g)) A.ok(I18N.includes(w), '說明裡的按鈕名稱對不上：' + w);
        await p.screenshot({ path: `${__dirname}/out/help-${dept}-${l}.png` });
        const n = await p.evaluate(() => window.prints); await click(p, '[data-a4]'); await prints(p, n + 1); A.deepEqual(await pages(`help-${dept}-${l}.pdf`), [595], dept + l);
      }
      await p.evaluate(async () => { const s = await openStore(); await s.set('cfg', { ...await s.get('cfg'), dept: 'wh' }); }); await click(p, '[data-l="0"]'); await p.reload(); await p.waitForSelector('body[data-ready]');
      await click(p, '#helpb'); await click(p, '[data-a4]'); await prints(p, 1); await T.tryOne(p); A.deepEqual(await pages('after-help.pdf'), [289]);
    });
    await t.test('設定裡可以拿到兩條連結', async () => {
      await click(p, '#cfgb'); await click(p, '[data-link=slit]'); A.equal(await p.$eval('#lk', e => e.value), `${T.url}#api=${encodeURIComponent(T.apiUrl)}&dept=slit`); await p.screenshot({ path: __dirname + '/out/setup.png' }); await click(p, '#dlg [data-x]');
    });
    A.deepEqual(T.errors, []);
  } catch (e) { if (p) await p.screenshot({ path: __dirname + '/out/fail-warehouse.png' }); throw e; } finally { await T.stop(); }
});
