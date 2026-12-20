#!/bin/bash
# Scheduled jobs and the nightly backup for the own-server database. Lives in /home/tripntra on the server.
# Usage: beehost-jobs.sh hide-expired-packages | review-after-trip | weekly-newsletter | backup
# No secrets here: the cron secret is read from the Node.js App settings when a job runs.
H=/home/tripntra
DATA="$H/tnt-data"
OUT="$H/tnt-backups"
source "$H/nodevenv/tripntravel-app/24/bin/activate"
mkdir -p "$OUT"
log() { echo "$(date '+%F %T') $*" >> "$OUT/jobs.log"; }

if [ "$1" = backup ]; then
  day="$OUT/$(date +%F)"
  mkdir -p "$day" && rm -f "$day/tripntravel.db"
  if DB="$DATA/tripntravel.db" TO="$day/tripntravel.db" node --no-warnings -e '
      const { DatabaseSync } = require("node:sqlite");
      new DatabaseSync(process.env.DB).exec(`VACUUM INTO \x27${process.env.TO}\x27`);' \
    && tar -czf "$day/uploads.tar.gz" -C "$DATA" uploads; then
    log "backup ok"
    ls -1d "$OUT"/20??-??-?? | head -n -14 | xargs -r rm -rf
  else
    log "backup FAILED"
  fi
  exit
fi

secret=$(node -e '
  const fs = require("fs");
  const find = (o) => { if (o && typeof o === "object") { if (o.CRON_SECRET) return o.CRON_SECRET; for (const v of Object.values(o)) { const f = find(v); if (f) return f; } } };
  process.stdout.write(find(JSON.parse(fs.readFileSync(process.argv[1], "utf8"))) || "");' "$H/.cl.selector/node-selector.json")
[ -n "$secret" ] || { log "$1: CRON_SECRET not found"; exit 1; }
code=$(printf 'Authorization: Bearer %s' "$secret" | curl -s -o /dev/null -w '%{http_code}' --max-time 120 -H @- "https://tripntravel.pk/api/cron/$1")
log "$1: $code"
