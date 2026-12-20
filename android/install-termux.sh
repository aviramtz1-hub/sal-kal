#!/data/data/com.termux/files/usr/bin/bash
# Sal-Kal on an Android phone, with no server and no accounts: it runs on the phone itself, inside Termux.
# The phone's own (Israeli) internet line reaches the chains' price portals, and http://localhost counts as a secure
# page, so the camera scan works and Chrome can install it to the home screen.
# How: a small Ubuntu inside Termux (proot-distro, container "salkal"), and in it the same installer as on a Linux
# computer (app/install/install.sh, SAL_ANDROID=1: no Chromium, no icon or start-at-login, see app/local.py ANDROID).
# Run it from the unpacked folder:  bash sal-kal/android/install-termux.sh   (again = update; carts and prices stay)
set -euo pipefail
SRC="$(cd "$(dirname "$0")/.." && pwd)"
BOX=salkal
B=$'\e[1m'; Y=$'\e[33m'; R=$'\e[31m'; N=$'\e[0m'
step() { printf '\n%s[%s/4]%s %s\n' "$B$Y" "$1" "$N" "$2"; }
fail() { printf '\n%sלא הצלחתי להתקין:%s %s\n' "$R$B" "$N" "$1" >&2; exit 1; }
trap 'fail "שלב נכשל (למעלה). בדקו את החיבור לאינטרנט והריצו את אותה פקודה שוב."' ERR

[ -n "${PREFIX:-}" ] && [ -d "${PREFIX:-/nonexistent}/bin" ] || fail "צריך להריץ את זה בתוך Termux"
[ "$(uname -m)" = aarch64 ] || fail "צריך טלפון 64 ביט (aarch64), כאן: $(uname -m)"
[ -f "$SRC/app/local.py" ] || fail "התיקייה $SRC לא נראית כמו סל קל"
free_gb=$(df -Pk "$HOME" | awk 'NR==2 {print int($4/1048576)}')
[ "${free_gb:-0}" -ge 3 ] || fail "צריך לפחות 3 GB פנויים בטלפון (יש $free_gb GB)"

printf '\n%sסל קל · Sal-Kal לטלפון%s\n' "$B" "$N"
printf 'זה לוקח 10-20 דקות. השאירו את Termux פתוח והמסך דולק.\n'

step 1 "חבילות Termux"
export DEBIAN_FRONTEND=noninteractive
APT=(-y -o Dpkg::Options::=--force-confnew)
pkg update -y
apt-get "${APT[@]}" full-upgrade
apt-get "${APT[@]}" install proot-distro curl

step 2 "לינוקס קטן בתוך Termux (Ubuntu, כ-100 MB)"
proot-distro list -q 2>/dev/null | grep -qx "$BOX" || proot-distro install ubuntu:24.04 --name "$BOX"

step 3 "סל קל עצמו (Python והרכיבים, כ-300 MB)"
sal-kal stop >/dev/null 2>&1 || true
proot-distro login "$BOX" -b "$SRC:/opt/sal-kal-src" -e SAL_ANDROID=1 -e SAL_KAL_SOURCE=/opt/sal-kal-src -- bash -c '
  set -e
  export DEBIAN_FRONTEND=noninteractive
  if ! command -v curl >/dev/null; then apt-get update -q && apt-get install -yq curl ca-certificates; fi
  bash /opt/sal-kal-src/app/install/install.sh'

step 4 "קיצור דרך והפעלה"
install -m 0755 "$SRC/android/sal-kal" "$PREFIX/bin/sal-kal"
mkdir -p "$HOME/.shortcuts" "$HOME/.termux/boot"
# Termux:Widget (a home-screen button) and Termux:Boot (start when the phone starts), if they're installed
printf '#!/data/data/com.termux/files/usr/bin/bash\nexec sal-kal open\n' > "$HOME/.shortcuts/Sal-Kal"
printf '#!/data/data/com.termux/files/usr/bin/bash\nexec sal-kal start\n' > "$HOME/.termux/boot/sal-kal"
chmod 0755 "$HOME/.shortcuts/Sal-Kal" "$HOME/.termux/boot/sal-kal"
trap - ERR
sal-kal open
printf '\n%sמוכן.%s בפעם הבאה: פותחים Termux וכותבים  sal-kal\n\n' "$B" "$N"
