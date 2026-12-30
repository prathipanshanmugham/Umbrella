#!/usr/bin/env bash
# Puts the newest website live. Run on the server as root:   bash /root/Umbrella/deploy.sh
set -euo pipefail
main() {
  cd "$(dirname "$0")"
  git pull --ff-only
  install -d /var/www/umbrella
  install -m 644 index.html icon.png share.png /var/www/umbrella/
  echo "Live: $(git log -1 --format='%s (%h)')"
}
main "$@"; exit
