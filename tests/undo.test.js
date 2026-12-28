// linux/undo.sh：用假的 CUPS 指令試
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const SH = path.join(__dirname, '../linux/undo.sh').replace(/\\/g, '/'), bash = process.platform == 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const OLD = '*DefaultPageSize: w288h432\n*PageSize w288h432/4 x 6: "a"\n', NEW = OLD + '*PageSize w289h176/TEM 102x62mm: "b"\n';
function run(baks, args = ['MAYINTEMTSC']) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'undo-')).replace(/\\/g, '/'); ['bin', 'home'].forEach(x => fs.mkdirSync(d + '/' + x)); fs.writeFileSync(d + '/ppd', NEW);
  Object.entries(baks).forEach(([k, v]) => fs.writeFileSync(`${d}/home/ppd-MAYINTEMTSC-${k}.ppd`, v));
  const cmd = (n, s) => fs.writeFileSync(`${d}/bin/${n}`, '#!/bin/sh\n' + s + '\n', { mode: 0o755 });
  cmd('sudo', 'exec "$@"'); cmd('lpadmin', 'cp "$4" "$D/ppd"'); cmd('lpoptions', 'echo "$*" >> "$D/log"; case "$*" in *-l) echo "PageSize/Media: $(sed -n "s/^\\*PageSize \\([^\\/]*\\).*/\\1/p" "$D/ppd" | tr "\\n" " ")";; esac');
  const r = spawnSync(bash, ['-c', 'export PATH="$(cd "$D/bin" && pwd):$PATH"; bash -s "$@" < "$S"', 'x', ...args], { encoding: 'utf8', env: { ...process.env, D: d, S: SH, HOME: d + '/home' } });
  return { r, ppd: fs.readFileSync(d + '/ppd', 'utf8'), log: fs.existsSync(d + '/log') ? fs.readFileSync(d + '/log', 'utf8') : '' };
}
test('放回最早的備份', () => { const x = run({ '20261228-150000': OLD, '20261228-151000': NEW }); A.equal(x.r.status, 0, x.r.stderr); A.equal(x.ppd, OLD); A.match(x.log, /-r PageSize/); });
test('沒備份、備份不對、沒寫名稱：不改', () => { for (const x of [run({}), run({ '20261228-150000': NEW }), run({ '20261228-150000': OLD }, [])]) { A.notEqual(x.r.status, 0); A.equal(x.ppd, NEW); } });
