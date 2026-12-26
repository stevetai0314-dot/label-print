const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), { start } = require('./browser.js'), seed = require('./fixture.js');
const jsQR = require('jsqr'), { PNG } = require('pngjs');
test('直接列印與試印', { timeout: 120000 }, async t => {
  const T = await start(seed), { part, click, val, txt } = T; let p;
  const prints = n => p.waitForFunction(n => window.prints == n, {}, n), dlg = (open, q) => p.waitForFunction((o, q) => document.querySelector('#dlg').open == o && (!q || !!document.querySelector(q)), {}, open, q);
  const fill = async (q, c = '1') => { await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', q); await val(p, '#cnt', c); };
  try {
    p = await T.open(undefined, { ok: false, search: '?app=1' });
    await t.test('設定連結貼到網址那一格；app=1 要留著', async () => {
      await p.$eval('#ca', (e, v) => { e.value = v; e.dispatchEvent(new Event('change')); }, `${T.url}#api=${encodeURIComponent(T.apiUrl)}&dept=slit`); A.equal(await p.$eval('#ca', e => e.value), T.apiUrl); A.equal(await txt(p, '[data-dept].on'), '整理課（印新標籤）');
      await click(p, '#cg'); await p.waitForFunction(() => document.querySelector('#cn2').value); await click(p, '#cs'); await dlg(false); A.equal(await p.evaluate(() => location.search), '?app=1');
      await click(p, '#helpb'); A.equal(await p.$eval('[data-a4]', e => e.offsetParent), null); await click(p, '#dlg [data-x]');
    });
    await t.test('沒試印過不能印，也不扣號碼；印對了才開放', async () => {
      const nx = await txt(p, '#nx'); await fill('5'); await click(p, '#print'); await dlg(true, '[data-try]'); A.equal(await p.evaluate(() => window.prints), 0); A.equal(await txt(p, '#nx'), nx); A.equal(await p.$('[data-good]'), null);
      await p.screenshot({ path: __dirname + '/out/paper-first.png' }); await click(p, '[data-try]'); await prints(1); await dlg(true, '[data-good]'); await p.screenshot({ path: __dirname + '/out/paper-check.png' });
      const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })); fs.writeFileSync(__dirname + '/out/try.pdf', pdf);
      const b = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map(m => m[1].trim().split(/\s+/).map(Number)); A.equal(b.length, 1); A.ok(Math.abs(b[0][2] - 289.1) < 1.2 && Math.abs(b[0][3] - 175.7) < 1.2);
      await p.emulateMediaType('print'); const g = await p.evaluate(() => { const r = q => { const b = document.querySelector('#sheets ' + q).getBoundingClientRect(); return [b.width, b.height].map(x => Math.max(x, 0) / 96 * 25.4); }; return { a: Math.max(...r('[data-f=rx]')), b: Math.max(...r('[data-f=ry]')) }; });
      A.ok(Math.abs(g.a - 50) < .2, '橫尺 ' + g.a); A.ok(Math.abs(g.b - 50) < .2, '直尺 ' + g.b);
      await p.screenshot({ path: __dirname + '/out/try.png', clip: { x: 0, y: 0, width: 386, height: 235 } }); await p.emulateMediaType(null);
      await click(p, '[data-bad]'); await dlg(true, '#paper details[open]'); await click(p, '#dlg [data-x]'); await click(p, '#print'); await dlg(true, '[data-try]'); A.equal(await p.evaluate(() => window.prints), 1, '按不對還是不能印');
      await click(p, '[data-try]'); await prints(2); await dlg(true, '[data-good]'); await click(p, '[data-good]'); await dlg(false); await click(p, '#print'); await prints(3); await p.waitForFunction(a => document.querySelector('#nx').textContent != a, {}, nx);
    });
    await t.test('換撕的邊要重新試印；換回來不用；重新整理還記得', async () => {
      const paper = async k => { await click(p, '#cfgb'); await click(p, '#pb'); await dlg(true, '[data-paper]'); await click(p, `[data-paper=${k}]`); await p.waitForSelector(`[data-paper=${k}].on`); await click(p, '#dlg [data-x]'); await dlg(false); };
      await paper('p'); await fill('5'); await click(p, '#print'); await dlg(true, '[data-try]'); A.equal(await p.evaluate(() => window.prints), 3); await click(p, '#dlg [data-x]');
      await paper('l'); await p.reload(); await p.waitForSelector('body[data-ready]'); await fill('5'); await click(p, '#print'); await prints(1);
    });
    await t.test('超過 20 張先問；取消不扣號碼，確定只印一次', async () => {
      await p.waitForFunction(() => document.querySelector('#toast').className == 'on'); await new Promise(r => setTimeout(r, 300)); const nx = await txt(p, '#nx');
      await fill('5', '21'); await click(p, '#print'); await dlg(true, '#go'); A.match(await txt(p, '#dlg h2'), /21 張/); await click(p, '#dlg [data-x]'); await dlg(false); A.equal(await txt(p, '#nx'), nx); A.equal(await p.evaluate(() => window.prints), 1);
      await click(p, '#print'); await dlg(true, '#go'); await click(p, '#go'); await prints(2); await p.waitForFunction(a => document.querySelector('#nx').textContent != a, {}, nx); A.equal(+(await txt(p, '#nx')).replace(/\D/g, '') - +nx.replace(/\D/g, ''), 21);
    });
    A.deepEqual(T.errors, []);
  } catch (e) { if (p) await p.screenshot({ path: __dirname + '/out/fail-direct.png' }); throw e; } finally { await T.stop(); }
});
