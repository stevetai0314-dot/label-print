#!/usr/bin/env bash
# 拿掉以前 paper.sh 加的紙張「TEM 102x62mm」，放回當時備份的原設定。自己建的 TEM 不會動到。
# 用法：wget -qO- https://stevetai0314-dot.github.io/label-print/linux/undo.sh | bash -s 印表機名稱
set -eu
say() { printf '%s\n' "$*"; }
stop() { say "✗ $*" >&2; exit 1; }
P="${1:-}"
case "$P" in ''|*[!A-Za-z0-9._-]*) stop "最後面要加 -s 印表機名稱 / Hãy thêm -s và tên máy in" ;; esac
BAK=""; for f in "$HOME/ppd-$P-"[0-9]*.ppd; do [ -f "$f" ] && { BAK="$f"; break; }; done # 最早的那份才是原來的
[ -n "$BAK" ] || stop "找不到備份，沒有改任何東西 / Không thấy bản sao lưu, chưa thay đổi gì"
! grep -q '^\*PageSize w289h176/TEM 102x62mm' "$BAK" || stop "備份不是原來的設定，沒有改任何東西 / Bản sao lưu không phải bản gốc, chưa thay đổi gì"
say "要輸入這台電腦的密碼 / Cần mật khẩu máy tính"
sudo lpadmin -p "$P" -P "$BAK" || stop "沒有成功 / Không thành công"
lpoptions -p "$P" -r PageSize >/dev/null || true
if LC_ALL=C lpoptions -p "$P" -l | grep -q '^PageSize.*w289h176'; then stop "還在，沒有拿掉 / Vẫn còn, chưa gỡ được"; fi
say "✓ 已拿掉 TEM 102x62mm，自己建的 TEM 還在 / Đã gỡ TEM 102x62mm, khổ TEM tự tạo vẫn còn"
