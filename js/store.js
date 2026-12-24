// 電腦裡的資料：設定、清單、列印紀錄、待上傳。用 IndexedDB，兩個視窗同時印也不會拿到同一號。
(function (root) {
  const NAME = 'label-print', KEEP = 3000;
  const req = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  const done = tx => new Promise((ok, no) => { tx.oncomplete = () => ok(); tx.onabort = tx.onerror = () => no(tx.error || new Error('aborted')); });

  const now = () => performance.timeOrigin + performance.now();

  async function openStore() {
    const o = indexedDB.open(NAME, 1);
    o.onupgradeneeded = () => {
      const d = o.result;
      d.createObjectStore('kv');
      d.createObjectStore('queue', { keyPath: 'id' });
      d.createObjectStore('rec', { keyPath: 'seq', autoIncrement: true });
    };
    const db = await req(o);
    db.onversionchange = () => db.close();

    const get = k => req(db.transaction('kv').objectStore('kv').get(k));
    async function set(k, v) { const tx = db.transaction('kv', 'readwrite'); tx.objectStore('kv').put(v, k); await done(tx); }

    // 扣號碼、存紀錄、排入待上傳：一起成功或一起失敗。items＝改標籤清單裡要一起拿掉的那幾筆
    async function commitPrints(recs, items) {
      const tx = db.transaction(['kv', 'queue', 'rec'], 'readwrite', { durability: 'strict' }), fin = done(tx);
      fin.catch(() => {});
      const stop = m => { tx.abort(); throw new Error(m); };
      const kv = tx.objectStore('kv'), cfg = await req(kv.get('cfg'));
      if (!cfg || !cfg.machine || !(cfg.next > 0)) stop('no-setup');
      let next = cfg.next, seq = 0;
      if ((cfg.machine + (next + recs.reduce((a, r) => a + r.count, 0) - 1)).length > 10) stop('code-too-long');
      if (items) {
        // 另一個視窗改過或印過，就不能照舊的內容印
        const l = await req(kv.get('relabel')) || [], cur = new Map(l.map(x => [x.id, JSON.stringify(x)]));
        if (items.some(x => cur.get(x.id) != JSON.stringify(x))) stop('list-changed');
        kv.put(l.filter(x => !items.some(y => y.id == x.id)), 'relabel');
      }
      const rs = tx.objectStore('rec'), out = [];
      for (const rec of recs) {
        const r = { ...rec, type: 'print', machine: cfg.machine, dept: cfg.dept, from: next, id: 'P-' + cfg.machine + next, device: cfg.device, at: now() + out.length / 1000 };
        next += rec.count;
        tx.objectStore('queue').put(r);
        seq = await req(rs.add(r));
        out.push(r);
      }
      kv.put({ ...cfg, next }, 'cfg');
      if (items) kv.put(out, 'lastBatch');
      if (seq > KEEP) rs.delete(IDBKeyRange.upperBound(seq - KEEP));
      await fin;
      return out;
    }
    const commitPrint = async rec => (await commitPrints([rec]))[0];
    // 改標籤清單：{ id, o: 標籤內容, loc: 位置, src: 哪裡來的, time }。讀和寫在同一次交易，兩個視窗不會互相蓋掉
    async function editList(f) {
      const tx = db.transaction('kv', 'readwrite'), fin = done(tx), kv = tx.objectStore('kv');
      fin.catch(() => {});
      const l = f(await req(kv.get('relabel')) || []);
      if (!l) { tx.abort(); throw new Error('list-changed'); }
      kv.put(l, 'relabel'); await fin;
      return l;
    }
    async function enqueue(item) {
      const cfg = await get('cfg') || {};
      const r = { machine: cfg.machine, device: cfg.device, dept: cfg.dept, ...item, id: item.type + '-' + crypto.randomUUID(), at: now() };
      const tx = db.transaction('queue', 'readwrite'); tx.objectStore('queue').put(r); await done(tx);
      return r;
    }
    // 照發生的先後上傳，「不用印」和「復原」才不會顛倒
    const pending = async n => (await req(db.transaction('queue').objectStore('queue').getAll())).sort((a, b) => (a.at || 0) - (b.at || 0)).slice(0, n);
    const pendingCount = () => req(db.transaction('queue').objectStore('queue').count());
    // 上傳好的從待上傳拿掉，同時把扣過的待印清單存起來。分兩次做的話，中間會扣兩次
    async function ack(ids, pend) {
      const tx = db.transaction(['queue', 'kv'], 'readwrite');
      ids.forEach(i => tx.objectStore('queue').delete(i));
      if (pend) tx.objectStore('kv').put(pend, 'pend');
      await done(tx);
    }
    // 待上傳和待印清單要在同一個時間點讀
    async function snapshot() {
      const tx = db.transaction(['queue', 'kv']), a = req(tx.objectStore('queue').getAll()), b = req(tx.objectStore('kv').get('pend'));
      return { queue: (await a).sort((x, y) => (x.at || 0) - (y.at || 0)), pend: await b || null };
    }
    async function recent(n) {
      const out = [], c = db.transaction('rec').objectStore('rec').openCursor(null, 'prev');
      return new Promise((ok, no) => {
        c.onerror = () => no(c.error);
        c.onsuccess = () => { const k = c.result; if (k && out.length < n) { out.push(k.value); k.continue(); } else ok(out); };
      });
    }
    // 號碼只能往前，不能退回已用過的
    async function setup({ api, machine, next, device, dept }) {
      const tx = db.transaction('kv', 'readwrite'), fin = done(tx), kv = tx.objectStore('kv');
      fin.catch(() => {});
      const old = await req(kv.get('cfg'));
      if (old && old.machine == machine && next < old.next) { tx.abort(); throw new Error('number-back'); }
      const cfg = { api, machine, next, device: device || (old && old.device) || crypto.randomUUID(), dept: dept || (old && old.dept) || 'slit' };
      kv.put(cfg, 'cfg'); await fin;
      return cfg;
    }
    async function exportAll() {
      const kv = {};
      for (const k of ['cfg', 'lists', 'tune', 'relabel']) kv[k] = await get(k);
      return { app: NAME, at: new Date().toISOString(), kv, queue: await pending(), rec: (await recent(KEEP)).reverse() };
    }
    async function importAll(b) {
      if (!b || b.app != NAME || !b.kv || !b.kv.lists || !Array.isArray(b.queue) || !Array.isArray(b.rec)) throw new Error('bad-backup');
      if (await get('cfg')) throw new Error('already-setup'); // 使用中的電腦不可以被舊備份蓋掉
      const tx = db.transaction(['kv', 'queue', 'rec'], 'readwrite');
      for (const k of ['lists', 'tune', 'relabel']) if (b.kv[k]) tx.objectStore('kv').put(b.kv[k], k);
      b.queue.forEach(q => tx.objectStore('queue').put(q));
      b.rec.forEach(({ seq, ...r }) => tx.objectStore('rec').add(r));
      await done(tx);
      return b.kv.cfg || null; // 交給設定畫面，請人核對最後一張標籤
    }
    return { get, set, commitPrint, commitPrints, editList, enqueue, pending, pendingCount, ack, snapshot, recent, setup, exportAll, importAll };
  }
  root.openStore = openStore;
})(self);
