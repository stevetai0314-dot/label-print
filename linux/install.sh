#!/usr/bin/env bash
# 標籤列印桌面圖示：專用 Chrome，按列印直接送標籤機，不跳視窗。
# 不用 sudo。重跑一次就是重新選標籤機，不會動到已經存的資料。
set -eu
URL="${LABEL_URL:-https://stevetai0314-dot.github.io/label-print/?app=1}"
DATA="$HOME/label-print-data"          # 專用 Chrome 的資料，裡面有還沒上傳的紀錄，不要刪
RUN="$HOME/.local/bin/label-print"
APPS="$HOME/.local/share/applications"
ICON="$HOME/.local/share/icons/label-print.svg"
SIZE="102x62mm"
say() { printf '%s\n' "$*"; }
stop() { say "✗ $*" >&2; exit 1; }

CHROME=""
for c in google-chrome-stable google-chrome chromium chromium-browser; do
  if command -v "$c" >/dev/null 2>&1; then CHROME=$(command -v "$c"); break; fi
done
[ -n "$CHROME" ] || stop "找不到 Chrome / Không tìm thấy Chrome"
command -v lpstat >/dev/null 2>&1 && command -v lpoptions >/dev/null 2>&1 || stop "找不到 CUPS 列印指令 / Không tìm thấy CUPS (cups-client)"

PRINTERS=()
while IFS= read -r l; do [ -n "$l" ] && PRINTERS+=("$l"); done < <(LC_ALL=C lpstat -e 2>/dev/null || true)
[ "${#PRINTERS[@]}" -gt 0 ] || stop "這台電腦還沒加印表機 / Máy này chưa cài máy in"
say "選標籤機 / Chọn máy in tem:"
i=1; for p in "${PRINTERS[@]}"; do say "  $i) $p"; i=$((i + 1)); done
while :; do
  printf '號碼 / Số: '; IFS= read -r n || stop "沒有選 / Chưa chọn"
  case "$n" in ''|*[!0-9]*) continue ;; esac
  n=$((10#$n)); if [ "$n" -ge 1 ] && [ "$n" -le "${#PRINTERS[@]}" ]; then break; fi
done
P="${PRINTERS[$((n - 1))]}"

# 只改這個使用者的設定，不動整台電腦
lpoptions -d "$P" >/dev/null || stop "不能設成預設印表機 / Không đặt được máy in mặc định"
say "✓ 預設印表機 / Máy in mặc định: $P"
OPTS=$(LC_ALL=C lpoptions -p "$P" -l 2>/dev/null || true)
if printf '%s\n' "$OPTS" | grep -q '^PageSize.*Custom\.'; then
  lpoptions -p "$P" -o "PageSize=Custom.$SIZE" -o "media=Custom.$SIZE" >/dev/null
  say "✓ 紙張 / Khổ giấy: 102 x 62 mm"
else
  say "! 這個驅動不能自動設紙張，請到印表機設定選寬 102 x 高 62 mm"
  say "! Driver này không tự đặt được khổ giấy, hãy chọn rộng 102 x cao 62 mm trong cài đặt máy in"
  printf '%s\n' "$OPTS" | grep '^PageSize' || true
fi

mkdir -p "$DATA" "$(dirname "$RUN")" "$APPS" "$(dirname "$ICON")"
cat > "$RUN" <<RUNEOF
#!/usr/bin/env bash
exec $(printf %q "$CHROME") --user-data-dir=$(printf %q "$DATA") --kiosk-printing --no-first-run --no-default-browser-check --app=$(printf %q "$URL")
RUNEOF
chmod +x "$RUN"
cat > "$ICON" <<'SVGEOF'
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="#18213f"/><rect x="16" y="8" width="32" height="48" rx="3" fill="#fff"/><path d="M16 14h32v6H16z" fill="#ffcf33"/><path d="M21 27h22v5H21zM21 37h9v9h-9zM34 37h9v9h-9z" fill="#18213f"/></svg>
SVGEOF
cat > "$APPS/label-print.desktop" <<DESKEOF
[Desktop Entry]
Type=Application
Name=標籤列印 In tem
Exec="$RUN"
Icon=$ICON
Terminal=false
Categories=Office;
DESKEOF
chmod +x "$APPS/label-print.desktop"
DESK=$(xdg-user-dir DESKTOP 2>/dev/null || true); [ -n "$DESK" ] || DESK="$HOME/Desktop"
if [ -d "$DESK" ]; then
  cp "$APPS/label-print.desktop" "$DESK/label-print.desktop"; chmod +x "$DESK/label-print.desktop"
  gio set "$DESK/label-print.desktop" metadata::trusted true 2>/dev/null || true
fi
say "✓ 裝好了，桌面點「標籤列印 In tem」/ Xong, mở \"標籤列印 In tem\" trên màn hình"
say "  桌面沒有圖示時，到應用程式選單找 / Nếu không thấy, tìm trong menu ứng dụng"
