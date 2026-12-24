// 重拍「怎麼用」的截圖（用測試的假資料）。改了畫面後執行：node tests/make-help.js
const fs = require('fs'), path = require('path'), { start } = require('./browser.js'), seed = require('./fixture.js'), rows = require('./intake-fixture.js');
const DIR = path.join(__dirname, '../img');
(async () => {
  fs.mkdirSync(DIR, { recursive: true });
  const T = await start(seed, rows()), { click, val, txt } = T;
  // 在要按的地方畫黃框和號碼
  const mark = (p, list) => p.evaluate(list => {
    document.querySelectorAll('.mk0').forEach(e => e.remove()); document.querySelector('#toast').style.display = 'none';
    list.forEach(([n, q]) => {
      const r = document.querySelector(q).getBoundingClientRect(), b = document.createElement('div'), c = document.createElement('div');
      b.className = c.className = 'mk0';
      b.style.cssText = `position:fixed;z-index:98;left:${r.left - 5}px;top:${r.top - 5}px;width:${r.width + 10}px;height:${r.height + 10}px;border:5px solid #e0341f;border-radius:10px`;
      c.style.cssText = `position:fixed;z-index:99;left:${Math.max(2, r.left - 20)}px;top:${Math.max(2, r.top - 22)}px;width:42px;height:42px;border-radius:50%;background:#e0341f;color:#fff;font:700 27px/42px Arial;text-align:center`;
      c.textContent = n; document.body.append(b, c);
    });
  }, list);
  const shot = async (p, name, clip) => { await new Promise(r => setTimeout(r, 250)); await p.screenshot({ path: path.join(DIR, name), type: 'webp', quality: 80, ...(clip && { clip }) }); };
  try {
    for (const dept of ['slit', 'wh']) {
      const ctx = await T.br.createBrowserContext(), p = await T.open(ctx);
      await p.goto('about:blank'); await p.goto(`${T.url}#api=${encodeURIComponent(T.apiUrl)}&dept=${dept}`);
      await p.waitForFunction(() => document.querySelector('#cn2')?.value); await click(p, '#cs'); await p.waitForFunction(() => !document.querySelector('#dlg').open); await T.synced(p);
      const K = '2026-12-23 09:00:00#1';
      if (dept == 'slit') { await p.waitForSelector(`[data-p="${K}"]`); await click(p, `[data-p="${K}"]`); await click(p, '[data-sg=C0500B1NNN1]'); }
      else for (const [loc, part, q, add] of [['A-03-2', '50 B', '12', 1], ['B-01-1', '25 ATN', '8', 1], ['B-04-3', '50 B', '5', 0]]) {
        await val(p, '#loc', loc); await T.part(p, part); await click(p, '[data-color=A170]'); await val(p, '#qty', q);
        if (add) { const n = await p.$$eval('#rel .r', e => e.length); await click(p, '#print'); await p.waitForFunction(n => document.querySelectorAll('#rel .r').length > n, {}, n); }
      }
      for (const [l, L] of [['0', 'zh'], ['1', 'vi']]) {
        await click(p, `[data-l="${l}"]`); await p.evaluate(() => document.activeElement.blur()); await new Promise(r => setTimeout(r, 300)); // 收起下拉選單
        await mark(p, dept == 'slit' ? [['1', `.r:has([data-p="${K}"])`], ['2', '#from .ch'], ['3', '#print']] : [['1', '#print'], ['2', '[data-all]']]);
        await shot(p, `help-${dept}-${L}.webp`);
        if (dept == 'slit') {
          await mark(p, []); await click(p, '[data-paper=l]'); await p.waitForSelector('[data-paper=l].on'); await p.$eval('#paper', e => { e.open = true; }); await p.$eval('#paper', e => e.scrollIntoView({ block: 'end' })); await new Promise(r => setTimeout(r, 100));
          const c = await p.$eval('#paper', e => { const r = e.getBoundingClientRect(), t = document.querySelector('#tune').getBoundingClientRect(); return { x: r.left - 6, y: t.top - 6, width: r.width + 12, height: r.bottom - t.top + 12 }; });
          await shot(p, `help-paper-${L}.webp`, c); await p.$eval('#paper', e => { e.open = false; });
        }
      }
      await ctx.close();
    }
  } finally { await T.stop(); }
  for (const f of fs.readdirSync(DIR)) console.log(f, Math.round(fs.statSync(path.join(DIR, f)).size / 1024) + ' KB');
})();
