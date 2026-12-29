// 操作畫面
(async () => {
  const E = Engine, I = Intake, { nrm, eye, isInt, UNIT } = E;
  const $ = q => document.querySelector(q), $$ = q => [...document.querySelectorAll(q)];
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt()};`);
  const ROWS = [...Array(E.MAX_DEFECTS).keys()], FULL = { A170: '170', A990: '990' };
  const t = (k, ...a) => X[k][lang].replace(/\{(\d)\}/g, (_, i) => a[i]);
  const unit = o => o.un == 4 ? ' pcs' : ' r';
  const today = () => new Date().toLocaleDateString('zh-TW', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const stamp = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`; };
  const blank = () => ({ met: '', color: '', k: '', len: '', un: 0, cls: '1', qty: '', cnt: 1, loose: '', remark: '', qc: '', df: ROWS.map(() => ['', '']) });

  const db = await openStore();
  let lang = +(await db.get('lang') || 0), cfg = await db.get('cfg'), lists = await db.get('lists'), tune = await db.get('tune') || {};
  let s = blank(), rec = [], at = '', tight = false, net = 'up', wait = 0, conflict = !!(await db.get('conflict')), draft = null, printing = false;
  let pend = await db.get('pend') || null, queue = [], link = null, tab = await db.get('tab') || 'pend';
  const wh = () => cfg?.dept == 'wh'; // 倉庫：一樣印新標籤，只是不讀待印。由設定連結決定，不用人選
  let flip = !!(await db.get('flip')), paper = await db.get('paper') || 'l'; // 這台的標籤紙：l 撕長邊（現場的紙，內容轉 90 度）、p 撕短邊
  const APP = new URLSearchParams(location.search).get('app') == '1'; // 從桌面圖示開的：按列印直接送標籤機，不跳視窗
  const MANY = 20; // 一次超過這個張數，再問一次
  let syncAt = await db.get('syncAt') || 0; // 最後一次真的連到 Google 的時間
  let asked = false; // 有人按了更新，還沒跑完
  const code = n => cfg.machine + n;

  /* ---------- 清單 ---------- */
  let P, IDX, KS, GEN, WHITE, LENS, DEF, DQ;
  const plain = x => E.bare(x).toUpperCase().replace(/[^\x20-\x7e]/g, '').trim();
  function useLists(l) {
    E.setFaces(Object.fromEntries((l?.faces || [])));
    P = Object.fromEntries((l?.parts || []).filter(p => p[0].length >= 11).map(([m, inch]) => [m, { inch, combos: [] }]));
    (l?.combos || []).forEach(([m, ...c]) => P[m]?.combos.push(c));
    IDX = Object.keys(P).map(m => { const z = E.specText(m); return { m, z, q: nrm(z), n: P[m].combos.length }; });
    const cs = l?.colors || [];
    GEN = [...new Set([...cs.filter(c => c[1] == '一般色').map(c => c[0]), 'A170', 'A990'])].filter(c => c != 'D000').sort();
    KS = cs.filter(c => c[1] != '一般色').map(c => c[0]);
    WHITE = new Set(cs.filter(c => c[2]).map(c => c[0]));
    LENS = (l?.lens || []).map(x => x[0] + ',' + x[1]);
    DEF = l?.defects || [];
    DQ = DEF.map(d => [d, nrm(plain(d[0] + ' ' + d[2]))]);
    Label.setDefectNames(Object.fromEntries(DEF.map(([c, z, v]) => [c, [z, v]])));
  }
  useLists(lists);
  const isWhite = o => WHITE.has(o.color == 'D000' ? o.k : o.color);
  const combos = m => P[m]?.combos || [];
  const spec = m => m ? E.specText(m) : '';

  const FN = { F: ['阻燃', 'chống cháy'], W: ['高周波', 'cao tần'], S: ['抗靜電', 'chống tĩnh điện'], L: ['耐加硫', 'chống lưu huỳnh'], M: ['多次膠', 'nhiều lớp keo'] };
  function desc(m) {
    const p = E.parts(m), o = [];
    o.push({ A1: ['一般勾', 'gai thường'], B1: ['一般毛', 'lông thường'], AA: ['TN 勾', 'gai TN'], BA: ['TN 毛', 'lông TN'] }[p.face]);
    o.push(m.slice(5, 11) == 'A1NNN2' ? ['兩邊有勾、中間沒勾', 'gai hai bên, giữa không gai'] : { 1: ['有邊', 'có biên'], X: ['無邊', 'không biên'], H: ['高緯密', 'mật độ cao'], K: ['高緯密、無邊', 'mật độ cao, không biên'], 5: ['進口回來的貨', 'hàng nhập về'] }[p.end]);
    o.push(p.fn == 'Y' ? (p.end == '1' ? ['抗 QUV 黃變', 'chống biến vàng QUV'] : ['耐酚黃', 'chống biến vàng phenol']) : FN[p.fn]);
    if (p.g != 'N' && p.z != 'N') o.push(['自黏膠 ' + m.slice(7, 10), 'keo tự dính ' + m.slice(7, 10)]);
    return o.filter(Boolean).map(x => x[lang]).join('、');
  }

  /* ---------- 用標籤找料號（不從入庫來的，例如台灣進口貨） ---------- */
  const KIND = { std: ['一般', 'Thường'], in: ['進口', 'Hàng nhập'], no: ['無邊', 'Không biên'], hi: ['高緯密', 'Mật độ cao'] };
  const SP = { N: ['無', 'Không'], ...FN, UV: ['抗黃變 UV', 'Chống biến vàng UV'], PY: ['耐酚黃', 'Chống biến vàng phenol'], SL: ['自黏膠', 'Keo tự dính'], etc: ['其他', 'Khác'] };
  const FACE = { A1: 'A', B1: 'B', AA: 'ATN', BA: 'BTN' };
  let flt = {};
  function traits(m) {
    const p = E.parts(m), glue = p.g != 'N' && p.z != 'N';
    return { kind: { 5: ['in'], X: ['no'], K: ['no', 'hi'], H: ['hi'] }[p.end] || ['std'], face: [p.face], w: [E.specText(m).split(' ')[0]],
      fn: [...(p.fn == 'N' ? glue ? [] : ['N'] : [p.fn == 'Y' ? (p.end == '1' ? 'UV' : 'PY') : FN[p.fn] ? p.fn : 'etc']), ...(glue ? ['SL'] : [])] };
  }
  function paintFilter() {
    const b = $('#flt'); b.hidden = !!link || !IDX.length; if (b.hidden) return b.replaceChildren();
    if (s.met) { b.innerHTML = `<div class="ch md"><button class="s" data-fr>${t('fredo')}</button></div>`; return; }
    const all = IDX.map(x => ({ ...x, tr: x.tr ||= traits(x.m) })), ok = (x, skip) => Object.entries(flt).every(([k, v]) => k == skip || x.tr[k].includes(v));
    const name = { kind: v => KIND[v][lang], fn: v => SP[v][lang], face: v => FACE[v] || Object.fromEntries(lists?.faces || [])[v] || v, w: v => v };
    const row = k => {
      const n = {}; all.filter(x => ok(x, k)).forEach(x => x.tr[k].forEach(v => n[v] = (n[v] || 0) + 1)); // 只列還有料號的，不會點到死路
      const fix = { kind: Object.keys(KIND), fn: Object.keys(SP) }[k], vs = fix ? fix.filter(v => n[v]) : Object.keys(n).sort((a, c) => k == 'w' ? a - c : n[c] - n[a]);
      return `<div class="ch md"><span>${t('f' + k)}</span>${vs.map(v => `<button data-fk="${k}" data-fv="${esc(v)}" class="${k == 'w' ? '' : 's '}${flt[k] == v ? 'on' : ''}">${esc(name[k](v))}</button>`).join('')}</div>`;
    };
    const any = Object.keys(flt).length, hit = any ? all.filter(x => ok(x)).sort((a, c) => c.n - a.n || (a.m < c.m ? -1 : 1)) : [];
    const f = document.activeElement?.dataset || {}, fk = f.fk, fv = f.fv;
    b.innerHTML = ['kind', 'face', 'fn'].map(row).join('') + (any ? row('w') : '') + (!any ? '' : hit.length > 12 ? `<div class="n">${t('fmore', hit.length)}</div>` : `<div class="res"><div class="n">${t('fpick')}</div><div class="ch">${hit.map(x => `<button data-sg="${esc(x.m)}"><b>${esc(x.z)}</b><small>${esc(x.m)}　${desc(x.m)}</small></button>`).join('')}</div></div>`);
    if (fk) b.querySelector(`[data-fk="${fk}"][data-fv="${fv}"]`)?.focus();
  }

  /* ---------- 標籤預覽 ---------- */
  const nd = () => E.defects(s).length;
  // 有零頭又有瑕疵：零頭那箱按列印時另外問，這裡只看整箱
  const full = o => isInt(o.loose) && E.defects(o).length ? { ...o, loose: '' } : o;
  const papers = E.sheetCount;
  const opts = (o, qty, c, date) => ({ qty, code: c, date: date || today(), white: isWhite(o), inch: o.inch ?? P[o.met]?.inch, tune: draft || tune });
  function preview() {
    const ready = !E.missing(full(s)).length, split = isInt(s.loose) && !nd();
    const ls = E.perDefect(full(s)).map((o, i) => Label.buildLabel(o, { ...opts(o, o.qty, code(cfg.next + i * s.cnt)), qr: ready })), a = ls[0];
    tight = ls.some(l => l.tight); $('#label').replaceChildren(a.el);
    let second = null;
    if (split) {
      second = Label.buildLabel(s, { ...opts(s, s.loose, code(cfg.next + s.cnt)), qr: ready }).el;
      second.querySelector('[data-f=qty]').dataset.f = 'loose';
    } else if (nd() > 1) second = ls[1].el; // 第三種以後不預覽，張數寫在標題
    $('#label2').replaceChildren(...(second ? [second] : []));
    $('#labs').className = second ? 'two' : '';
    $('[data-t=l1]').textContent = split ? t('lf') + ' × ' + s.cnt : nd() > 1 ? t('lof', 1, nd()) : t('l1');
    $('[data-t=lof]').textContent = split ? t('ll') + ' × 1' : t('lof', 2, nd());
    mark(); return split;
  }
  const mark = () => $$('#side .c').forEach(c => c.classList.toggle('at', !!at && c.dataset.f == at));

  /* ---------- 表單 ---------- */
  function missing() {
    const g = Math.abs(E.defectGap(s)) + unit(s), m = E.missing(full(s)).map(k => t(k) + (k == 'short' || k == 'more1' ? g : ''));
    if (!m.length && tight) m.push(t('tight'));
    return m;
  }
  const qtyLine = o => o.qty + unit(o) + (o.cnt > 1 || o.loose ? ' × ' + o.cnt : '') + (o.loose ? ' ＋ ' + o.loose + unit(o) + ' × 1' : '');
  function live() {
    if (!cfg) return;
    const split = preview(), so = $('#so'), sl = $('#sl'), dk = s.color == 'D000', n = nd() > 1 ? papers(full(s)) + (s.loose ? 1 : 0) : E.labelCount(s);
    so.textContent = !s.color ? t('nos') : dk ? s.k || t('nok') : FULL[s.color] || s.color;
    so.className = !s.color || (dk && !s.k) ? 'no' : isWhite(s) ? 'w' : '';
    sl.textContent = +s.len > 0 ? s.len + ' ' + UNIT[s.un] : t('nos'); sl.className = +s.len > 0 ? '' : 'no';
    const m = missing(), b = $('#print');
    b.className = m.length ? 'no' : '';
    b.innerHTML = m.length ? esc(t('need') + m.join('、')) : `${t('print')} ${n}${t('sheets')}${s.loose && nd() ? '…' : ''}<small>${code(cfg.next)}${n > 1 ? ' ～ ' + code(cfg.next + n - 1) : ''}　F9</small>`;
    const sum = s.df.reduce((a, d) => a + (+d[1] || 0), 0), g = E.defectGap(s), dn = $('#dn');
    dn.textContent = s.df.some(d => d[0] && d[1]) ? t('sum') + sum + ' / ' + s.qty + unit(s) + (g ? '　' + t(g > 0 ? 'short' : 'more1') + Math.abs(g) + unit(s) : '　✓') : '';
    dn.className = 'n' + (g ? ' warn' : ' good');
    $('#ds').textContent = nd() > 1 ? t('dsplit', nd()) : '';
    paintFrom();
    $$('[data-q2]').forEach(i => i.placeholder = nd() > 1 || s.df.some(d => d[1]) ? (g > 0 ? t('left') + g : t('qty')) : t('whole'));
    const big = isInt(s.qty) && isInt(s.loose) && +s.loose >= +s.qty, qs = $('#qs');
    qs.className = 'n' + (big ? ' warn' : '');
    qs.textContent = big ? t('big') : isInt(s.qty) && n > 1 ? `${qtyLine(s)}　＝　${n}${t('sheets')}，${t('tot')}${s.qty * s.cnt + (+s.loose || 0)}${unit(s)}` : t(link?.ex ? 'eachx' : 'each');
  }
  function ago() {
    const m = Math.max(0, Math.floor((Date.now() - syncAt) / 6e4));
    return m < 1 ? t('ago0') : m < 60 ? t('agom', m) : m < 1440 ? t('agoh', Math.floor(m / 60)) : t('agod', Math.floor(m / 1440));
  }
  function status() {
    $('#mc').textContent = cfg?.machine || '–'; $('#nx').textContent = cfg ? code(cfg.next) : '–';
    const b = $('#sync');
    b.textContent = !cfg?.api ? t('noapi') : asked ? t('ing') : net == 'off' ? t('off') + wait : wait ? t('up') + wait : syncAt ? t('on', ago()) : t('on0'); b.title = t('synct');
    b.className = !cfg?.api || (net == 'off' && !asked) ? 'off' : '';
    $('#bars').innerHTML = conflict ? `<div class="bar">${t('conflict')}</div>` : '';
  }
  function paint() {
    const cs = combos(s.met);
    $$('[data-t]').forEach(e => e.textContent = t(e.dataset.t)); $$('[data-l]').forEach(b => b.classList.toggle('on', +b.dataset.l == lang));
    document.documentElement.lang = lang ? 'vi' : 'zh-Hant';
    status();
    $('#pq').placeholder = t('pqh'); $('#part').placeholder = t('ph'); $('#k').placeholder = t('kph');
    paintFilter();
    $('#pn').textContent = s.met ? `${s.met}　${desc(s.met)}　｜　${t('un')}` : '';
    const own = new Set(cs.map(c => c[0]));
    const cb = c => `<button data-color="${esc(c)}" class="${WHITE.has(c) ? 'w ' : ''}${s.color == c ? 'on ' : ''}${own.size && !own.has(c) ? 'un' : ''}">${c == 'D000' ? 'D000 ' + t('sp') : FULL[c] || esc(c)}</button>`;
    const rest = GEN.filter(c => !FULL[c]);
    $('#colors').innerHTML = [Object.keys(FULL), rest.filter(c => c[0] == 'C'), rest.filter(c => c[0] != 'C'), ['D000']].filter(l => l.length).map(l => `<div class="ch md">${l.map(cb).join('')}</div>`).join('');
    $('#kb').hidden = s.color != 'D000';
    const seen = cs.some(c => c[0] == s.color && c[2] == s.len && c[3] == s.un), like = s.k ? KS.filter(x => x != s.k && eye(x) == eye(s.k)) : [];
    $('#cn').className = 'n warn';
    $('#cn').textContent = [like.length ? t('look') + like.join('、') : '', s.met && s.color && s.len && !seen ? t('odd') : ''].filter(Boolean).join('　');
    const near = new Set(cs.filter(c => !s.color || c[0] == s.color).map(c => c[2] + ',' + c[3])), top = ['25', '50', '27.5', '55'];
    const pos = l => { const n = top.indexOf(l.split(',')[0]); return n < 0 ? 9 : n; };
    const lb = l => { const [a, u] = l.split(','); return `<button data-len="${esc(l)}" class="${$('#lo').hidden && s.len == a && s.un == u ? 'on ' : ''}${near.size && !near.has(l) ? 'un' : ''}">${esc(a)}</button>`; };
    $('#lens').innerHTML = [['1', 'yd'], ['2', 'me'], ['4', 'mi']].map(([u, k]) => {
      const l = LENS.filter(x => x.endsWith(',' + u)).sort((a, b) => (u != '4' ? pos(a) - pos(b) : 0) || parseFloat(a) - parseFloat(b));
      return `<div class="ch md"><span>${t(k)}</span>${l.map(lb).join('')}${u == '4' ? `<button class="s ${$('#lo').hidden ? '' : 'on'}" style="margin-left:12px" data-lo>${t('oth')}…</button>` : ''}</div>`;
    }).join('');
    $('#clss').innerHTML = ['1', '2', '3', '7', '9', '0'].map(c => `<button data-cls="${c}" class="${s.cls == c ? 'on' : ''}">${c}</button>`).join('');
    $('#ql').textContent = t(s.un == 4 ? 'pcs' : 'qty'); $$('.qu').forEach(e => e.textContent = unit(s).trim());
    paintDefects(); paintRecent(); paintPending(); paintPaper(); live();
    if (!$('#tuner').hidden) paintTuner();
  }
  // 內容沒變就不重畫。按下去的瞬間按鈕被換掉，那一下會沒作用
  function setHtml(e, h) { if (e._h !== h) { e.innerHTML = h; e._h = h; } }
  function paintRecent() {
    const mine = (r, i) => `<div class="r"><button class="go" data-rec="${i}"><span class="big"><span>${esc(spec(r.o.met))}</span><span>${esc(E.colorText(r.o))}</span></span>${esc(r.o.len)} ${UNIT[r.o.un]}　${esc(qtyLine(r.o))}</button><small><span>${esc(r.time.slice(5, 16))}　${r.count}${t('sheets')}${E.defects(r.o).length ? '　' + t('def') : ''}</span><button data-re="${i}">${t('again')}</button></small></div>`;
    if (wh()) return setHtml($('#rl'), rec.map(mine).join(''));
    // 整理課：每一台從待印印出的（Google 端留 3 天）＋這台自己輸入印的，新的在上面
    const rows = printedRows(), has = new Set(rows.map(z => z[0])), q = words();
    const own = rec.map((r, i) => ({ r, i })).filter(x => !x.r.src || !has.has(x.r.src));
    const l = [...rows.map(z => ({ at: z[15], text: rowText(z), card: () => didCard(z) })), ...own.map(({ r, i }) => ({ at: r.time, text: [spec(r.o.met), E.colorText(r.o), r.o.met, r.o.len, r.o.remark].join(''), card: () => mine(r, i) }))]
      .filter(x => found(x.text, q)).sort((x, y) => x.at < y.at ? 1 : -1).slice(0, SHOW);
    setHtml($('#rl'), `<div class="n" style="margin:0 0 6px">${t('didn')}</div>` + (l.map(x => x.card()).join('') || `<div class="n">${t(q.length ? 'none2' : 'did0')}</div>`));
  }
  function load(o) {
    link = null; s = { ...blank(), ...structuredClone(o) }; delete s.inch;
    // 以前可以一格選兩種，帶回來時拆成一種一行，數量重新填
    s.df = s.df.flatMap(d => { const a = d[0].split('|'); return a.filter(listed).length > 1 ? a.map(c => [c, '']) : [d]; }).slice(0, E.MAX_DEFECTS);
    ROWS.forEach(i => s.df[i] ??= ['', '']);
    $('#lo').hidden = true; $('#part').value = spec(s.met); $('#k').value = s.k; $('#qty').value = s.qty; $('#cnt').value = s.cnt; $('#loose').value = s.loose; $('#remark').value = s.remark;
    $('#more').open = s.df.some(d => d[0]); $$('#defs input').forEach(i => i.value = ''); paint();
  }
  function setLen() {
    if (link) return; // 從入庫帶進來的卷長不要被改掉
    const cs = combos(s.met).filter(c => !s.color || c[0] == s.color);
    if (!cs.length || cs.some(c => c[2] == s.len && c[3] == s.un)) return;
    const d = cs.find(c => c[2] == '27.5' && c[3] == '1') || cs[0];
    s.len = d[2]; s.un = +d[3]; $('#lo').hidden = true;
  }
  function pick(m) {
    s.met = m; $('#part').value = spec(m); $('#pp').hidden = true;
    const c = [...new Set(combos(m).map(x => x[0]))];
    if (!link && !c.includes(s.color)) { s.color = c.length == 1 ? c[0] : ''; s.k = ''; $('#k').value = ''; }
    learn(m); setLen(); paint(); (s.color ? (s.color == 'D000' ? $('#k') : $('#qty')) : $('#colors button')).focus();
  }
  // 從入庫點進來選了料號就記住，不用印。Google 端還是舊版時（沒有 learn）先不記
  const learnedFor = k => (lists?.learn || []).find(x => x[0] == k)?.[1];
  const putLearn = (l, k, m) => [...l.filter(x => x[0] != k), [k, m]];
  async function learn(m) {
    if (!link || !lists?.learn) return;
    const k = I.specKey(link); if (learnedFor(k) == m) return;
    lists.learn = putLearn(lists.learn, k, m); link.last = m; if (!link.sug.includes(m)) link.sug = [m, ...link.sug];
    toast(t('learned', k, spec(m)));
    await db.enqueue({ type: 'learn', key: k, met: m, time: stamp() }); await db.set('lists', lists); await refresh(); sync();
  }

  /* ---------- 待印（內銷倉的入庫紀錄） ---------- */
  let kind = 'in'; // 打開先看內銷；in 內銷、ex 外銷、all 全部
  const tag = r => `<span class="tag">${t(r.ex ? 'kex' : 'kin')}</span>`, side = r => r.ex ? 'ex' : 'in';
  const SHOW = 100, skipped = new Set(); // 按了「不用印」的留在畫面上，按錯可以復原
  const nice = c => FULL[c] || c, num = x => +x || 0;
  const rowQty = r => (num(r.per) * num(r.box) ? `${r.per} × ${r.box}` : '') + (num(r.rem) ? `${num(r.per) * num(r.box) ? ' ＋ ' : ''}${r.rem}` : '') + ' r';
  // 清單上直接寫要印的數量，印掉一部分就寫剩下的
  const todo = (z, r) => { const b = I.boxesFor(I.left(z), num(r.per), num(r.box)); return b.loose || b.cnt > 1 || b.qty == r.per ? { per: b.qty, box: b.cnt, rem: b.loose } : { rem: b.qty }; };
  const seenAt = k => k.slice(5, 16);
  function openRows() {
    return I.applyQueue(pend?.rows || [], queue).filter(r => skipped.has(r[0]) || (!r[14] && I.left(r) > 0));
  }
  // 印過的（整筆或一部分）。只代表按過列印，標籤機有沒有印出來不知道
  const printedRows = () => I.applyQueue(pend?.rows || [], queue).filter(r => r[15] && !r[14]);
  const words = () => $('#pq').value.trim().split(/\s+/).map(x => nrm(E.bare(x))).filter(Boolean);
  const rowText = r => [r[1], r[2], r[1], r[3], r[5], r[10], r[11], r[12]].join('');
  const found = (x, qs) => { const z = nrm(E.bare(x)); return qs.every(q => z.includes(q)); };
  const rowName = r => esc(r.spec) + (r.type && r.type != 'NY' ? ' ' + esc(r.type) : '');
  function didCard(z) {
    const r = I.obj(z), all = I.done(z), n = all ? rowQty(r) : num(r.printed) ? r.printed + ' / ' + r.total + ' r' : '';
    return `<div class="r ${side(r)}"><button class="go" data-dn="${esc(r.key)}">${tag(r)}<span class="big"><span>${rowName(r)}</span><span>${esc(nice(r.color))}</span></span>${esc(r.len)}　${esc(n)}<span class="who">${esc(r.staff)}</span></button><small><span>${esc(seenAt(r.at))}　${esc(r.by)}</span><span class="mk">✓ ${t(all ? 'maybe' : 'some')}</span></small></div>`;
  }
  function paintPending() {
    const now = tab == 'rl' || wh() ? 'rl' : 'pend';
    $('#pq').hidden = wh(); $('.tabs [data-tab=rl]').textContent = t(wh() ? 'rec2' : 'did');
    $$('.tabs [data-tab]').forEach(b => { b.classList.toggle('on', b.dataset.tab == now); b.hidden = wh() && b.dataset.tab == 'pend'; }); ['pend', 'rl'].forEach(k => $('#' + k).hidden = k != now);
    const all = openRows(), qs = words(), isKind = (r, k) => k == 'all' || (k == 'ex') == !!r[17];
    const match = all.filter(r => found(rowText(r), qs)), hit = match.filter(r => isKind(r, kind)).reverse();
    // 數字是找到的筆數，這一種沒有時，看得到另一種有沒有
    $('#kf').hidden = !pend?.rows; setHtml($('#kf'), [['all', 'kall'], ['in', 'kin'], ['ex', 'kex']].map(([k, w]) => `<button data-kind="${k}" class="${k == kind ? 'on' : ''}">${t(w)} <b>${match.filter(r => isKind(r, k) && !skipped.has(r[0])).length}</b></button>`).join(''));
    const top = r => qs.some(q => nrm(r[2]).startsWith(q)) ? 0 : 1; // 找 50B 時，150B 排後面
    hit.sort((a, b) => top(a) - top(b));
    $('#pc').textContent = pend?.rows ? all.filter(r => !skipped.has(r[0])).length : '';
    // 找的東西不在待印，但印過了：直接講，不要讓人以為還沒同步
    const did = qs.length ? printedRows().filter(r => I.done(r) && found(rowText(r), qs)).sort((a, b) => a[15] < b[15] ? 1 : -1) : [];
    $('#ph').hidden = !did.length;
    setHtml($('#ph'), did.length ? t('hint', did.length) + did.slice(0, 3).map(z => { const r = I.obj(z); return `<b>${rowName(r)} ${esc(nice(r.color))}　${esc(seenAt(r.at))}　${esc(r.by)}</b>`; }).join('') + `<button data-tab="rl">${t('hintgo')}</button>` : '');
    const m = [!pend ? '' : pend.old ? t('pold') : pend.err ? t('perr') + pend.err : !pend.rows ? t('pno') : kind != 'in' && all.length && all.every(r => r.length < 18) ? t('pold') : !all.some(r => isKind(r, kind)) ? t({ in: 'pnone', ex: 'pnonex', all: 'pnonea' }[kind]) : !hit.length ? t('none2') : hit.length > SHOW ? t('pcap', SHOW, hit.length) : '', pend?.more ? t('pmore') : '', pend?.at ? t('pat') + pend.at.slice(11, 16) : ''].filter(Boolean);
    $('#pm').textContent = m.join('　');
    setHtml($('#pl'), hit.slice(0, SHOW).map(z => {
      const r = I.obj(z), sk = skipped.has(r.key), part = r.at && !sk;
      return `<div class="r ${side(r)} ${link?.key == r.key ? 'on' : ''} ${sk ? 'sk' : ''}"><button class="go" data-p="${esc(r.key)}" ${sk ? 'disabled' : ''}>${tag(r)}<span class="big"><span>${esc(r.spec)}${r.type && r.type != 'NY' ? ' ' + esc(r.type) : ''}</span><span>${esc(nice(r.color))}</span></span>${esc(r.len)}　${esc(rowQty(todo(z, r)))}<span class="who">${esc(r.staff)}</span></button>${part ? `<small><span class="mk">✓ ${t('some')}　${esc(seenAt(r.at))}　${esc(r.by)}</span></small>` : ''}<small><span>${esc(seenAt(r.key))}　${esc(r.grade)}</span><button data-sk="${esc(r.key)}" ${sk ? 'data-un="1"' : ''}>${t(sk ? 'undoSkip' : 'skip')}</button></small></div>`;
    }).join(''));
  }
  $('#pq').addEventListener('input', () => { paintPending(); paintRecent(); });
  // 點到印過的：先問是要補印，還是真的要新的
  async function askDone(key) {
    const z = printedRows().find(r => r[0] == key); if (!z) return;
    const r = I.obj(z), mine = (await db.recent(3000)).filter(x => x.src == key).reverse();
    const d = dlg(`<h2>${t('mt')}</h2><div>${esc([r.spec, nice(r.color), r.len, rowQty(r)].join('　'))}</div><div class="n">${t('mn', esc(r.by), esc(r.at.slice(5, 16)))}</div>
      ${mine.length ? `<div style="margin-top:12px;font-weight:600">${t('mre')}</div><div class="ch" style="margin:6px 0">${mine.map((x, i) => `<button data-old="${i}">${x.machine}${x.from}${x.count > 1 ? ' ～ ' + x.machine + (x.from + x.count - 1) : ''}</button>`).join('')}</div>` : `<div class="n">${t('moth', esc(r.by))}</div>`}
      <div class="n warn" style="margin-top:12px">${t('mwarn')}</div><div class="end"><button data-new>${t('mnew')}</button><button data-x class="pri">${t('cancel')}</button></div>`);
    d.querySelectorAll('[data-old]').forEach(b => b.onclick = () => { d.close(); reprint(mine[b.dataset.old]); });
    d.querySelector('[data-new]').onclick = () => { d.close(); fromIntake(key); };
  }
  function fromIntake(key) {
    const z = [...openRows(), ...printedRows()].find(r => r[0] == key); if (!z) return;
    const r = I.obj(z), todoN = I.done(z) ? +r.total || 0 : I.left(z), c = I.parseColor(r.color, GEN, KS), l = I.parseLen(r.len), why = I.parseReason(r.reason, r.grade, DEF.map(d => d[0]));
    const df = blank().df; if (why) df[0] = [why, ''];
    load({ ...blank(), color: c.color, k: c.k, ...l, cls: I.GRADE[r.grade] || '', ...(r.ex ? I.oneLabel : I.boxesFor)(todoN, num(r.per), num(r.box)), df, qc: I.parseQc(r.staff) });
    link = { ...r, sum: r.ex ? s.remark : '', left: todoN, c, l, sug: I.suggest({ ...r, color: c.color, special: c.color == 'D000' }, IDX.map(x => ({ m: x.m, combos: P[x.m].combos }))) };
    link.last = learnedFor(I.specKey(r)); if (!P[link.last] || !I.fits(r, link.last)) link.last = ''; // 停用的、無邊的、高緯密對不上的不建議
    if (link.last) link.sug = [link.last, ...link.sug.filter(m => m != link.last)];
    if (c.isNew) $('#k').value = r.color;
    paint(); $('#form').scrollTop = 0; ($('#from [data-sg]') || $('#part')).focus();
  }
  function paintFrom() {
    const b = $('#from'); b.hidden = !link; if (!link) { b.replaceChildren(); b.dataset.h = ''; return; }
    b.className = side(link);
    const now = isInt(s.qty) && s.un != 4 ? I.rolls({ o: { ...s, loose: isInt(s.loose) ? s.loose : '' } }) : 0, d = link.left - now;
    const diff = s.color != link.c.color || (!link.c.isNew && s.k != link.c.k) || (link.l.len && (+s.len != +link.l.len || s.un != link.l.un));
    const h = `<div class="hd"><div><b>${t('fromh')} ${esc(seenAt(link.key))}</b>　${esc([link.spec, link.type, nice(link.color), link.grade, link.len].join('　'))}　${esc(rowQty(link))}<div class="n" style="margin:0">${esc([link.staff, link.note, link.reason && t('reason') + link.reason].filter(Boolean).join('　｜　'))}</div></div><button class="s" data-ul>${t('unlink')}</button></div>
      <div class="n">${t(link.sug.length ? 'sug' : 'nosug')}</div>${link.sug.length ? `<div class="ch">${link.sug.map(m => `<button data-sg="${m}" class="${s.met == m ? 'on' : ''}"><b>${esc(spec(m))}</b>${m == link.last ? `<small><b>${t('last')}</b></small>` : ''}<small>${m}　${desc(m)}</small></button>`).join('')}</div>` : ''}
      ${link.c.isNew && !s.k && s.color == 'D000' ? `<div class="n warn">${t('newk', esc(link.color))} <button class="s" data-nk="${esc(link.color)}">${t('add')}${esc(link.color)}</button></div>` : ''}${diff ? `<div class="n warn">${t('diff')}</div>` : ''}${now ? `<div class="n ${d < 0 ? 'warn' : d ? '' : 'good'}">${d < 0 ? t('over', -d) : d ? t('after', d) : t('equal')}</div>` : ''}`;
    if (b.dataset.h != h) { const f = document.activeElement?.dataset?.sg; b.innerHTML = h; b.dataset.h = h; if (f) b.querySelector(`[data-sg="${f}"]`)?.focus(); }
  }

  // 這台印對過才能正式印。換了撕的邊或方向，要重新試印
  const sig = () => paper + (flip ? 1 : 0);
  async function gate() { if (await db.get('paperOk') == sig()) return true; paperDialog(); return false; }
  function askMany(n, go) {
    const d = dlg(`<h2>${t('many', n)}</h2><div class="n">${t('manyn')}</div><div class="end"><button data-x>${t('cancel')}</button><button class="pri" id="go">${t('print')} ${n}${t('sheets')}</button></div>`);
    $('#go').onclick = () => { d.close(); go(); };
  }
  const why = e => t('fail') + (e.message == 'code-too-long' ? t('long') : e.message);

  /* ---------- 下拉選單 ---------- */
  function popup(inp, pop, rows, choose, emptyPicksNone) {
    let i = 0, list = [], bye; // 剛離開又馬上回來時，不能被上一次的計時關掉選單
    const show = () => { list = rows(inp.value); if (!list) { list = []; pop.hidden = true; return; } i = emptyPicksNone && !inp.value.trim() ? -1 : 0; pop.innerHTML = list.map((r, j) => `<button type="button" tabindex="-1" data-j="${j}" class="${j == i ? 'at' : ''}">${r.h}</button>`).join('') || `<p>${t('none')}</p>`; pop.hidden = false; };
    inp.addEventListener('input', show); inp.addEventListener('focus', () => { clearTimeout(bye); inp.select(); show(); }); 
    // 用滑鼠點也要全選，不然新打的字會接在舊的後面
    inp.addEventListener('mousedown', e => { e.preventDefault(); inp.focus(); inp.select(); if (pop.hidden) show(); }); inp.addEventListener('blur', () => { bye = setTimeout(() => pop.hidden = true, 130); });
    pop.addEventListener('mousedown', e => { e.preventDefault(); const b = e.target.closest('[data-j]'); if (b) choose(list[b.dataset.j]); });
    inp.addEventListener('keydown', e => {
      if (e.key == 'ArrowDown' || e.key == 'ArrowUp') { e.preventDefault(); i = Math.max(0, Math.min(list.length - 1, i + (e.key == 'ArrowDown' ? 1 : -1))); const bs = pop.querySelectorAll('[data-j]'); bs.forEach((b, j) => b.classList.toggle('at', j == i)); bs[i]?.scrollIntoView({ block: 'nearest' }); }
      else if (e.key == 'Enter') { e.preventDefault(); if (!pop.hidden && list[i]) choose(list[i]); } else if (e.key == 'Escape') pop.hidden = true;
    });
  }
  const blue = x => `<span style="color:var(--dye);font-weight:700">${x}</span>`;
  popup($('#part'), $('#pp'), v => {
    if (!nrm(v) && !link) return null; // 沒打字就讓人點下面的標籤，不要蓋住
    const q = nrm(v), sc = x => x.q == q ? 0 : x.q.startsWith(q) ? 1 : x.m.includes(q) ? 2 : 9;
    return IDX.filter(x => !link || I.fits(link, x.m)).map(x => [sc(x), x]).filter(a => a[0] < 9).sort((a, b) => a[0] - b[0] || (q ? a[1].q.length - b[1].q.length : 0) || b[1].n - a[1].n).slice(0, 40).map(([, x]) => ({ m: x.m, h: `<b>${esc(x.z)}</b><span>${esc(x.m)}　${desc(x.m)}</span>` }));
  }, r => pick(r.m));
  popup($('#k'), $('#kp'), v => {
    const q = nrm(v), z = k => { const n = nrm(k); return n == q ? 0 : n.startsWith(q) ? 1 : 2; }, nk = v.trim().toUpperCase();
    const l = KS.filter(k => nrm(k).includes(q)).sort((a, b) => z(a) - z(b) || a.localeCompare(b, 'en', { numeric: true })).map(k => ({ k, h: `<b>${esc(k)}</b>` }));
    if (q && !KS.some(k => nrm(k) == q)) l.push({ n: nk, h: blue(t('add') + esc(nk)) });
    return l;
  }, r => { if (r.n) return addColor(r.n); useColor(r.k); });
  function useColor(k) { s.k = k; $('#k').value = k; $('#kp').hidden = true; paint(); $('#qty').focus(); }
  $('#part').addEventListener('input', () => { if (s.met) { s.met = ''; $('#pn').textContent = ''; live(); paintFilter(); } });
  $('#k').addEventListener('input', () => { if (s.k) { s.k = ''; live(); } });

  function dlg(h) { const d = $('#dlg'); d.innerHTML = h; d.oncancel = null; if (!d.open) d.showModal(); return d; }
  $('#dlg').addEventListener('click', e => { if (e.target.closest('[data-x]')) $('#dlg').close(); });
  function addColor(n) {
    const d = dlg(`<h2>${t('at')}</h2><input id="nk" maxlength="16" value="${esc(n)}" aria-label="${t('kn')}"><input id="nw" maxlength="40" placeholder="${t('who')}" aria-label="${t('who')}"><div class="n warn" id="ne"></div><div class="end"><button data-x>${t('cancel')}</button><button class="pri" id="ns">${t('save')}</button></div>`);
    let ok = ''; $('#nw').focus();
    $('#ns').onclick = async () => {
      const k = $('#nk').value.trim().toUpperCase().replace(/[^\x20-\x7e]|[;=|]/g, ''), e = $('#ne'), dup = [...KS, ...GEN].find(x => nrm(x) == nrm(k)), who = $('#nw').value.trim();
      if (!nrm(k)) return;
      if (/ATN|BTN/.test(nrm(k))) return e.textContent = t('tn');
      if (dup) { d.close(); if (GEN.includes(dup)) { s.color = dup; s.k = ''; paint(); } else useColor(dup); return toast(t('same') + dup); }
      const dg = x => x.replace(/\D/g, ''), like = KS.filter(x => eye(x) == eye(k) || (dg(x).length > 2 && dg(x) == dg(k)));
      if (like.length && ok != k) { ok = k; return e.textContent = t('near') + like.join('、'); }
      if (!who) return e.textContent = t('nob');
      lists.colors.push([k, '特殊色', 0]); await db.set('lists', lists); await db.enqueue({ type: 'color', k, who, time: stamp() });
      useLists(lists); d.close(); useColor(k); sync();
    };
  }
  let tt; function toast(m) { const e = $('#toast'); e.textContent = m; e.className = 'on'; clearTimeout(tt); tt = setTimeout(() => e.className = '', 4200); }

  /* ---------- 瑕疵 ---------- */
  $('#defs').innerHTML = ROWS.map(i => `<div id="dr${i}" data-c="def${i}"><div class="dg"><span class="dg" id="dc${i}" style="margin:0"></span><input id="d${i}" autocomplete="off" spellcheck="false"><input data-q2="${i}" inputmode="numeric" autocomplete="off"></div><div class="pop g d" id="dp${i}" hidden></div></div>`).join('');
  const listed = c => DEF.some(d => d[0] == c);
  const codesOf = i => s.df[i][0] ? s.df[i][0].split('|') : [];
  function paintDefects() {
    const inList = c => DEF.some(d => d[0] == c && d[1] && d[2]), zh = c => /[\u3400-\u9fff]/.test(c), vi = c => /[a-z\u00c0-\u1ef9]/i.test(c.replace(/[A-Z][A-Z\d][A-Z]\d{2}/g, ''));
    const bad = s.df.map(d => d[0] ? d[0].split('|') : []).filter(a => a.length && !a.some(inList) && !(a.some(zh) && a.some(vi))).map(a => a.join(' '));
    $('#dw').textContent = bad.length ? t('noname', bad.join('、')) : '';
    const last = s.df.findLastIndex(d => d[0] || d[1]), nm = c => DEF.find(d => d[0] == c)?.[1 + lang] || '';
    ROWS.forEach(i => {
      const a = codesOf(i), q = $(`[data-q2="${i}"]`);
      $('#dr' + i).hidden = i > last + 1;
      $('#dc' + i).innerHTML = a.map((c, j) => `<button data-rm="${i},${j}">${esc(c)}<small>${esc(nm(c))}　×</small></button>`).join('');
      $('#d' + i).hidden = a.length > 2; $('#d' + i).placeholder = t('dph'); q.value = s.df[i][1]; q.setAttribute('aria-label', t('dq'));
    });
  }
  function defHits(v) {
    const h = d => ({ c: d[0], h: `<b>${esc(d[0])}</b><span>${esc(d[1 + lang])}</span>` }), z = v.trim(); if (!z) return DEF.map(h);
    const q = nrm(plain(v)), w = E.clean(v), same = d => nrm(d[0]) == q;
    const l = DQ.filter(([d, p]) => (q && p.includes(q)) || d[1].includes(z)).sort((a, b) => same(b[0]) - same(a[0]) || b[1].startsWith(q) - a[1].startsWith(q)).map(x => h(x[0]));
    if (w && !DEF.some(same)) l.push({ c: w, h: blue(t('free') + esc(w)) });
    return l;
  }
  ROWS.forEach(i => {
    const I = $('#d' + i), Q = $(`[data-q2="${i}"]`);
    popup(I, $('#dp' + i), defHits, r => { let a = codesOf(i); if (listed(r.c) || a.some(listed)) a = [r.c]; else if (!a.includes(r.c) && a.length < 3) a.push(r.c); /* 清單裡的就是一種，換掉；清單沒有的可以再補中越文 */ s.df[i][0] = a.join('|'); I.value = ''; $('#dp' + i).hidden = true; paint(); Q.focus(); }, true);
    I.addEventListener('focus', () => setTimeout(() => $('#dp' + i).scrollIntoView({ block: 'nearest' }), 0));
    I.addEventListener('keydown', e => { if (e.key == 'Enter' && !I.value.trim() && s.df[i][0]) Q.focus(); });
    Q.onfocus = () => Q.select(); Q.oninput = () => { s.df[i][1] = Q.value.trim(); live(); };
    Q.onkeydown = e => { if (e.key == 'Enter') { e.preventDefault(); const n = ROWS.find(j => !s.df[j][0]); (E.defectGap(s) > 0 && n != null ? $('#d' + n) : $('#print')).focus(); } };
  });

  /* ---------- 列印 ---------- */
  function sheet(o, qty, c, date) {
    const op = opts(o, qty, c, date), r = Label.buildLabel(o, { ...op, qr: true });
    if (r.tight) throw new Error(t('tight'));
    // 舊紀錄（v20 以前）一張有好幾種瑕疵，補印要跟原來一樣
    return E.defects(o).length > 1 ? [r.el, Label.buildDefectLabel(o, op)] : [r.el];
  }
  function paintPaper() {
    const [w, h] = paper == 'l' ? [102, 62] : [62, 102];
    $('#page').textContent = `@page{size:${w}mm ${h}mm;margin:0}`;
  }
  async function sendToPrinter(els) {
    paintPaper();
    const box = $('#sheets'); box.replaceChildren(...(paper == 'l' || flip ? els.map(e => { const d = document.createElement('div'); d.className = 'pg' + (paper == 'l' ? ' l' : '') + (flip ? ' f' : ''); d.append(e); return d; }) : els));
    await document.fonts.ready; // 視窗在背景時畫面不會更新，最多等 0.3 秒，不能卡住
    await new Promise(r => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 300); });
    const title = document.title; document.title = 'label';
    try { window.print(); } finally { document.title = title; }
  }
  // 標籤紙和試印：不扣號碼、不記錄。印完要人看過、按「印對了」才算數
  async function paperDialog(step = '') {
    const ok = await db.get('paperOk') == sig(), [w, h] = paper == 'l' ? [10.2, 6.2] : [6.2, 10.2];
    const d = dlg(`<div id="paper"><h2>${t('papert')}</h2>${ok ? `<div class="n good">${t('pok')}</div>` : step ? '' : `<div class="n warn">${t('pfirst')}</div>`}
      <label>${t('paper')}</label><div class="pair">${['l', 'p'].map(k => `<button data-paper="${k}" class="${k == paper ? 'on' : ''}">${t('p' + k)}</button>`).join('')}</div><div class="pair"><button data-flip class="${flip ? 'on' : ''}">${t('flip')}</button></div><div class="n">${t('pnote', w, h)}</div>
      ${step == 'check' ? `<div class="hint"><b>${t('pask')}</b><ol>${['pc1', 'pc2', 'pc3'].map(k => `<li>${t(k)}</li>`).join('')}</ol><div class="pair"><button data-bad>${t('pbad')}</button><button data-good class="pri">${t('pgood')}</button></div></div>` : ''}
      <details ${step == 'bad' ? 'open' : ''}><summary>${t('pq')}</summary><ul>${['pf1', 'pf2', 'pf3'].map(k => `<li>${t(k)}</li>`).join('')}</ul><a href="linux/" target="_blank">${t('plinux')}</a></details></div>
      <div class="end"><button data-x>${t('close')}</button><button data-try class="${step == 'check' ? '' : 'pri'}">${t('try')}</button></div>`);
    const on = (q, f) => { const b = d.querySelector(q); if (b) b.onclick = f; };
    d.querySelectorAll('[data-paper]').forEach(b => b.onclick = async () => { paper = b.dataset.paper; await db.set('paper', paper); paintPaper(); paperDialog(step == 'bad' ? 'bad' : ''); });
    on('[data-flip]', async () => { flip = !flip; await db.set('flip', flip); paintPaper(); paperDialog(step == 'bad' ? 'bad' : ''); });
    on('[data-try]', async () => {
      if (printing) return;
      printing = true; d.close();
      try { await sendToPrinter([Label.buildTest(t('tt'), t('tno'))]); } finally { printing = false; }
      paperDialog('check');
    });
    on('[data-bad]', async () => { await db.set('paperOk', ''); paperDialog('bad'); }); // 以前印對過，現在不對，也要重新試印
    on('[data-good]', async () => { await db.set('paperOk', sig()); d.close(); toast(t('pdone')); });
  }
  function firstGap() {
    const m = E.missing(s);
    if (!m.length) return '#d0';
    return { part: '#part', color: '#colors button', kn: '#k', len: '#lens button', cls: '#clss button', qty: '#qty', pcs: '#qty', lbad: '#loose', split: '#loose' }[m[0]]
      || (i => i < 0 ? `[data-q2="${s.df.findLastIndex(d => d[0])}"]` : s.df[i][0] ? `[data-q2="${i}"]` : '#d' + i)(s.df.findIndex(d => !d[0] != !d[1] || (d[0] && (d[1] || nd() > 1) && !isInt(d[1]))));
  }
  function filled() {
    const m = missing();
    if (!m.length) return true;
    { const q = firstGap(); if (/^#d\d|q2/.test(q)) $('#more').open = true; $(q).focus(); $(q).select?.(); toast(t('need') + m.join('、')); }
    return false;
  }
  // 整箱有瑕疵又有零頭：先問清楚零頭那箱，再一次印完，不留下一次動作
  function askLoose(go) {
    const lq = s.loose + unit(s), one = nd() == 1, x = { way: one ? '' : 'diff', cls: '', df: blank().df }, nm = c => c + ' ' + (DEF.find(d => d[0] == c)?.[1 + lang] || '');
    const d = dlg(`<div id="ask"><h2>${t('lt', lq)}</h2><div class="pair">${one ? `<button data-way="same">${t('lsame')}<small>${t('cls')} ${s.cls}　${esc(E.defects(s)[0][0].split('|').map(nm).join('、'))}</small></button>` : ''}<button data-way="diff">${t('ldiff')}<small>${t('ldiffn')}</small></button></div>
      <div id="lx"><label>${t('cls')}</label><div class="ch" style="margin:4px 0">${['1', '2', '3', '7', '9', '0'].map(c => `<button data-lc="${c}">${c}</button>`).join('')}</div><label>${t('def')}</label><div class="n">${t('ldn')}</div>${ROWS.map(i => `<div data-lr="${i}"><div class="inl"><input data-ld="${i}" autocomplete="off" spellcheck="false" placeholder="${t('dph')}" aria-label="${t('def')}"><input data-lq="${i}" inputmode="numeric" autocomplete="off" aria-label="${t('dq')}"></div><div class="pop d" data-lp="${i}" hidden></div></div>`).join('')}</div>
      <div class="n" id="lsum"></div></div><div class="end"><button data-x>${t('cancel')}</button><button class="pri" id="go"></button></div>`);
    const q = z => d.querySelector(z), o2 = () => ({ ...structuredClone(s), cls: x.cls, df: structuredClone(x.df), qty: s.loose, cnt: 1, loose: '' });
    const jobs = () => x.way == 'same' ? [{ ...structuredClone(s), df: s.df.map(r => [r[0], '']) }] : [{ ...structuredClone(s), loose: '' }, o2()];
    const lack = () => {
      if (!x.way) return t('lpick');
      if (x.way == 'same') return '';
      const o = o2(), g = Math.abs(E.defectGap(o)) + unit(o), m = E.missing(o).map(k => t(k) + (k == 'short' || k == 'more1' ? g : ''));
      if (!m.length) try { E.perDefect(o).forEach(z => sheet(z, z.qty, 'XXXX100000')); } catch (e) { m.push(e.message); }
      return m.length ? t('need') + m.join('、') : '';
    };
    const up = () => {
      d.querySelectorAll('[data-way]').forEach(b => b.classList.toggle('on', b.dataset.way == x.way)); q('#lx').hidden = x.way != 'diff';
      d.querySelectorAll('[data-lc]').forEach(b => b.classList.toggle('on', b.dataset.lc == x.cls));
      const last = x.df.findLastIndex(r => r[0] || r[1]), many = E.defects({ df: x.df }).length > 1;
      ROWS.forEach(i => { q(`[data-lr="${i}"]`).hidden = i > last + 1; q(`[data-lq="${i}"]`).placeholder = many ? t('dq') : lq; });
      const no = lack(), js = no ? [] : jobs(), a = papers({ ...s, loose: '' }), b = js.reduce((n, o) => n + papers(o), 0) - a;
      $('#lsum').className = no ? 'n warn' : 'n good';
      $('#lsum').textContent = no || `${t('lf')} ${s.qty}${unit(s)} × ${s.cnt}：${a}${t('sheets')}　｜　${t('ll')} ${lq}（${x.way == 'same' ? t('lsame') : `${t('cls')} ${x.cls}，${E.defects({ df: x.df }).map(r => nm(r[0])).join('、') || t('lnone')}`}）：${b}${t('sheets')}${many && x.way == 'diff' ? '　' + t('dsplit', b) : ''}`;
      $('#go').disabled = !!no; $('#go').textContent = t('print') + (no ? '' : ` ${a + b}${t('sheets')}`);
    };
    d.querySelectorAll('[data-way]').forEach(b => b.onclick = () => { x.way = b.dataset.way; up(); });
    d.querySelectorAll('[data-lc]').forEach(b => b.onclick = () => { x.cls = b.dataset.lc; up(); });
    ROWS.forEach(i => {
      const I = q(`[data-ld="${i}"]`), Q = q(`[data-lq="${i}"]`), pop = q(`[data-lp="${i}"]`);
      popup(I, pop, defHits, r => { x.df[i][0] = r.c; I.value = nm(r.c).trim(); pop.hidden = true; up(); Q.focus(); }, true);
      I.addEventListener('input', () => { x.df[i][0] = ''; up(); }); // 改字就要重新選，畫面上寫的和印出來的才會一樣
      I.addEventListener('blur', () => { if (!x.df[i][0]) I.value = ''; });
      Q.oninput = () => { x.df[i][1] = Q.value.trim(); up(); };
    });
    $('#go').onclick = () => { if (lack()) return; const l = jobs(); d.close(); go(l); };
    up();
  }
  async function print(jobs, sure) {
    if (!cfg || printing || $('#dlg').open || !filled()) return;
    printing = true;
    try {
      if (!await gate()) return;
      if (!jobs && s.loose && nd()) return askLoose(l => print(l)); // 那個視窗已經寫了張數，不用再問
      if (!jobs && papers(s) > MANY && !sure) return askMany(papers(s), () => print(null, true));
      const date = today(), time = stamp();
      const done = await db.commitPrints((jobs || [structuredClone(s)]).flatMap(E.perDefect).map(o => ({ o: { ...o, inch: P[o.met]?.inch || '' }, src: link ? link.key : '', count: E.labelCount(o), spec: spec(o.met), date, time })));
      cfg = await db.get('cfg');
      await sendToPrinter(done.flatMap(r => E.boxes(r.o).flatMap((q, i) => sheet(r.o, q, r.machine + (r.from + i), date))));
      load({ ...s, remark: link?.sum && s.remark == link.sum ? '' : s.remark /* 算式只屬於這一筆 */, qc: '' /* 品檢也是 */, qty: '', cnt: 1, loose: '', df: blank().df }); toast(t('keep')); $('#qty').focus();
    } catch (e) { toast(why(e)); }
    finally { printing = false; }
    await refresh(); sync();
  }
  function reprint(r) {
    const d = dlg(`<h2>${t('rt')}</h2><div class="n">${t('rn')}</div><div class="ch">${Array.from({ length: r.count }, (_, i) => `<button data-n="${i}">${r.machine}${r.from + i}</button>`).join('')}</div><div class="end"><button data-x>${t('cancel')}</button><button class="pri" id="go"></button></div>`);
    const on = () => [...d.querySelectorAll('[data-n].on')].map(b => +b.dataset.n), up = () => { $('#go').textContent = `${t('again')} ${on().length}${t('sheets')}`; $('#go').disabled = !on().length; };
    if (r.count == 1) d.querySelector('[data-n]').classList.add('on'); up();
    d.querySelectorAll('[data-n]').forEach(b => b.onclick = () => { b.classList.toggle('on'); up(); });
    $('#go').onclick = async () => {
      const ns = on(), qs = E.boxes(r.o); d.close(); if (!await gate()) return;
      try {
        const els = ns.flatMap(i => sheet(r.o, qs[i], r.machine + (r.from + i), r.date));
        await db.enqueue({ type: 'reprint', o: r.o, spec: r.spec, count: ns.length, time: stamp(), note: ns.map(i => r.machine + (r.from + i)).join(' ') });
        await sendToPrinter(els);
      } catch (e) { toast(t('fail') + e.message); }
      await refresh(); sync();
    };
  }

  /* ---------- 印歪微調 ---------- */
  let sel = 'all', step = .5, past = [];
  const TKEYS = ['all', ...Label.tuneKeys];
  function paintTuner() {
    const v = draft[sel] || {}, cut = Label.LAY.some(([, x, y, w, h], i) => { const c = draft[Label.tuneKeys[i]] || {}, a = draft.all || {}, X0 = x + (a.x || 0) + (c.x || 0), Y0 = y + (a.y || 0) + (c.y || 0); return X0 < 0 || Y0 < 0 || X0 + w > 62 || Y0 + h > 102; });
    $('#tuner').innerHTML = `<label>${t('ts')}<select id="tk">${TKEYS.map(k => `<option value="${k}" ${k == sel ? 'selected' : ''}>${k == 'all' ? t('whole2') : k == 'spec' ? t('part') : t(k)}</option>`).join('')}</select></label>
      <div class="pair">${[['l', '←'], ['u', '↑'], ['d', '↓'], ['r', '→']].map(([k, z]) => `<button data-mv="${k}" aria-label="${z}">${z}</button>`).join('')}</div>
      <div class="pair">${[.25, .5, 1, 2].map(n => `<button data-st="${n}" class="${n == step ? 'on' : ''}">${n} mm</button>`).join('')}</div>
      ${sel == 'all' || /^(qr|ver)/.test(sel) ? '' : `<div class="pair"><button data-fz="-.5">A−</button><button data-fz=".5">A＋</button></div>`}
      <div>← → ${v.x || 0}　↑ ↓ ${v.y || 0} mm${v.f ? '　A ' + v.f : ''}</div>${cut ? `<div class="n warn">${t('tcut')}</div>` : ''}
      <div class="pair"><button data-tz="undo" ${past.length ? '' : 'disabled'}>${t('undo')}</button><button data-tz="reset">${t('reset')}</button></div>
      <div class="pair"><button data-tz="test">${t('tprint')}</button></div><div class="pair"><button data-tz="cancel">${t('cancel')}</button><button data-tz="save" class="pri">${t('tsave')}</button></div>`;
    $('#tk').onchange = e => { sel = e.target.value; paintTuner(); };
  }
  function openTuner() { draft = structuredClone(tune); past = []; sel = 'all'; $('#tuner').hidden = false; $('#tune').hidden = true; paintTuner(); live(); }
  function closeTuner() { draft = null; $('#tuner').hidden = true; $('#tune').hidden = false; live(); }
  const change = f => { past.push(structuredClone(draft)); f(); paintTuner(); live(); };
  async function tuner(d) {
    if (d.st) { step = +d.st; paintTuner(); }
    else if (d.mv) change(() => { const c = draft[sel] = { ...draft[sel] }, k = 'lr'.includes(d.mv) ? 'x' : 'y', mx = sel == 'all' ? 5 : 3; c[k] = Math.max(-mx, Math.min(mx, (c[k] || 0) + ('lu'.includes(d.mv) ? -step : step))); });
    else if (d.fz) change(() => { const c = draft[sel] = { ...draft[sel] }; c.f = Math.max(-5, Math.min(5, (c.f || 0) + +d.fz)); });
    else if (d.tz == 'undo') { draft = past.pop(); paintTuner(); live(); }
    else if (d.tz == 'reset') change(() => draft = {});
    else if (d.tz == 'cancel') closeTuner();
    else if (d.tz == 'test') { if (missing().length) return toast(t('tneed')); const [o] = E.perDefect(full(s)); await sendToPrinter([Label.buildLabel(o, { ...opts(o, o.qty, 'TEST'), qr: true }).el]); }
    else if (d.tz == 'save') { const old = tune; tune = draft; await db.set('tune', tune); await db.enqueue({ type: 'tune', time: stamp(), note: JSON.stringify(old) + ' → ' + JSON.stringify(tune) }); closeTuner(); toast(t('tsaved')); await refresh(); sync(); }
  }

  /* ---------- 同步 ---------- */
  async function api(url, opt) {
    const c = new AbortController(), tm = setTimeout(() => c.abort(), 45000);
    try { const r = await (await fetch(url, { ...opt, signal: c.signal })).json(); if (!r.ok) throw new Error(r.error || 'error'); syncAt = Date.now(); await db.set('syncAt', syncAt); return r; } finally { clearTimeout(tm); }
  }
  const fetchLists = async (u, m) => api(`${u}?m=${encodeURIComponent(m)}&d=${encodeURIComponent(cfg?.device || await db.get('device') || '')}&t=${Date.now()}`);
  // 還沒上傳的新色號要留著，不能被雲端清單蓋掉
  async function saveLists(l) {
    const add = (await db.pending()).filter(q => q.type == 'color' && !l.colors.some(c => nrm(c[0]) == nrm(q.k))).map(q => [q.k, '特殊色', 0]);
    if (!l.parts.length) return false; // 讀到空清單就沿用舊的
    const mine = (await db.pending()).filter(q => q.type == 'learn');
    lists = { ...l, colors: [...l.colors, ...add], ...(l.learn && { learn: mine.reduce((a, q) => putLearn(a, q.key, q.met), l.learn) }) }; await db.set('lists', lists); useLists(lists); return true;
  }
  let busy = false, again = false, lastPull = 0;
  async function sync(pull) {
    if (!cfg?.api) return;
    if (busy) { again = pull || again == 'pull' ? 'pull' : 'yes'; return; }
    busy = true; const from = syncAt; pull ||= net == 'off'; // 斷線後要真的連到才算恢復
    try {
      for (let first = true; ; first = false) {
        const items = await db.pending(50);
        if (!items.length && !(first && pull)) break;
        cfg = await db.get('cfg');
        const r = await api(cfg.api, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ machine: cfg.machine, device: cfg.device, dept: cfg.dept, last: cfg.next - 1, items }) });
        const ok = new Set(r.saved || []);
        const cut = pend?.rows && items.some(q => q.src && ok.has(q.id)) ? { ...pend, rows: I.applyQueue(pend.rows, items.filter(q => ok.has(q.id))) } : null;
        await db.ack(r.saved || [], cut); ({ queue, pend } = await db.snapshot());
        if (conflict != !!r.conflict) { conflict = !!r.conflict; await db.set('conflict', conflict); }
        net = 'on'; wait = await db.pendingCount(); status();
        if (items.length && !(r.saved || []).length) break;
      }
      if (pull || Date.now() - lastPull > 6e5) { const r = await fetchLists(cfg.api, cfg.machine); lastPull = Date.now(); if (await saveLists(r.lists) && !$('#form').contains(document.activeElement)) paint(); }
      if (document.visibilityState == 'visible' && !wh()) {
        const r = await api(`${cfg.api}?p=1&t=${Date.now()}`);
        pend = 'pend' in r ? { rows: r.pend, err: r.pendErr || '', more: !!r.more, at: stamp() } : { old: true }; await db.set('pend', pend);
      }
      if (syncAt != from) net = 'on';
    } catch (e) { net = 'off'; console.warn(t('synce'), e.message); }
    finally { busy = false; if (!again) asked = false; }
    await refresh();
    if (again) { const p = again == 'pull'; again = false; sync(p); }
  }
  const RECENT = () => 60;
  async function refresh() { cfg = await db.get('cfg'); ({ queue, pend } = await db.snapshot()); wait = queue.length; rec = await db.recent(RECENT()); paintRecent(); paintPending(); status(); if (cfg) live(); }

  /* ---------- 設定 ---------- */
  // 設定連結：#api=網址&dept=wh。# 後面的字不會送到網站
  const hash = () => new URLSearchParams(location.hash.slice(1));
  const HEAD = { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' } };
  async function register(a, dept) {
    let dev = cfg?.device || await db.get('device'); if (!dev) await db.set('device', dev = crypto.randomUUID()); // 先記住再問，重問才會拿到同一個
    const r = await api(a, { ...HEAD, body: JSON.stringify({ register: true, device: dev, dept }) });
    if (!r.machine) throw new Error('old');
    return r.machine;
  }
  function setupDialog() {
    const c = cfg || {}, h = hash(), u = h.get('api') || new URLSearchParams(location.search).get('api') || c.api || '';
    let got = null, given = '' /* 自動分配到的機台號，沒人用過，可以從 1 開始 */, dept = ['slit', 'wh'].includes(h.get('dept')) ? h.get('dept') : c.dept || 'slit';
    const d = dlg(`<h2>${t('cfgt')}</h2><label>${t('api')}<input id="ca" value="${esc(u)}"></label><label>${t('mcode')}<input id="cm" maxlength="4" value="${esc(c.machine)}"></label><button id="cg" style="margin-top:8px">${t('get')}</button><div class="n" id="ci"></div><div id="cw"></div><label>${t('nextn')}<input id="cn2" inputmode="numeric" value="${cfg ? cfg.next : ''}"></label><div class="n warn" id="ce"></div>${cfg?.api ? `<label>${t('links')}</label><div class="n" style="margin:0 0 4px">${t('linkn')}</div><div class="pair">${['slit', 'wh'].map(k => `<button data-link="${k}">${t(k)}</button>`).join('')}</div><input id="lk" readonly hidden>` : ''}${cfg ? `<button id="pb" style="margin-top:10px">${t('papert')}</button> <button id="cx" style="margin-top:10px">${t('exp')}</button>` : `<label>${t('imp')}<input type="file" id="cf" accept=".json"></label>`}<div id="cl"></div><div class="end">${cfg ? `<button data-x>${t('cancel')}</button>` : ''}<button class="pri" id="cs">${t('start')}</button></div>`);
    if (!cfg) d.oncancel = e => e.preventDefault();
    const err = m => { $('#ce').textContent = m; }, M = () => $('#cm').value.trim().toUpperCase();
    // 桌面圖示開的視窗沒有網址列，設定連結可以直接貼在這一格
    const unlink = () => { const m = $('#ca').value.match(/[#?&]api=([^&\s]+)(?:&dept=(slit|wh))?/); if (m) { $('#ca').value = decodeURIComponent(m[1]); if (m[2]) dept = m[2]; } };
    // 用過的機台號。舊版 Google 端程式沒有給，就跟以前一樣不列、不擋
    let take = ''; // 按了「由這台接手」的機台號
    const dept1 = x => ({ 整理課: t('slit'), 倉庫: t('wh') }[x] || x), at1 = x => x.slice(0, 10) == stamp().slice(0, 10) ? t('tod') + ' ' + x.slice(11, 16) : x.slice(5, 16);
    const list = l => { if (d.contains($('#cl')) && l?.length) $('#cl').innerHTML = `<label>${t('mlist')}</label><table class="ml"><tr>${t('mh').split('|').map(x => `<th>${x}</th>`).join('')}</tr>${l.map(m => `<tr class="${m[4] == 1 ? 'on' : ''}"><td>${esc(m[0])}${m[4] == 1 ? `<small>${t('mine')}</small>` : ''}</td><td>${esc(dept1(m[3]))}</td><td>${esc(m[1])}</td><td>${esc(at1(m[2]))}</td></tr>`).join('')}</table>`; };
    const other = () => !got?.offline && got?.m == M() && got.machines?.find(m => m[0].toUpperCase() == M() && m[4] == 2);
    const askOwner = () => {
      const o = other(), w = $('#cw'); $('#cn2').parentElement.hidden = !!o;
      if (!o) return w.replaceChildren();
      w.innerHTML = `<div class="hint"><b>${esc(t('mused', o[0], [dept1(o[3]), o[0] + o[1], at1(o[2])].filter(Boolean).join('，')))}</b><div class="pair"><button data-own="new">${t('mnew')}<small>${t('mnewn')}</small></button><button data-own="take" class="${take == M() ? 'on' : ''}">${t('mtake')}<small>${t('mtaken')}</small></button></div>${take == M() ? `<label>${esc(t('mlast', o[0]))}<input id="ct" autocomplete="off" placeholder="${esc(o[0] + (o[1] || 1))}"></label><div class="n">${t('mlastn')}</div>` : ''}</div>`;
      w.querySelector('[data-own=new]').onclick = () => { take = ''; $('#cm').value = ''; read(); };
      w.querySelector('[data-own=take]').onclick = () => { take = M(); err(''); askOwner(); $('#ct').focus(); };
    };
    $('#cm').addEventListener('input', () => { take = ''; err(''); askOwner(); });
    if (cfg?.api) fetchLists(cfg.api, cfg.machine).then(r => list(r.machines), () => {}); // 連不上就不列
    const read = async () => {
      unlink(); err(''); if (M() && !/^[A-Z]{1,4}$/.test(M())) return err(t('badm'));
      const a = $('#ca').value.trim(); if (!a) return err(t('badapi')); $('#cg').disabled = true;
      try {
        if (!M()) { $('#cm').value = given = await register(a, dept); $('#cn2').value = ''; } const r = await fetchLists(a, M()); if (!r.lists.parts.length) throw 0; got = { a, m: M(), ...r }; list(r.machines); askOwner(); $('#ci').textContent = t('got', r.lists.parts.length, r.lists.colors.filter(x => x[1] != '一般色').length, r.last ? M() + r.last : t('nolast')); if (given == M() && !$('#cn2').value) $('#cn2').value = Math.max(r.last, cfg?.machine == M() ? cfg.next - 1 : 0) + 1; return true; }
      catch (e) { got = null; err(t(e.message == 'old' ? 'pold' : 'badapi')); } finally { $('#cg').disabled = false; }
    };
    d.querySelectorAll('[data-link]').forEach(b => b.onclick = async () => {
      const l = $('#lk'); l.value = `${location.origin}${location.pathname}#api=${encodeURIComponent(cfg.api)}&dept=${b.dataset.link}`; l.hidden = false; l.select();
      try { await navigator.clipboard.writeText(l.value); toast(t('copied')); } catch { /* 不能自動複製時，網址已選好，按 Ctrl+C */ }
    });
    $('#ca').onchange = unlink; $('#cg').onclick = read; if ($('#pb')) $('#pb').onclick = () => paperDialog();
    if ($('#cf')) $('#cf').onchange = async e => {
      try { const p = await db.importAll(JSON.parse(await e.target.files[0].text())); lists = await db.get('lists'); tune = await db.get('tune') || {}; useLists(lists); got = { a: p?.api || '', m: p?.machine || '', last: p ? p.next - 1 : 0, offline: true }; $('#ca').value = got.a; $('#cm').value = got.m; $('#ci').textContent = t('got', lists.parts.length, KS.length, p ? p.machine + (p.next - 1) : t('nolast')); err(''); }
      catch { err(t('badimp')); }
    };
    if ($('#cx')) $('#cx').onclick = async () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(await db.exportAll())], { type: 'application/json' })); a.download = `label-print-${cfg.machine}-${today().replace(/\//g, '')}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
    $('#cs').onclick = async () => {
      if (!got || got.m != M() || (!got.offline && got.a != $('#ca').value.trim())) { if (!(got?.offline && got.m == M()) && !await read()) return; }
      const o = other();
      if (o) {
        if (take != M()) return err(t('mpick'));
        const v = $('#ct').value.trim().toUpperCase().replace(/\s/g, ''), z = v.startsWith(M()) ? v.slice(M().length) : v;
        if (!isInt(z)) return err(t('mlb', M() + (o[1] || 1)));
        if (+z < o[1]) return err(t('mlow', M() + o[1]));
        $('#cn2').value = +z + 1;
      }
      const n = $('#cn2').value.trim(), low = Math.max(got.last || 0, cfg && cfg.machine == M() ? cfg.next - 1 : 0);
      if (!isInt(n) || +n <= low) return err(t('badn', low));
      if ((M() + n).length > 10) return err(t('long'));
      try { cfg = await db.setup({ api: $('#ca').value.trim(), machine: M(), next: +n, dept, device: cfg?.device || await db.get('device') }); } catch { return err(t('badn', low)); }
      conflict = false; await db.set('conflict', false);
      if (got.lists) await saveLists(got.lists);
      if (cfg.api) api(cfg.api, { ...HEAD, body: JSON.stringify({ machine: cfg.machine, device: cfg.device, dept: cfg.dept, last: cfg.next - 1, items: [], claim: true }) }).then(() => sync(), () => sync());
      history.replaceState(null, '', location.pathname + (APP ? '?app=1' : '')); d.close(); load(blank()); $('#part').focus();
    };
    if (h.get('api') && !c.machine) read(); // 從設定連結來的，自動要機台號
  }

  /* ---------- 怎麼用 ---------- */
  function openHelp() {
    const h = Help.html(wh() ? 'wh' : 'slit', lang), d = dlg(`${h}<div class="end stick"><button data-a4 ${APP ? 'hidden' : ''}>${t('a4')}</button><button class="pri" data-x>${t('close')}</button></div>`);
    d.scrollTop = 0; d.querySelector('[data-x]').focus({ preventScroll: true });
    d.querySelector('[data-a4]').onclick = async () => {
      if (printing) return;
      printing = true;
      try {
        d.close(); $('#page').textContent = '@page{size:A4;margin:11mm}'; // 印標籤時會自己換回標籤紙
        const box = $('#sheets'); box.innerHTML = h; await Promise.all([...box.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
        window.print();
      } finally { printing = false; }
    };
  }

  /* ---------- 事件 ---------- */
  const FOC = { loose: '#loose', head: '#d0', spec: '#part', color: '#colors button', len: '#lens button', cls: '#clss button', qty: '#qty', remark: '#remark', tape: '#part', inch: '#part', glue: '#part', ...Object.fromEntries(ROWS.flatMap(i => [['def' + i, '#d' + i], ['dq' + i, `[data-q2="${i}"]`]])) };
  document.addEventListener('click', async e => {
    const b = e.target.closest('button,#side .c'); if (!b || b.closest('dialog') || printing) return; // 列印完成前不換資料
    const d = b.dataset;
    if (b.closest('#tuner')) return tuner(d);
    if (d.tab) { tab = d.tab; paintPending(); paintRecent(); await db.set('tab', tab); if (tab == 'pend') sync(); }
    else if (d.kind) { kind = d.kind; paintPending(); $('#rec').scrollTop = 0; }
    else if (d.p) fromIntake(d.p);
    else if (d.dn) askDone(d.dn);
    else if (d.sk) { await db.enqueue({ type: d.un ? 'unskip' : 'skip', src: d.sk, time: stamp() }); if (d.un) skipped.delete(d.sk); else { skipped.add(d.sk); if (link?.key == d.sk) load(blank()); } await refresh(); sync(); }
    else if (d.sg) pick(d.sg);
    else if (d.fk) { if (flt[d.fk] == d.fv) delete flt[d.fk]; else flt[d.fk] = d.fv; paintFilter(); }
    else if ('fr' in d) { s.met = ''; $('#part').value = ''; paint(); }
    else if (d.nk) addColor(d.nk);
    else if ('ul' in d) { link = null; s.qc = ''; paint(); }
    else if (d.l) { lang = +d.l; await db.set('lang', lang); paint(); }
    else if (d.color) { s.color = d.color; if (d.color != 'D000') { s.k = ''; $('#k').value = ''; } setLen(); paint(); (d.color == 'D000' ? $('#k') : $('#qty')).focus(); }
    else if (d.len) { const [a, u] = d.len.split(','); s.len = a; s.un = +u; $('#lo').hidden = true; paint(); $('#qty').focus(); }
    else if ('lo' in d) { $('#lo').hidden = false; $('#lv').value = s.len; $('#lu').value = s.un || 1; s.un = +$('#lu').value; paint(); $('#lv').focus(); $('#lv').select(); }
    else if (d.cls) { s.cls = d.cls; paint(); $('#qty').focus(); }
    else if (d.rec) { load({ ...rec[d.rec].o, qc: '' }); $('#qty').focus(); }
    else if (d.re) reprint(rec[d.re]);
    else if (d.rm) { const [i, j] = d.rm.split(','), a = codesOf(i); a.splice(j, 1); s.df[i][0] = a.join('|'); paint(); $('#d' + i).focus(); }
    else if (d.f && !$('#tuner').hidden) { sel = d.k in { ...Object.fromEntries(TKEYS.map(k => [k, 1])) } ? d.k : 'all'; paintTuner(); }
    else if (FOC[d.f]) { if (/^d[eq]\w*\d$|head/.test(d.f)) $('#more').open = true; $(FOC[d.f]).focus(); }
  });
  $('#form').addEventListener('focusin', e => { const f = e.target.closest('[data-c]'); at = e.target.id == 'loose' ? 'loose' : f ? f.dataset.c : ''; mark(); });
  const bind = (i, k) => i.oninput = () => { s[k] = i.value.trim(); live(); };
  bind($('#loose'), 'loose');
  // 外銷改了數量，自動帶的算式就不對了，要拿掉
  $('#qty').oninput = () => { s.qty = $('#qty').value.trim(); if (link?.sum && s.remark == link.sum && s.qty != link.left) $('#remark').value = s.remark = ''; live(); }; bind($('#remark'), 'remark');
  $('#lv').oninput = () => { const v = $('#lv').value.replace(',', '.').trim(); s.len = /^\d+(\.\d+)?$/.test(v) ? v : ''; live(); };
  $('#lv').onchange = paint; $('#lu').onchange = () => { s.un = +$('#lu').value; paint(); };
  const setN = (n, keep) => { s.cnt = Math.max(1, Math.min(200, n || 1)); if (!keep) $('#cnt').value = s.cnt; live(); };
  $('#m1').onclick = () => setN(s.cnt - 1); $('#p1').onclick = () => setN(s.cnt + 1);
  $('#cnt').onfocus = () => $('#cnt').select(); $('#cnt').oninput = () => setN(parseInt($('#cnt').value), true); $('#cnt').onchange = () => setN(s.cnt);
  // Enter 只移到下一格，不會直接印出去
  const enter = (a, b) => $(a).onkeydown = e => { if (e.key == 'Enter') { e.preventDefault(); $(b).focus(); } };
  enter('#qty', '#cnt'); enter('#cnt', '#loose'); enter('#loose', '#print');
  $('#print').onclick = () => print(); $('#clear').onclick = () => { flt = {}; load(blank()); $('#part').focus(); };
  $('#tune').onclick = () => { if (cfg) openTuner(); }; $('#sync').onclick = () => { if (cfg?.api) { asked = true; status(); sync(true); } }; $('#cfgb').onclick = () => setupDialog(); $('#helpb').onclick = () => { if (cfg && !printing) openHelp(); };
  document.addEventListener('keydown', e => { if (e.key == 'F9') { e.preventDefault(); if (!e.repeat) print(); } });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState == 'visible' && cfg) sync(); }); // 切回來就更新，剛入庫的才看得到
  window.addEventListener('focus', () => { if (cfg) refresh(); }); window.addEventListener('online', () => sync()); window.addEventListener('offline', () => { net = 'off'; status(); });
  window.addEventListener('hashchange', () => { if (hash().get('api') && !$('#dlg').open && !printing) setupDialog(); });
  setInterval(() => sync(), 60000); setInterval(status, 10000);

  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.();
  if (!cfg || !lists) { paint(); setupDialog(); } else { rec = await db.recent(RECENT()); queue = await db.pending(); wait = queue.length; load(blank()); $('#part').focus(); sync(true); if (hash().get('api')) setupDialog(); }
  document.body.dataset.ready = '1';
})();
