// linux/paper.sh：用假的 CUPS 指令試，不碰真的印表機
const test = require('node:test'), A = require('node:assert'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const SH = path.join(__dirname, '../linux/paper.sh').replace(/\\/g, '/');
const bash = process.platform == 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash';
const PPD = ['*PPD-Adobe: "4.3"', '*OpenUI *PageSize/Media Size: PickOne', '*DefaultPageSize: w288h432', '*PageSize w288h432/4.00x6.00": "<</PageSize[288 432]/ImagingBBox null/X 1>>setpagedevice"', '*PageSize w288h288/4 x 4: "<</PageSize[288 288]/ImagingBBox null/X 1>>setpagedevice"', '*CloseUI: *PageSize', '*OpenUI *PageRegion: PickOne', '*DefaultPageRegion: w288h432', '*PageRegion w288h432/4 x 6: "<</PageRegion[288 432]>>setpagedevice"', '*CloseUI: *PageRegion', '*DefaultImageableArea: w288h432', '*ImageableArea w288h432/4 x 6: "0 0 288 432"', '*DefaultPaperDimension: w288h432', '*PaperDimension w288h432/4 x 6: "288 432"', '*cupsFilter: "application/vnd.cups-raster 50 rastertolabel"', ''].join('\r\n');
function run({ ppd = PPD, printers = 'HP_Office\nMAYINTEMTSC', args = [], bad = false } = {}) {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'paper-')).replace(/\\/g, '/'), f = d + '/ppd/MAYINTEMTSC.ppd';
  ['bin', 'ppd', 'home'].forEach(x => fs.mkdirSync(d + '/' + x)); if (ppd) fs.writeFileSync(f, ppd);
  const cmd = (n, s) => fs.writeFileSync(`${d}/bin/${n}`, '#!/bin/sh\n' + s + '\n', { mode: 0o755 });
  cmd('sudo', 'exec "$@"'); cmd('lpstat', `printf '%s\\n' '${printers}'`);
  cmd('lpadmin', `echo "lpadmin $*" >> "$LOG"; [ "$3" = -P ] && cp "$4" "$PPD_DIR/$2.ppd"; exit 0`);
  cmd('lpoptions', `echo "lpoptions $*" >> "$LOG"; case "$*" in *-l) ${bad ? 'echo "PageSize/Media Size: *w288h432"' : `echo "PageSize/Media Size: w288h432 *$(sed -n 's/^\\*DefaultPageSize: //p' "$PPD_DIR/$2.ppd")"`};; esac`);
  const go = () => spawnSync(bash, ['-c', 'export PATH="$(cd "$D/bin" && pwd):$PATH"; bash "$S" "$@" < /dev/null', 'x', ...args], { encoding: 'utf8', env: { ...process.env, D: d, S: SH, LOG: d + '/log', HOME: d + '/home', PPD_DIR: d + '/ppd' } });
  return { go, r: go(), read: () => fs.readFileSync(f, 'utf8'), log: () => fs.existsSync(d + '/log') ? fs.readFileSync(d + '/log', 'utf8') : '', baks: () => fs.readdirSync(d + '/home') };
}
test('加上 102x62 並設成預設，其他不變；重跑不會重複', () => {
  const x = run(); A.equal(x.r.status, 0, x.r.stderr); const s = x.read();
  A.match(s, /^\*PageSize w289h176\/TEM 102x62mm: "<<\/PageSize\[289\.13 175\.75\]\/ImagingBBox null.*setpagedevice"$/m); A.match(s, /^\*PageRegion w289h176\/TEM 102x62mm: "<<\/PageRegion\[289\.13 175\.75\]>>setpagedevice"$/m);
  A.match(s, /^\*ImageableArea w289h176\/.*"0 0 289\.13 175\.75"$/m); A.match(s, /^\*PaperDimension w289h176\/.*"289\.13 175\.75"$/m); A.equal(s.match(/^\*Default\w+: w289h176$/mg).length, 4);
  PPD.split('\r\n').filter(l => l && !l.startsWith('*Default')).forEach(l => A.ok(s.split('\n').includes(l), l));
  A.match(x.log(), /lpoptions -p MAYINTEMTSC -o PageSize=w289h176 -o number-up=1/); A.equal(x.baks().length, 1);
  A.equal(x.go().status, 0); A.equal(x.read(), s);
});
test('不確定哪一台、沒有設定檔、沒有紙張清單：都不改', () => {
  for (const o of [{ printers: 'TSC_A\nTSC_B' }, { printers: 'HP' }, { ppd: '' }, { ppd: '*PPD-Adobe: "4.3"\n' }, { args: ['a;b'] }]) { const x = run(o); A.notEqual(x.r.status, 0); A.doesNotMatch(x.log(), /lpadmin/); }
});
test('裝不進去就放回原設定', () => { const x = run({ bad: true }); A.notEqual(x.r.status, 0); A.match(x.r.stderr, /已放回原設定/); A.equal(x.read(), PPD); });
