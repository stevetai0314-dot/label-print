// 開 Chrome 和兩個本機網站：一個是網頁，一個假裝是 Google
const http = require('http'), fs = require('fs'), path = require('path'), pp = require('puppeteer-core'), fake = require('./fake-gas.js');
const ROOT = path.join(__dirname, '..'), TYPE = { html: 'text/html', js: 'text/javascript', json: 'application/json', svg: 'image/svg+xml', webp: 'image/webp' };
const CHROME = process.env.CHROME || ['C:/Program Files (x86)/Google/Chrome/Application/chrome.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe'].find(fs.existsSync);
exports.start = async (seed, intake) => {
  const gas = fake(seed, intake), ctl = { down: false, loseReply: false, posts: 0 };
  const web = http.createServer((q, r) => { let f = decodeURIComponent(q.url.split('?')[0]).slice(1) || 'index.html'; f = path.join(ROOT, f); if (!fs.existsSync(f)) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'Content-Type': TYPE[f.split('.').pop()] || 'text/plain' }); r.end(fs.readFileSync(f)); });
  const api = http.createServer((q, r) => {
    if (ctl.down) return q.socket.destroy();
    let b = ''; q.on('data', c => b += c).on('end', async () => {
      if (ctl.slow) await new Promise(k => setTimeout(k, ctl.slow));
      const out = q.method === 'POST' ? (ctl.posts++, gas.post(b)) : /[?&]p=1/.test(q.url) ? gas.pend() : gas.get(...['m', 'd'].map(k => new URL(q.url, 'http://x').searchParams.get(k)));
      if (ctl.loseReply && q.method === 'POST') return q.socket.destroy(); // 寫進去了，但回覆斷掉
      r.writeHead(200, { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }); r.end(JSON.stringify(out));
    });
  });
  const br = await pp.launch({ executablePath: CHROME, headless: true });
  for (const s of [web, api]) await new Promise(k => s.listen(0, '127.0.0.1', k));
  const url = `http://127.0.0.1:${web.address().port}/`, apiUrl = `http://127.0.0.1:${api.address().port}/exec`;
  const errors = [];
  // ok：當作這台已經試印過。search：例如 ?app=1
  const open = async (ctx = br, { ok = true, search = '' } = {}) => {
    const p = await ctx.newPage(); await p.setViewport({ width: 1366, height: 768 }); p.setDefaultTimeout(10000);
    p.on('pageerror', e => errors.push(e.message));
    await p.evaluateOnNewDocument(() => { window.prints = 0; window.print = () => { window.prints++; }; });
    await p.goto(url + search); await p.waitForSelector('body[data-ready]'); if (ok) await okPaper(p, 'l0'); return p;
  };
  const okPaper = (p, k) => p.evaluate(async k => { await (await openStore()).set('paperOk', k); }, k);
  // 到設定裡換標籤紙：l、p 或 flip
  const paper = async (p, k) => { await click(p, '#cfgb'); await click(p, '#pb'); const q = k == 'flip' ? '[data-flip]' : `[data-paper=${k}]`; await p.waitForSelector(q); const was = await p.$eval(q, e => e.className); await click(p, q); await p.waitForFunction((q, k, was) => { const b = document.querySelector(q); return b && (k == 'flip' ? b.className != was : b.className == 'on'); }, {}, q, k, was); await click(p, '#dlg [data-x]'); };
  const tryOne = async p => { const n = await p.evaluate(() => window.prints); await click(p, '#cfgb'); await click(p, '#pb'); await p.waitForSelector('[data-try]'); await click(p, '[data-try]'); await p.waitForFunction(n => window.prints > n, {}, n); await p.waitForSelector('[data-good]'); await click(p, '[data-good]'); await p.waitForFunction(() => !document.querySelector('#dlg').open); };
  const setup = async (p, m = 'CZ', n = '37001') => {
    await p.waitForSelector('#ca'); await p.$eval('#ca', (e, v) => e.value = v, apiUrl); await p.type('#cm', m); await p.type('#cn2', n); await p.click('#cs');
    await p.waitForFunction(() => !document.querySelector('#dlg').open);
  };
  const part = async (p, q) => { await p.click('#part'); await p.type('#part', q); await p.keyboard.press('Enter'); };
  const click = (p, q) => p.$eval(q, e => e.click());
  const val = (p, q, v) => p.$eval(q, (e, v) => { e.value = v; e.dispatchEvent(new Event('input', { bubbles: true })); }, v);
  const txt = (p, q) => p.$eval(q, e => e.textContent);
  const go = async p => { const n = await p.evaluate(() => { document.querySelector('#toast').className = ''; return window.prints; }); await click(p, '#print'); await p.waitForFunction(n => window.prints > n, {}, n); await p.waitForFunction(() => document.querySelector('#toast').className === 'on'); };
  const synced = p => p.waitForFunction(() => /已同步/.test(document.querySelector('#sync').textContent));
  const stop = async () => { await br.close(); web.closeAllConnections(); api.closeAllConnections(); web.close(); api.close(); };
  return { okPaper, paper, tryOne, gas, ctl, br, errors, url, apiUrl, open, setup, part, click, val, txt, go, synced, stop };
};
// 把要印的標籤一張張截圖，解 QR
exports.readSheets = async p => {
  const { PNG } = require('pngjs'), jsQR = require('jsqr');
  await p.addStyleTag({ content: 'body.shot>*:not(#sheets){display:none!important}body.shot #sheets{display:block;--u:8px;background:#fff}body.shot{display:block;overflow:visible;height:auto}body.shot #sheets .lb{width:496px;height:816px}' });
  await p.evaluate(() => document.body.classList.add('shot'));
  const out = [];
  for (const l of await p.$$('#sheets .lb')) {
    const qr = [];
    for (const c of await l.$$('[data-f=qr]')) { const g = PNG.sync.read(Buffer.from(await c.screenshot())); qr.push(jsQR(new Uint8ClampedArray(g.data), g.width, g.height)?.data ?? null); }
    out.push({ text: await l.evaluate(e => e.innerText), qr, over: await l.evaluate(e => [...e.querySelectorAll('.v')].filter(v => v.scrollWidth > v.parentElement.clientWidth + 2 || v.scrollHeight > v.parentElement.clientHeight + 3).map(v => v.parentElement.dataset.f)) });
  }
  await p.evaluate(() => document.body.classList.remove('shot'));
  return out;
};
