// 用假的 Chrome 和 CUPS 跑一次 Linux 安裝檔（Windows 用 Git Bash）
const test = require('node:test'), A = require('node:assert/strict'), fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const BASH = process.platform == 'win32' ? ['C:/Program Files/Git/bin/bash.exe', path.join(os.homedir(), 'AppData/Local/Programs/Git/bin/bash.exe')].find(fs.existsSync) : 'bash';
const SH = path.join(__dirname, '../linux/install.sh').replace(/\\/g, '/');
function run(input, sizes) {
  const h = fs.mkdtempSync(path.join(os.tmpdir(), 'lp-')).replace(/\\/g, '/'), w = (f, s) => fs.writeFileSync(`${h}/bin/${f}`, '#!/usr/bin/env bash\n' + s + '\n', { mode: 0o755 });
  fs.mkdirSync(h + '/bin'); fs.mkdirSync(h + '/Desktop');
  w('google-chrome-stable', 'printf "%s\\n" "$@" > "$LOGS/chrome"'); w('lpstat', 'printf "Office\\nArgox_iX4\\n"');
  w('lpoptions', `echo "$*" >> "$LOGS/lp"; case "$*" in *-l) echo "PageSize/Media Size: ${sizes}";; esac`); w('xdg-user-dir', 'echo "$HOME/Desktop"'); w('gio', 'true');
  const env = { ...process.env, LOGS: h }, go = (c, i) => spawnSync(BASH, ['-c', `export HOME="$(cd "$LOGS" && pwd)" PATH="$(cd "$LOGS" && pwd)/bin:/usr/bin:/bin"; ${c}`], { env, input: i, encoding: 'utf8' });
  const r = go(`bash "${SH}"`, input), read = f => fs.existsSync(`${h}/${f}`) ? fs.readFileSync(`${h}/${f}`, 'utf8') : '';
  return { r, read, go, end: () => fs.rmSync(h, { recursive: true, force: true }) };
}
test('Linux 安裝：選標籤機、設紙張、桌面圖示直接列印', () => {
  const T = run('x\n9\n2\n', 'w288h180 *A4 Custom.WIDTHxHEIGHT');
  try {
    A.equal(T.r.status, 0, T.r.stderr); A.match(T.read('lp'), /^-d Argox_iX4$/m); A.match(T.read('lp'), /^-p Argox_iX4 -o PageSize=Custom\.102x62mm -o media=Custom\.102x62mm$/m);
    A.match(T.read('Desktop/label-print.desktop'), /Exec="[^"]+\/\.local\/bin\/label-print"/);
    const s = T.go('"$HOME/.local/bin/label-print"'); A.equal(s.status, 0, s.stderr); const a = T.read('chrome').trim().split('\n');
    A.ok(a.includes('--kiosk-printing')); A.ok(a.some(x => /^--user-data-dir=.*label-print-data$/.test(x))); A.ok(a.includes('--app=https://stevetai0314-dot.github.io/label-print/?app=1'));
  } finally { T.end(); }
});
test('Linux 安裝：驅動不能自訂紙張時要說；沒選就不裝', () => {
  let T = run('2\n', '*A4 Letter'); try { A.equal(T.r.status, 0, T.r.stderr); A.match(T.r.stdout, /不能自動設紙張/); A.doesNotMatch(T.read('lp'), /Custom/); } finally { T.end(); }
  T = run('', 'A4'); try { A.notEqual(T.r.status, 0); A.equal(T.read('Desktop/label-print.desktop'), ''); } finally { T.end(); }
});
test('安裝檔不能有 Windows 換行', () => A.ok(!fs.readFileSync(SH, 'utf8').includes('\r')));
