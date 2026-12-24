const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), { start, readSheets } = require('./browser.js'), seed = require('./fixture.js'), rows = require('./intake-fixture.js');
test('倉庫改標籤', { timeout: 80000 }, async t => {
  const T = await start(seed, rows()), { click, val, txt } = T, log = () => T.gas.rows('列印紀錄2026'); let p; fs.mkdirSync(__dirname + '/out', { recursive: true });
  const fromLink = async (dept, ctx) => { const p = await T.open(ctx); await p.goto('about:blank'); await p.goto(`${T.url}#api=${encodeURIComponent(T.apiUrl)}&dept=${dept}`); await p.waitForFunction(() => document.querySelector('#cn2')?.value); return p; };
  const shut = p => p.waitForFunction(() => !document.querySelector('#dlg').open), items = (p, n) => p.waitForFunction(n => document.querySelectorAll('#rel .r').length == n, {}, n).catch(async e => { throw new Error(`清單應有 ${n} 筆：` + await p.evaluate(() => ['#rel', '#print', '#toast', '#nx', '#part', '#pn', '#sl', '#so'].map(q => { const x = document.querySelector(q); return q + '=' + (x.value || x.textContent); }).join(' | '))); });
  const fill = async (p, loc, part, color, q) => { await val(p, '#loc', loc); await T.part(p, part); await click(p, `[data-color=${color}]`); await val(p, '#qty', q); };
  const prints = (p, n) => p.waitForFunction(n => window.prints == n, {}, n);
  try {
    await t.test('點設定連結：機台號自動分配、倉庫畫面沒有待印', async () => {
      p = await fromLink('wh'); A.equal(await p.$eval('#cm', e => e.value), 'NA'); A.equal(await p.$eval('#cn2', e => e.value), '1'); await click(p, '#cs'); await shut(p);
      A.equal(await p.evaluate(() => location.hash), ''); A.equal(await p.$eval('[data-tab=pend]', e => e.hidden), true); A.equal(await p.$eval('#pend', e => e.hidden), true); A.equal(await p.$eval('#rel', e => e.hidden), false); A.equal(await p.$eval('#locrow', e => e.hidden), false);
    });
    await t.test('另一台整理課：拿到不同號，看得到待印，沒有位置欄', async () => {
      const ctx = await T.br.createBrowserContext(), c = await fromLink('slit', ctx); A.equal(await c.$eval('#cm', e => e.value), 'NB'); await click(c, '#cs'); await shut(c); await c.waitForSelector('#pl [data-p]');
      A.equal(await c.$eval('#locrow', e => e.hidden), true); A.equal(await c.$eval('[data-tab=rel]', e => e.hidden), true); await T.synced(c); A.deepEqual(T.gas.rows('機台').map(r => [r[0], r[4]]), [['NA', '倉庫'], ['NB', '整理課']]); await ctx.close();
    });
    await t.test('逐筆加入，不會印；重新整理還在；可以改、可以刪', async () => {
      await p.bringToFront(); await fill(p, 'B-10', '25 ATN', 'A170', '5'); A.match(await txt(p, '#print'), /加入清單/); await click(p, '#print'); await items(p, 1); A.equal(await p.$eval('#loc', e => e.value), 'B-10');
      await fill(p, 'B-2', '50 B', 'A170', '7'); await p.keyboard.press('F9'); await items(p, 2); await fill(p, '', '25 ATN', 'A170', '9'); await click(p, '#print'); await items(p, 3); await fill(p, 'X', '25 ATN', 'A170', '1'); await click(p, '#print'); await items(p, 4);
      A.equal(await p.evaluate(() => window.prints), 0); await p.reload(); await p.waitForSelector('body[data-ready]'); await items(p, 4);
      await p.evaluate(() => [...document.querySelectorAll('#rel .r')].find(r => /位置 X/.test(r.textContent)).querySelector('[data-del]').click()); await items(p, 3);
      await p.evaluate(() => [...document.querySelectorAll('#rel .r')].find(r => /B-10/.test(r.textContent)).querySelector('[data-ed]').click()); await p.waitForFunction(() => document.querySelector('#qty').value == '5'); A.equal(await p.$eval('#direct', e => e.hidden), true);
      await val(p, '#qty', '6'); A.match(await txt(p, '#print'), /更新這一筆/); await p.screenshot({ path: __dirname + '/out/relabel.png' }); await click(p, '#print'); await p.waitForFunction(() => /6 r/.test(document.querySelector('#rel').textContent)); await items(p, 3);
    });
    await t.test('全部列印：位置對照在前，照位置排，號碼連續，清單清空', async () => {
      T.ctl.down = true; await click(p, '[data-all]'); await prints(p, 1); await items(p, 0);
      const s = await readSheets(p); A.equal(s.length, 4); A.match(s[0].text, /位置對照[\s\S]*B-2[\s\S]*B-10[\s\S]*沒寫位置/); A.deepEqual(s.slice(1).map(x => x.qr[0]), ['C0500B1NNN1;A170;1;27.5;1;7;1;;;NA1;', 'C0250AANNN1;A170;1;27.5;1;6;1;;;NA2;', 'C0250AANNN1;A170;1;27.5;1;9;1;;;NA3;']);
      s.slice(1).forEach(x => { A.doesNotMatch(x.text, /B-2|B-10/); A.deepEqual(x.over, []); });
      const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })); fs.writeFileSync(__dirname + '/out/relabel.pdf', pdf); A.equal([...pdf.toString('latin1').matchAll(/\/MediaBox/g)].length, 4);
      T.ctl.down = false; await click(p, '#sync'); await T.synced(p); A.deepEqual(log().map(r => [r[2], r[17], r[23], r[24]]), [['改標籤', 'NA1', '倉庫', 'B-2'], ['改標籤', 'NA2', '倉庫', 'B-10'], ['改標籤', 'NA3', '倉庫', '']]);
    });
    await t.test('整批補印：同樣的號碼，不吃新號', async () => {
      const nx = await txt(p, '#nx'); await click(p, '[data-lb]'); await click(p, '#go'); await prints(p, 2); A.deepEqual((await readSheets(p)).slice(1).map(x => x.qr[0].split(';').at(-2)), ['NA1', 'NA2', 'NA3']); A.equal(await txt(p, '#nx'), nx);
    });
    await t.test('兩個視窗同時按全部列印，只會印一次', async () => {
      await fill(p, 'C-1', '25 ATN', 'A170', '3'); await click(p, '#print'); await items(p, 1); const b = await T.open(); await items(b, 1);
      const n = await p.evaluate(() => window.prints); await Promise.all([p, b].map(x => click(x, '[data-all]'))); await new Promise(r => setTimeout(r, 1500));
      A.equal(await p.evaluate(() => window.prints) - n + await b.evaluate(() => window.prints), 1); A.equal(await txt(p, '#nx'), 'NA5'); await b.close(); await p.bringToFront();
    });
    await t.test('直接印不進清單；10 筆分兩張位置對照', async () => {
      const n = await p.evaluate(() => window.prints); await fill(p, 'D-1', '25 ATN', 'A170', '4'); await click(p, '#direct'); await prints(p, n + 1); await items(p, 0); A.equal((await readSheets(p)).length, 1); await p.waitForFunction(() => document.querySelector('#nx').textContent == 'NA6');
      for (let i = 1; i <= 10; i++) { await fill(p, 'Kho lớn E-' + i, '25 ATN', 'A170', String(i)); await click(p, '#print'); await items(p, i); }
      await click(p, '[data-all]'); await prints(p, n + 2); const s = await readSheets(p); A.equal(s.length, 12); A.match(s[1].text, /2\/2/);
      await p.evaluate(() => document.body.classList.add('shot')); await (await p.$('#sheets .lb')).screenshot({ path: __dirname + '/out/slip.png' }); await p.evaluate(() => document.body.classList.remove('shot'));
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
      for (const [l, dept, word] of [['1', 'wh', /Kho: sửa tem/], ['0', 'wh', /倉庫：盤點前改標籤/], ['0', 'slit', /整理課：印新標籤/], ['1', 'slit', /Chỉnh lý: in tem mới/]]) {
        await p.evaluate(async d => { const s = await openStore(); await s.set('cfg', { ...await s.get('cfg'), dept: d }); }, dept); await click(p, `[data-l="${l}"]`); await p.evaluate(() => window.dispatchEvent(new Event('focus'))); await new Promise(r => setTimeout(r, 300));
        await click(p, '#helpb'); A.match(await txt(p, '#dlg h2'), word); A.equal(/待印沒看到|không thấy trong/.test(await txt(p, '#dlg')), dept == 'slit');
        await p.waitForFunction(() => [...document.querySelectorAll('#dlg img')].every(i => i.complete)); A.ok(await p.$$eval('#dlg img', e => e.length == 2 && e.every(i => i.naturalWidth > 100)));
        for (const [, w] of (await txt(p, '#dlg .help')).matchAll(/[「"]([^」"]+)[」"]/g)) A.ok(I18N.includes(w), '說明裡的按鈕名稱對不上：' + w);
        await p.screenshot({ path: `${__dirname}/out/help-${dept}-${l}.png` });
        const n = await p.evaluate(() => window.prints); await click(p, '[data-a4]'); await prints(p, n + 1); A.deepEqual(await pages(`help-${dept}-${l}.pdf`), [595], dept + l);
      }
      await p.evaluate(async () => { const s = await openStore(); await s.set('cfg', { ...await s.get('cfg'), dept: 'wh' }); }); await click(p, '[data-l="0"]'); await p.reload(); await p.waitForSelector('body[data-ready]');
      await click(p, '#helpb'); await click(p, '[data-a4]'); await prints(p, 1); await click(p, '[data-try]'); await prints(p, 2); A.deepEqual(await pages('after-help.pdf'), [176]);
    });
    await t.test('設定裡可以拿到兩條連結', async () => {
      await click(p, '#cfgb'); await click(p, '[data-link=slit]'); A.equal(await p.$eval('#lk', e => e.value), `${T.url}#api=${encodeURIComponent(T.apiUrl)}&dept=slit`); await p.screenshot({ path: __dirname + '/out/setup.png' }); await click(p, '#dlg [data-x]');
    });
    A.deepEqual(T.errors, []);
  } catch (e) { if (p) await p.screenshot({ path: __dirname + '/out/fail-relabel.png' }); throw e; } finally { await T.stop(); }
});
