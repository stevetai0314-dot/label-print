#!/usr/bin/env bash
# 在標籤機的設定裡加一個紙張「TEM 102x62mm」並設成預設，Chrome 的 Paper size 才選得到。
# 用法：wget -qO- https://stevetai0314-dot.github.io/label-print/linux/paper.sh | bash
# 只改紙張；原設定先備份在家目錄。重跑沒關係。
set -eu
DIR="${PPD_DIR:-/etc/cups/ppd}" KEY=w289h176 NAME="TEM 102x62mm" DIM="289.13 175.75" # 102x62 mm 換成點
say() { printf '%s\n' "$*"; }
stop() { say "✗ $*" >&2; exit 1; }
command -v lpstat >/dev/null 2>&1 && command -v lpadmin >/dev/null 2>&1 || stop "找不到 CUPS 列印指令 / Không tìm thấy CUPS"

P="${1:-}"
if [ -z "$P" ]; then
  ALL=$(LC_ALL=C lpstat -e 2>/dev/null || true); HIT=$(printf '%s\n' "$ALL" | grep -iE 'tem|tsc' || true)
  [ -n "$HIT" ] && [ "$(printf '%s\n' "$HIT" | wc -l)" -eq 1 ] || stop "不確定是哪一台，請在指令最後加 -s 名稱 / Hãy thêm -s và tên máy in:
$ALL"
  P="$HIT"
fi
case "$P" in *[!A-Za-z0-9._-]*) stop "印表機名稱看不懂 / Tên máy in không hợp lệ: $P" ;; esac
say "標籤機 / Máy in tem: $P　（要輸入這台電腦的密碼 / Cần mật khẩu máy tính）"

T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
sudo cat "$DIR/$P.ppd" > "$T/old.ppd" || stop "這台印表機沒有設定檔，沒有改任何東西 / Máy in này không có file PPD, chưa thay đổi gì"
grep -q '^\*PageSize ' "$T/old.ppd" && grep -q '^\*CloseUI: \*PageSize' "$T/old.ppd" || stop "設定檔裡沒有紙張清單，沒有改任何東西 / File PPD không có khổ giấy, chưa thay đổi gì"

# 照這個驅動原有紙張的寫法，只換尺寸
tr -d '\r' < "$T/old.ppd" | awk -v key="$KEY" -v name="$NAME" -v dim="$DIM" '
  function code(kw, l) { l = body[kw]; if (l == "" || !sub(/\[ *[0-9.]+ +[0-9.]+ *\]/, "[" dim "]", l)) l = "<</PageSize[" dim "]/ImagingBBox null>>setpagedevice"; return "*" kw " " key "/" name ": \"" l "\"" }
  { line[NR] = $0 }
  match($0, /^\*(PageSize|PageRegion) [^:]*: *"[^"]*"$/) { kw = substr($1, 2); if (body[kw] == "") { b = $0; sub(/^[^:]*: *"/, "", b); sub(/"$/, "", b); body[kw] = b } }
  END {
    for (i = 1; i <= NR; i++) {
      l = line[i]
      if (l ~ "^\\*(PageSize|PageRegion|ImageableArea|PaperDimension) " key "[/:]") continue
      if (l ~ /^\*Default(PageSize|PageRegion|ImageableArea|PaperDimension):/) { sub(/:.*/, ": " key, l); print l; continue }
      if (l ~ /^\*CloseUI: \*PageSize/) print code("PageSize")
      if (l ~ /^\*CloseUI: \*PageRegion/) print code("PageRegion")
      if (l ~ /^\*ImageableArea / && !ia++) print "*ImageableArea " key "/" name ": \"0 0 " dim "\""
      if (l ~ /^\*PaperDimension / && !pd++) print "*PaperDimension " key "/" name ": \"" dim "\""
      print l
    }
  }' > "$T/new.ppd"
for k in PageSize PageRegion ImageableArea PaperDimension; do
  [ "$(grep -c "^\*$k $KEY/" "$T/new.ppd")" -eq 1 ] || stop "設定檔格式不一樣，沒有改任何東西 / File PPD khác định dạng, chưa thay đổi gì ($k)"
done

BAK="$HOME/ppd-$P-$(date +%Y%m%d-%H%M%S).ppd"; cp "$T/old.ppd" "$BAK"
put() { sudo lpadmin -p "$P" -P "$1"; }
if put "$T/new.ppd" && sudo lpadmin -p "$P" -o "PageSize=$KEY" && LC_ALL=C lpoptions -p "$P" -l | grep -q "^PageSize.*\*$KEY"; then
  lpoptions -p "$P" -o "PageSize=$KEY" -o number-up=1 >/dev/null || true # 這個使用者以前存過別的紙張、一張多頁，也一起改掉
  say "✓ 好了。Chrome 全部關掉再開，Paper size 選「$NAME」/ Xong. Tắt hẳn Chrome rồi mở lại, chọn Paper size \"$NAME\""
  say "  原設定備份 / Bản sao lưu: $BAK"
else
  put "$BAK" || true
  stop "沒有成功，已放回原設定 / Không thành công, đã khôi phục cài đặt cũ"
fi
