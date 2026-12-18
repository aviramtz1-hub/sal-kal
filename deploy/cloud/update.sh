#!/bin/bash
# Daily (sal-kal-update.timer): take the newest version of the branch and reinstall only when it changed.
set -euo pipefail
. /etc/sal-kal/config
cd /srv/sal-kal/src
git() { command git -c credential.helper= -c "credential.helper=store --file=/etc/sal-kal/git-credentials" "$@"; }
before="$(git rev-parse HEAD)"
git fetch -q origin "$BRANCH"
git reset -q --hard FETCH_HEAD
if [ "$(git rev-parse HEAD)" != "$before" ] || [ "${1:-}" = "--force" ]; then
  echo "updating to $(git log -1 --format='%h %s')"
  exec bash deploy/cloud/setup.sh
fi
echo "no change"
