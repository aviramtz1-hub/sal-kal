#!/bin/bash
# Sal-Kal on a free Oracle Cloud server in Jerusalem. Paste this whole file into "Initialization script"
# (Create instance > Show advanced options > Management > Paste cloud-init script) after filling in the lines below.
# The server installs everything on its first start (about 15 minutes) and then opens at https://<your address>.
# Its log: /var/log/sal-kal-setup.log. Guide: INSTALL-CLOUD-HE.md.

# ===== fill in =====
SAL_PASSWORD=""        # the household password: 12 or more English letters and digits, typed once on each phone
GITHUB_TOKEN=""        # read-only GitHub token for the private repository (leave empty if the repository is public)
DUCKDNS_NAME=""        # your free DuckDNS name, e.g. aviram-prices (leave empty for an automatic <ip>.sslip.io address)
DUCKDNS_TOKEN=""       # the token shown at the top of duckdns.org
ANTHROPIC_API_KEY=""   # optional: photo and smart search (see the guide); leave empty to skip
# ===================
REPO="aviramtz1-hub/sal-kal"
BRANCH="main"

set -euo pipefail
exec > >(tee -a /var/log/sal-kal-setup.log) 2>&1
echo "== Sal-Kal first start: $(date)"

install -d -m 0700 /etc/sal-kal
umask 077
cat > /etc/sal-kal/config <<EOF
SAL_PASSWORD='$SAL_PASSWORD'
DUCKDNS_NAME='$DUCKDNS_NAME'
DUCKDNS_TOKEN='$DUCKDNS_TOKEN'
ANTHROPIC_API_KEY='$ANTHROPIC_API_KEY'
REPO='$REPO'
BRANCH='$BRANCH'
EOF
: > /etc/sal-kal/git-credentials
[ -n "$GITHUB_TOKEN" ] && printf 'https://x-access-token:%s@github.com\n' "$GITHUB_TOKEN" > /etc/sal-kal/git-credentials
umask 022

export DEBIAN_FRONTEND=noninteractive
command -v git >/dev/null || { apt-get update -q; apt-get install -y -q git; }
SRC=/srv/sal-kal/src
mkdir -p /srv/sal-kal
if [ ! -d "$SRC/.git" ]; then
  git -c credential.helper= -c "credential.helper=store --file=/etc/sal-kal/git-credentials" \
    clone -q --branch "$BRANCH" "https://github.com/$REPO.git" "$SRC"
fi
bash "$SRC/deploy/cloud/setup.sh"
