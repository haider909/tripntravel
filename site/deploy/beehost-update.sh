#!/bin/bash
# Runs on the BeeHost server every 5 minutes (cPanel > Cron Jobs). Installs a new build of the site
# when GitHub has one, and puts the previous one back if the site stops answering.
# Log: ~/tnt-deploy/deploy.log
APP="${TNT_APP:-/home/tripntra/tripntravel-app}"
WORK="${TNT_WORK:-/home/tripntra/tnt-deploy}"
BASE="${TNT_BASE:-https://github.com/haider909/tripntravel/releases/download/beehost-live}"
SITE="${TNT_SITE:-https://tripntravel.pk}"
VENV="${TNT_VENV:-/home/tripntra/nodevenv/tripntravel-app/24/bin/activate}"
WAIT="${TNT_WAIT:-15}"
export PATH="$PATH:/usr/local/bin:/usr/bin:/bin"

mkdir -p "$WORK" && cd "$WORK" || exit 1
if command -v flock >/dev/null; then exec 9>lock; flock -n 9 || exit 0; fi
log() { echo "$(date '+%F %T') $*" >> deploy.log; }
get() { curl -fsSL --retry 2 --max-time 180 -o "$2" "$1"; }
healthy() {
  local i
  for i in 1 2 3 4; do
    sleep "$WAIT"
    curl -fsS --max-time 40 -o /dev/null "$SITE/" && curl -fsS --max-time 40 -o /dev/null "$SITE/book/" && return 0
  done
  return 1
}
# A new build was made without the database, so visit every page once to fill it with the real packages.
warm() {
  curl -s -o /dev/null --max-time 40 "$SITE/sitemap.xml"; sleep 10
  curl -s --max-time 40 "$SITE/sitemap.xml" | grep -o "<loc>[^<]*" | cut -c6- | head -150 | while read -r u; do curl -s -o /dev/null --max-time 40 "$u"; done
}
restart() { mkdir -p "$APP/tmp" && touch "$APP/tmp/restart.txt"; }

get "$BASE/version.txt" version.new 2>/dev/null || exit 0
read -r commit sum < version.new
[[ "$commit" =~ ^[0-9a-f]{40}$ && "$sum" =~ ^[0-9a-f]{64}$ ]] || { log "unreadable version.txt"; exit 1; }
[ "$commit" = "$(cat installed 2>/dev/null)" ] && exit 0
[ "$commit" = "$(cat failed 2>/dev/null)" ] && exit 0

get "$BASE/site.tar.gz" site.tar.gz || { log "download failed"; exit 1; }
# A mismatch usually means GitHub is halfway through publishing: try again in 5 minutes.
echo "$sum  site.tar.gz" | sha256sum -c - >/dev/null 2>&1 || { log "checksum does not match yet"; exit 0; }

rm -rf new && mkdir new && tar -xzf site.tar.gz -C new && [ -f new/.next/BUILD_ID ] || { log "bad archive"; exit 1; }
log "installing $commit"
rm -rf prev && mkdir prev
cp -p "$APP/package.json" "$APP/package-lock.json" "$APP/next.config.ts" prev/
deps=0; cmp -s new/package-lock.json "$APP/package-lock.json" || deps=1
install_deps() { ( source "$VENV" && cd "$APP" && npm install --omit=dev --no-audit --no-fund ) >> deploy.log 2>&1; }

mv "$APP/.next" prev/.next && mv "$APP/public" prev/public || { log "could not move the current build"; exit 1; }
mv new/.next "$APP/.next"; mv new/public "$APP/public"
cp new/package.json new/package-lock.json new/next.config.ts "$APP/"
ok=1
if [ "$deps" = 1 ]; then log "packages changed, installing them"; install_deps || ok=0; fi
restart
if [ "$ok" = 1 ] && healthy; then
  echo "$commit" > installed; rm -f failed
  log "live: $commit"
  warm
else
  log "site did not answer, putting the previous version back"
  rm -rf "$APP/.next" "$APP/public"
  mv prev/.next "$APP/.next"; mv prev/public "$APP/public"
  cp -p prev/package.json prev/package-lock.json prev/next.config.ts "$APP/"
  [ "$deps" = 1 ] && install_deps
  restart
  echo "$commit" > failed
  log "previous version restored"
fi
rm -rf new site.tar.gz
tail -n 500 deploy.log > deploy.log.t && mv deploy.log.t deploy.log
