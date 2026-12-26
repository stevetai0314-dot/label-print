const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), { start, readSheets } = require('./browser.js'), seed = require('./fixture.js');
test('列印畫面', { timeout: 120000 }, async t => {
  const T = await start(seed), { part, click, val, txt, go } = T; let p;
  fs.mkdirSync(__dirname + '/out', { recursive: true });
  try {
    p = await T.open(); await T.setup(p);
    await t.test('整箱 3 箱＋零頭：10 10 10 3，四個號碼', async () => {
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '10'); await val(p, '#cnt', '3'); await val(p, '#loose', '3');
      A.match(await txt(p, '#print'), /列印 4 張/); await go(p);
      const s = await readSheets(p);
      A.deepEqual(s.map(x => x.qr[0]), ['10', '10', '10', '3'].map((q, i) => `C0250AANNN1;A170;1;27.5;1;${q};1;;;CZ${37001 + i};`));
      s.forEach(x => { A.equal(x.qr[1], x.qr[0]); A.deepEqual(x.over, []); A.match(x.text, /170/); });
      const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })); fs.writeFileSync(__dirname + '/out/4.pdf', pdf);
      const box = [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map(m => m[1].trim().split(/\s+/).map(Number));
      A.equal(box.length, 4); box.forEach(b => { A.ok(Math.abs(b[2] - 289.1) < 1.2, 'w ' + b[2]); A.ok(Math.abs(b[3] - 175.7) < 1.2, 'h ' + b[3]); });
    });
    await t.test('特殊色帶色號；ZZ-990 黑底，1234 不是', async () => {
      for (const [k, inv] of [['1234', false], ['ZZ-990', true], ['0123', false]]) {
        await part(p, '50 B'); await click(p, '[data-color=D000]'); A.match(await txt(p, '#print'), /還缺/);
        await p.click('#k'); await p.type('#k', k); await p.keyboard.press('Enter'); await val(p, '#qty', '20'); await go(p);
        const [s] = await readSheets(p); A.match(s.qr[0], new RegExp(`^C0500B1NNN1;D000;1;27\\.5;1;20;K=${k};;${Buffer.from(k).toString('base64')};CZ\\d+;$`));
        A.equal(await p.$eval('#sheets [data-f=color]', e => e.classList.contains('inv')), inv);
      }
    });
    await t.test('整箱同一種瑕疵：一張，數量自動帶整箱', async () => {
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '12'); await p.evaluate(() => document.querySelector('#more').open = true);
      await p.click('#d0'); await p.type('#d0', 'AAA01'); await p.keyboard.press('Enter'); await go(p);
      const s = await readSheets(p); A.equal(s.length, 1); A.match(s[0].qr[0], /;AAA01;12;CZ\d+;$/); A.match(s[0].text, /沾污/); A.match(s[0].text, /Đai dơ/); A.deepEqual(s[0].over, []);
    });
    await t.test('同一箱兩種瑕疵：差 1 捲不能印，補滿印兩張，各有 QR，提醒有空間分開裝', async () => {
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '20'); await p.evaluate(() => document.querySelector('#more').open = true);
      for (const [i, c, q] of [[0, 'AAA01', '10'], [1, 'Đai bị rách', '9']]) { await p.click('#d' + i); await p.type('#d' + i, c); await p.keyboard.press('Enter'); await val(p, `[data-q2="${i}"]`, q); }
      A.match(await txt(p, '#print'), /瑕疵還差 1 r/); const n = await p.evaluate(() => window.prints); await click(p, '#print'); A.equal(await p.evaluate(() => window.prints), n);
      await val(p, '[data-q2="1"]', '10'); A.match(await txt(p, '#print'), /列印 2 張/); A.match(await txt(p, '#ds'), /有空間.*分開裝/); A.equal(await p.$eval('#label2', e => e.children.length), 1);
      await p.screenshot({ path: __dirname + '/out/two-defects.png' }); const nx = +(await txt(p, '#nx')).slice(2); await go(p); await p.waitForFunction(n => document.querySelector('#nx').textContent == 'CZ' + n, {}, nx + 2);
      const s = await readSheets(p); A.equal(s.length, 2); A.match(s[0].qr[0], new RegExp(`;1;10;1;;;AAA01;10;CZ${nx};$`)); A.match(s[1].qr[0], new RegExp(`;1;10;1;;;Dai bi rach;10;CZ${nx + 1};$`)); A.match(s[1].text, /Đai bị\s+rách/); for (const x of s) { A.doesNotMatch(x.text, /DEFECT/); A.deepEqual(x.over, []); }
      A.equal(await txt(p, '#ds'), '');
    });
    await t.test('同一格再選清單裡的瑕疵是換掉，不會一張寫兩種', async () => {
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '5'); await p.evaluate(() => document.querySelector('#more').open = true);
      for (const c of ['AAA01', 'AAA02']) { await p.click('#d0'); await p.type('#d0', c); await p.keyboard.press('Enter'); }
      await go(p); const s = await readSheets(p); A.equal(s.length, 1); A.match(s[0].qr[0], /;1;5;1;;;AAA02;5;CZ\d+;$/);
    });
    const loose = async (defs, l = '2') => { await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await click(p, '[data-cls="3"]'); await val(p, '#qty', '10'); await val(p, '#cnt', '1'); await val(p, '#loose', l); await p.evaluate(() => document.querySelector('#more').open = true); for (const [i, [c, q]] of defs.entries()) { await p.click('#d' + i); await p.type('#d' + i, c); await p.keyboard.press('Enter'); await val(p, `[data-q2="${i}"]`, q); } await click(p, '#print'); await p.waitForSelector('#dlg[open] #ask'); };
    const goAsk = async () => { const n = await p.evaluate(() => window.prints); await click(p, '#go'); await p.waitForFunction(n => window.prints > n, {}, n); await p.waitForFunction(() => document.querySelector('#qty').value == ''); return (await readSheets(p)).map(x => x.qr[0]?.replace(/CZ\d+;$/, '') ?? 'DEFECT'); };
    const H = 'C0250AANNN1;A170;';
    await t.test('零頭＋瑕疵：一樣，填 10 或不填都印兩張；取消不扣號碼', async () => {
      const nx = await txt(p, '#nx'), n = await p.evaluate(() => window.prints);
      for (const q of ['10', '']) { await loose([['AAA01', q]]); A.equal(await p.$eval('#go', e => e.disabled), true); if (q) { await click(p, '#dlg [data-x]'); A.equal(await txt(p, '#nx'), nx); A.equal(await p.evaluate(() => window.prints), n); await click(p, '#print'); await p.waitForSelector('#dlg[open] #ask'); }
        await click(p, '[data-way=same]'); A.match(await txt(p, '#go'), /2 張/); A.deepEqual(await goAsk(), [H + '3;27.5;1;10;1;;;AAA01;10;', H + '3;27.5;1;2;1;;;AAA01;2;']); }
    });
    await t.test('整箱兩種瑕疵、零頭一種：一次印 3 張', async () => {
      await loose([['AAA01', '6'], ['Đai bị rách', '4']]); A.equal(await p.$('[data-way=same]'), null); A.equal(await p.$eval('#go', e => e.disabled), true);
      await click(p, '[data-lc="3"]'); await p.click('[data-ld="0"]'); await p.type('[data-ld="0"]', 'AAA01'); await p.keyboard.press('Enter'); A.match(await txt(p, '#go'), /3 張/); await p.screenshot({ path: __dirname + '/out/loose.png' });
      const nx = +(await txt(p, '#nx')).slice(2); A.deepEqual(await goAsk(), [H + '3;27.5;1;6;1;;;AAA01;6;', H + '3;27.5;1;4;1;;;Dai bi rach;4;', H + '3;27.5;1;2;1;;;AAA01;2;']); await p.waitForFunction(n => document.querySelector('#nx').textContent == 'CZ' + n, {}, nx + 3);
    });
    await t.test('零頭沒有瑕疵、別的品質；零頭好幾種瑕疵要寫滿', async () => {
      await loose([['AAA01', '']]); await click(p, '[data-way=diff]'); A.equal(await p.$eval('#go', e => e.disabled), true); await click(p, '[data-lc="1"]'); A.match(await txt(p, '#lsum'), /沒有瑕疵/); A.deepEqual(await goAsk(), [H + '3;27.5;1;10;1;;;AAA01;10;', H + '1;27.5;1;2;1;;;']);
      await loose([['AAA01', '']]); await click(p, '[data-way=diff]'); await click(p, '[data-lc="3"]'); for (const [i, c] of [[0, 'AAA01'], [1, 'Đai bị rách']]) { await p.click(`[data-ld="${i}"]`); await p.type(`[data-ld="${i}"]`, c); await p.keyboard.press('Enter'); await val(p, `[data-lq="${i}"]`, i ? '' : '1'); } A.equal(await p.$eval('#go', e => e.disabled), true);
      await val(p, '[data-lq="1"]', '1'); A.match(await txt(p, '#go'), /3 張/); A.deepEqual(await goAsk(), [H + '3;27.5;1;10;1;;;AAA01;10;', H + '3;27.5;1;1;1;;;AAA01;1;', H + '3;27.5;1;1;1;;;Dai bi rach;1;']); await click(p, '[data-cls="1"]');
    });
    await t.test('Enter 不會直接印；F9 會印；連按只印一次', async () => {
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '5'); await p.focus('#qty'); const n = await p.evaluate(() => window.prints);
      for (let i = 0; i < 3; i++) await p.keyboard.press('Enter');
      A.equal(await p.evaluate(() => document.activeElement.id), 'print'); A.equal(await p.evaluate(() => window.prints), n);
      await p.evaluate(() => { document.querySelector('#print').click(); document.querySelector('#print').click(); }); await p.waitForFunction(n => window.prints > n, {}, n); await new Promise(r => setTimeout(r, 300)); A.equal(await p.evaluate(() => window.prints), n + 1);
      await val(p, '#qty', '6'); await p.keyboard.press('F9'); await p.waitForFunction(n => window.prints === n + 2, {}, n);
    });
    await t.test('裁片用片數', async () => {
      await part(p, 'C0200AAN9S1018525'); await click(p, '[data-color=A990]'); await click(p, '[data-len="20,4"]'); await val(p, '#qty', '500'); await go(p);
      const [s] = await readSheets(p); A.match(s.qr[0], /^C0200AAN9S1018525;A990;1;20;4;500;1;;;CZ/); A.match(s.text, /500 pcs/); A.match(s.text, /20 mm/);
    });
    await t.test('補印用原本的號碼，不吃新號', async () => {
      const nx = await txt(p, '#nx'); await p.evaluate(() => [...document.querySelectorAll('[data-re]')].at(-1).click()); await p.waitForSelector('#go'); await p.evaluate(() => document.querySelectorAll('#dlg [data-n]')[3].click());
      const n = await p.evaluate(() => window.prints); await click(p, '#go'); await p.waitForFunction(n => window.prints > n, {}, n);
      const s = await readSheets(p); A.equal(s.length, 1); A.equal(s[0].qr[0], 'C0250AANNN1;A170;1;27.5;1;3;1;;;CZ37004;'); A.equal(await txt(p, '#nx'), nx);
    });
    await t.test('微調：移動、存檔、列印跟著動', async () => {
      const L = () => p.$eval('#label [data-f=spec]', e => parseFloat(getComputedStyle(e).left) / e.parentElement.clientWidth * 62), a = await L();
      await click(p, '#tune'); await click(p, '[data-st="1"]'); await click(p, '[data-mv=r]'); A.ok(Math.abs(await L() - a - 1) < .1);
      await click(p, '[data-mv=r]'); await click(p, '[data-tz=undo]'); A.ok(Math.abs(await L() - a - 1) < .1); await click(p, '[data-tz=save]'); await p.waitForFunction(() => document.querySelector('#tuner').hidden);
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '1'); await go(p); A.match(await p.$eval('#sheets [data-f=spec]', e => e.style.left), /1\.875/);
    });
    await t.test('撕長邊：紙 102×62，內容轉 90 度，一張一頁；重新整理還記得；可以切回來', async () => {
      const boxes = async f => { const pdf = Buffer.from(await p.pdf({ preferCSSPageSize: true, printBackground: true })); fs.writeFileSync(__dirname + '/out/' + f, pdf); return [...pdf.toString('latin1').matchAll(/\/MediaBox\s*\[([^\]]+)\]/g)].map(m => m[1].trim().split(/\s+/).map(Number).slice(2)); };
      const near = (b, w, h) => A.ok(Math.abs(b[0] - w) < 1.2 && Math.abs(b[1] - h) < 1.2, b.join('x'));
      await T.paper(p, 'p'); await T.paper(p, 'l'); await p.reload(); await p.waitForSelector('body[data-ready]');
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '4'); await val(p, '#cnt', '2'); await go(p);
      // 每頁畫了幾段文字：拆頁被切掉時，前面幾頁會比較少
      const texts = f => { const b = fs.readFileSync(__dirname + '/out/' + f), s = b.toString('latin1'), out = []; for (const m of s.matchAll(/stream\r?\n/g)) { if (s.slice(m.index - 3, m.index) == 'end') continue; const a = m.index + m[0].length; try { const t = require('zlib').inflateSync(b.subarray(a, s.indexOf('endstream', a))).toString('latin1'), n = (t.match(/\bBT\b/g) || []).length; if (n) out.push(n); } catch { /* 不是壓縮的內容 */ } } return out; };
      const l = await boxes('land.pdf'); A.equal(l.length, 2); l.forEach(b => near(b, 289.1, 175.7));
      const look = async () => { await p.emulateMediaType('print'); const g = await p.evaluate(() => { const R = e => e.getBoundingClientRect(), a = document.querySelector('#sheets .pg'), q = R(a), b = R(a.querySelector('.lb')), s = R(a.querySelector('[data-f=ver],[data-f=top]')); return { fit: [b.left - q.left, b.top - q.top, b.width - q.width, b.height - q.height].map(Math.round), strip: s.height > s.width ? (s.left > q.left + q.width / 2 ? 'right' : 'left') : s.top > q.top + q.height / 2 ? 'bottom' : 'top' }; }); await p.emulateMediaType(null); return g; };
      A.deepEqual(await look(), { fit: [0, 0, 0, 0], strip: 'right' });
      const nx = await txt(p, '#nx'), logs = T.gas.rows('列印紀錄2026').length, tryIt = () => T.tryOne(p);
      await click(p, '#clear'); await T.paper(p, 'flip'); await tryIt(); A.deepEqual(await look(), { fit: [0, 0, 0, 0], strip: 'left' }); await T.paper(p, 'p'); await tryIt(); A.deepEqual(await look(), { fit: [0, 0, 0, 0], strip: 'bottom' });
      const u = await boxes('flip.pdf'); A.equal(u.length, 1); near(u[0], 175.7, 289.1); A.match((await p.$eval('#sheets', e => e.innerText)), /5 cm/); await T.paper(p, 'flip'); await T.okPaper(p, 'p0'); A.equal(await txt(p, '#nx'), nx, '試印不扣號碼'); A.equal(T.gas.rows('列印紀錄2026').length, logs);
      await part(p, '25 ATN'); await click(p, '[data-color=A170]');
      await val(p, '#qty', '4'); await go(p); const v = await boxes('port.pdf'); A.equal(v.length, 1); near(v[0], 175.7, 289.1);
      const [full] = texts('port.pdf'); A.ok(full > 5); A.deepEqual(texts('land.pdf'), [full, full], '橫印每一張都要完整');
    });
    await t.test('Sheet 紀錄對得上、畫面沒有錯誤', async () => {
      await T.synced(p); const r = T.gas.rows('列印紀錄2026'), pr = r.filter(x => x[2] == '列印');
      A.deepEqual(pr[0].slice(3, 19), ['CZ', 'C0250AANNN1', '25 ATN', 'A170', '', '1', '27.5', 'yd', '10', '3', '3', '', '', '4', 'CZ37001', 'CZ37004']);
      let next = 37001; for (const x of pr) { A.equal(x[17], 'CZ' + next); next += +x[16]; } A.equal(r.filter(x => x[2] == '補印').length, 1); A.equal(r.filter(x => x[2] == '微調').length, 1); A.deepEqual(T.errors, []);
      await part(p, '25 ATN'); await click(p, '[data-color=A170]'); await val(p, '#qty', '10'); await p.screenshot({ path: __dirname + '/out/screen.png' }); await click(p, '[data-l="1"]'); await new Promise(r => setTimeout(r, 200)); await p.screenshot({ path: __dirname + '/out/screen-vi.png' });
    });
  } catch (e) { if (p) await p.screenshot({ path: __dirname + '/out/fail-print.png' }); throw e; } finally { await T.stop(); }
});
